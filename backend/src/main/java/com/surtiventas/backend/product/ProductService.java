package com.surtiventas.backend.product;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.product.dto.ProductBatchRequest;
import com.surtiventas.backend.product.dto.ProductCreateRequest;
import com.surtiventas.backend.product.dto.ProductUpdateRequest;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.notification.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final UnitOfMeasureRepository unitOfMeasureRepository;
    private final StockMovementRepository stockMovementRepository;
    private final ProductBatchRepository productBatchRepository;
    private final NotificationService notificationService;

    public Page<Product> search(Long categoryId, Boolean active, Boolean lowStock, String search, Pageable pageable) {
        return productRepository.findAll(ProductSpecifications.withFilters(categoryId, active, lowStock, search), pageable);
    }

    public Product findById(Long id) {
        return productRepository.findWithAssociationsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + id));
    }

    @Transactional
    public Product create(ProductCreateRequest request) {
        if (productRepository.existsBySku(request.sku())) {
            throw new ApiException(HttpStatus.CONFLICT, "A product with this SKU already exists");
        }
        String barcode = normalizeBarcode(request.barcode());
        if (barcode != null && productRepository.existsByBarcode(barcode)) {
            throw new ApiException(HttpStatus.CONFLICT, "Ese código de barras ya está asignado a otro producto");
        }
        Category category = findCategory(request.categoryId());
        UnitOfMeasure unit = findUnit(request.unitOfMeasureId());

        Product product = Product.builder()
                .sku(request.sku())
                .barcode(barcode)
                .name(request.name())
                .description(request.description())
                .category(category)
                .unitOfMeasure(unit)
                .price(request.price())
                .cost(request.cost())
                .stock(request.initialStock())
                .minStock(request.minStock())
                .batchTracked(request.batchTracked())
                .active(true)
                .build();
        return productRepository.save(product);
    }

    @Transactional
    public Product update(Long id, ProductUpdateRequest request) {
        Product product = findById(id);
        String barcode = normalizeBarcode(request.barcode());
        if (barcode != null && productRepository.existsByBarcodeAndIdNot(barcode, id)) {
            throw new ApiException(HttpStatus.CONFLICT, "Ese código de barras ya está asignado a otro producto");
        }
        Category category = findCategory(request.categoryId());
        UnitOfMeasure unit = findUnit(request.unitOfMeasureId());

        product.setBarcode(barcode);
        product.setName(request.name());
        product.setDescription(request.description());
        product.setCategory(category);
        product.setUnitOfMeasure(unit);
        product.setPrice(request.price());
        if (request.cost() != null) {
            product.setCost(request.cost());
        }
        product.setMinStock(request.minStock());
        product.setBatchTracked(request.batchTracked());
        product.setActive(request.active());
        return productRepository.save(product);
    }

    @Transactional
    public void deactivate(Long id) {
        Product product = findById(id);
        product.setActive(false);
        productRepository.save(product);
    }

    /**
     * Stock movement. For batch-tracked products an outgoing movement also
     * consumes lots first-expired-first-out (FEFO): lots still in date by
     * expiry, and expired ones only when nothing else is left.
     */
    @Transactional
    public Product adjustStock(Long productId, Integer quantityDelta, String reason, CustomUserDetails actingUser) {
        Product product = applyMovement(productId, quantityDelta, reason, actingUser);
        if (product.isBatchTracked() && quantityDelta < 0) {
            consumeFefo(product.getId(), -quantityDelta);
        }
        return product;
    }

    /**
     * Same as {@link #adjustStock} for an outgoing movement, returning the lots
     * the units were taken from (empty for products without lots).
     */
    @Transactional
    public List<FefoPick> takeStock(Long productId, int units, String reason, CustomUserDetails actingUser) {
        Product product = applyMovement(productId, -units, reason, actingUser);
        return product.isBatchTracked() ? consumeFefo(product.getId(), units) : List.of();
    }

    /** "LOT|qty|date;LOT|qty|date" — compact enough to keep on the order line. */
    public static String formatPicks(List<FefoPick> picks) {
        if (picks == null || picks.isEmpty()) return null;
        String text = picks.stream()
                .map(p -> p.batchNumber() + "|" + p.quantity() + "|" + p.expirationDate())
                .collect(java.util.stream.Collectors.joining(";"));
        return text.length() > 255 ? text.substring(0, 255) : text;
    }

    private Product applyMovement(Long productId, Integer quantityDelta, String reason, CustomUserDetails actingUser) {
        Product product = findById(productId);
        // Atomic check-and-update in the database instead of read-modify-write in
        // memory: with several backend instances and several billers, two
        // invoices for the last unit could otherwise both pass the check.
        int updated = productRepository.applyStockDelta(productId, quantityDelta);
        if (updated == 0) {
            Integer available = productRepository.findStockById(productId);
            throw new ApiException(HttpStatus.CONFLICT,
                    "No hay stock suficiente de " + product.getName()
                            + " (disponible " + available + ", requerido " + Math.abs(quantityDelta) + ")");
        }
        // Sync the managed entity with the committed value so the response (and
        // any later flush in this transaction) carries the real stock.
        product.setStock(productRepository.findStockById(productId));
        productRepository.save(product);

        // Only when this movement crosses the minimum (not on every later sale),
        // so bodega and gerencia get one alert per product instead of a stream.
        int previousStock = product.getStock() - quantityDelta;
        if (quantityDelta < 0 && previousStock > product.getMinStock() && product.getStock() <= product.getMinStock()) {
            notificationService.onLowStock(product);
        }

        StockMovement movement = StockMovement.builder()
                .product(product)
                .quantityDelta(quantityDelta)
                .reason(reason)
                .createdBy(actingUser.getUser())
                .build();
        stockMovementRepository.save(movement);

        return product;
    }

    /** Takes {@code units} out of the product's lots in FEFO order; untracked stock absorbs any rest. */
    private List<FefoPick> consumeFefo(Long productId, int units) {
        LocalDate today = today();
        List<ProductBatch> lots = productBatchRepository.findAvailable(productId);
        List<ProductBatch> ordered = new java.util.ArrayList<>(lots.stream()
                .filter(b -> !b.getExpirationDate().isBefore(today)).toList());
        ordered.addAll(lots.stream().filter(b -> b.getExpirationDate().isBefore(today)).toList());
        int left = units;
        List<FefoPick> picks = new java.util.ArrayList<>();
        for (ProductBatch lot : ordered) {
            if (left == 0) break;
            int take = Math.min(left, lot.getQuantity());
            if (take == 0) continue;
            lot.setQuantity(lot.getQuantity() - take);
            picks.add(new FefoPick(lot.getBatchNumber(), lot.getExpirationDate(), take));
            left -= take;
        }
        productBatchRepository.saveAll(ordered);
        return picks;
    }

    /** The lots an outgoing quantity would be taken from, without touching anything (picking hint). */
    public List<FefoPick> fefoPlan(Long productId, int units) {
        LocalDate today = today();
        List<ProductBatch> lots = productBatchRepository.findAvailable(productId);
        List<ProductBatch> ordered = new java.util.ArrayList<>(lots.stream()
                .filter(b -> !b.getExpirationDate().isBefore(today)).toList());
        List<FefoPick> plan = new java.util.ArrayList<>();
        int left = units;
        for (ProductBatch lot : ordered) {
            if (left == 0) break;
            int take = Math.min(left, lot.getQuantity());
            plan.add(new FefoPick(lot.getBatchNumber(), lot.getExpirationDate(), take));
            left -= take;
        }
        return plan;
    }

    public record FefoPick(String batchNumber, LocalDate expirationDate, int quantity) {
    }

    public List<Product> findByCode(String code) {
        if (code == null || code.isBlank()) {
            return List.of();
        }
        return productRepository.findByCode(code.trim());
    }

    /** Lots with units left that are expired or expire within {@code days}. */
    public List<ProductBatch> expiring(int days) {
        return productBatchRepository.findExpiringBy(today().plusDays(Math.max(days, 0)));
    }

    public List<StockMovement> getStockMovements(Long productId) {
        findById(productId);
        return stockMovementRepository.findByProductIdOrderByCreatedAtDesc(productId);
    }

    public List<ProductBatch> getBatches(Long productId) {
        findById(productId);
        return productBatchRepository.findByProductIdOrderByExpirationDateAsc(productId);
    }

    /** Enters a lot into the warehouse: the units go into stock and into the lot. */
    @Transactional
    public ProductBatch addBatch(Long productId, ProductBatchRequest request, CustomUserDetails actingUser) {
        return receiveLot(productId, request.batchNumber(), request.quantity(), request.expirationDate(),
                "Ingreso lote " + request.batchNumber().trim(), actingUser);
    }

    /**
     * Records {@code quantity} units of a lot (adding to the lot if it already
     * exists) and raises the stock by the same amount.
     */
    @Transactional
    public ProductBatch receiveLot(Long productId, String batchNumber, int quantity, LocalDate expirationDate,
                                   String reason, CustomUserDetails actingUser) {
        Product product = findById(productId);
        if (!product.isBatchTracked()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, product.getName() + " no maneja lotes");
        }
        String number = batchNumber.trim();
        ProductBatch batch = productBatchRepository.findByProductIdAndBatchNumber(productId, number)
                .orElseGet(() -> ProductBatch.builder()
                        .product(product)
                        .batchNumber(number)
                        .quantity(0)
                        .receivedQuantity(0)
                        .expirationDate(expirationDate)
                        .build());
        if (!batch.getExpirationDate().equals(expirationDate)) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "El lote " + number + " ya existe con otra fecha de vencimiento (" + batch.getExpirationDate() + ")");
        }
        batch.setQuantity(batch.getQuantity() + quantity);
        batch.setReceivedQuantity(batch.getReceivedQuantity() + quantity);
        if (quantity > 0) {
            applyMovement(productId, quantity, reason, actingUser);
        }
        return productBatchRepository.save(batch);
    }

    /** Takes what is left of a lot out of stock (expired or damaged goods). */
    @Transactional
    public ProductBatch writeOffBatch(Long productId, Long batchId, CustomUserDetails actingUser) {
        ProductBatch batch = findBatch(productId, batchId);
        int units = batch.getQuantity();
        if (units <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "El lote " + batch.getBatchNumber() + " ya no tiene unidades");
        }
        int stock = productRepository.findStockById(productId);
        int out = Math.min(units, stock);
        if (out > 0) {
            String why = batch.getExpirationDate().isBefore(today()) ? "vencido" : "de baja";
            applyMovement(productId, -out, "Baja lote " + batch.getBatchNumber() + " (" + why + ")", actingUser);
        }
        batch.setQuantity(0);
        return productBatchRepository.save(batch);
    }

    private ProductBatch findBatch(Long productId, Long batchId) {
        ProductBatch batch = productBatchRepository.findById(batchId)
                .orElseThrow(() -> new ResourceNotFoundException("Batch not found: " + batchId));
        if (!batch.getProduct().getId().equals(productId)) {
            throw new ResourceNotFoundException("Batch not found for this product: " + batchId);
        }
        return batch;
    }

    private static String normalizeBarcode(String barcode) {
        return barcode == null || barcode.isBlank() ? null : barcode.trim();
    }

    private static LocalDate today() {
        return LocalDate.now(ZoneId.of("America/Bogota"));
    }

    @Transactional
    public void deleteBatch(Long productId, Long batchId) {
        productBatchRepository.delete(findBatch(productId, batchId));
    }

    private Category findCategory(Long id) {
        return categoryRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + id));
    }

    private UnitOfMeasure findUnit(Long id) {
        return unitOfMeasureRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Unit of measure not found: " + id));
    }

    /**
     * Weighted average cost: what's on the shelf at its cost plus what comes in at
     * the purchase cost. Called before the entry raises the stock.
     */
    @Transactional
    public void applyEntryCost(Long productId, int quantityIn, BigDecimal unitCost) {
        if (unitCost == null || unitCost.signum() < 0 || quantityIn <= 0) {
            return;
        }
        Product product = findById(productId);
        product.setCost(averageCost(product.getStock(), product.getCost(), quantityIn, unitCost));
        productRepository.save(product);
    }

    static BigDecimal averageCost(Integer stock, BigDecimal cost, int quantityIn, BigDecimal unitCost) {
        int onHand = stock == null ? 0 : Math.max(stock, 0);
        if (cost == null || onHand == 0) {
            return unitCost.setScale(2, java.math.RoundingMode.HALF_UP);
        }
        BigDecimal value = cost.multiply(BigDecimal.valueOf(onHand)).add(unitCost.multiply(BigDecimal.valueOf(quantityIn)));
        return value.divide(BigDecimal.valueOf(onHand + quantityIn), 2, java.math.RoundingMode.HALF_UP);
    }
}
