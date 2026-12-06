package com.surtiventas.backend.inventory;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.inventory.dto.InventoryCountLineResponse;
import com.surtiventas.backend.inventory.dto.InventoryCountResponse;
import com.surtiventas.backend.product.Category;
import com.surtiventas.backend.product.CategoryRepository;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductRepository;
import com.surtiventas.backend.product.ProductService;
import com.surtiventas.backend.product.ProductSpecifications;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Physical counts. Starting one snapshots the system stock of every active
 * product in scope; the warehouse then scans or types what it finds — blind,
 * without seeing the expected figures — and an administrator closes the count,
 * which posts one audited stock adjustment per product with a difference.
 */
@Service
@RequiredArgsConstructor
public class InventoryCountService {

    private final InventoryCountRepository countRepository;
    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final ProductService productService;

    @Transactional(readOnly = true)
    public List<InventoryCountResponse> list(CustomUserDetails viewer) {
        return countRepository.findAllWithLines().stream()
                .map(c -> toResponse(c, viewer, false))
                .toList();
    }

    @Transactional(readOnly = true)
    public InventoryCountResponse get(Long id, CustomUserDetails viewer) {
        return toResponse(load(id), viewer, true);
    }

    @Transactional
    public InventoryCountResponse start(Long categoryId, String note, CustomUserDetails actor) {
        if (countRepository.existsByStatus(InventoryCountStatus.EN_CURSO)) {
            throw new ApiException(HttpStatus.CONFLICT, "Ya hay un conteo en curso: ciérralo o anúlalo antes de empezar otro");
        }
        Category category = null;
        if (categoryId != null) {
            category = categoryRepository.findById(categoryId)
                    .orElseThrow(() -> new ResourceNotFoundException("Category not found: " + categoryId));
        }
        List<Product> products = productRepository.findAll(
                ProductSpecifications.withFilters(categoryId, true, null, null), Sort.by("name"));
        if (products.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "No hay productos activos para contar");
        }

        InventoryCount count = InventoryCount.builder()
                .countNumber("CF-" + Instant.now().toEpochMilli())
                .status(InventoryCountStatus.EN_CURSO)
                .scope(category != null ? category.getName() : "Todo el inventario")
                .category(category)
                .note(blankToNull(note))
                .createdBy(actor.getUser())
                .build();
        for (Product product : products) {
            count.addLine(InventoryCountLine.builder()
                    .product(product)
                    .expected(product.getStock())
                    .unitPrice(product.getPrice())
                    .build());
        }
        count = countRepository.save(count);
        return toResponse(count, actor, true);
    }

    /** Sets the counted units of one product. */
    @Transactional
    public InventoryCountResponse record(Long id, Long productId, int counted, CustomUserDetails actor) {
        InventoryCount count = loadOpen(id);
        InventoryCountLine line = count.getLines().stream()
                .filter(l -> l.getProduct().getId().equals(productId))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "Ese producto no está en este conteo"));
        line.setCounted(counted);
        line.setCountedAt(Instant.now());
        return toResponse(count, actor, true);
    }

    /** A scanner read: adds units to the product with that barcode or SKU. */
    @Transactional
    public InventoryCountResponse scan(Long id, String code, int quantity, CustomUserDetails actor) {
        InventoryCount count = loadOpen(id);
        String read = code.trim();
        InventoryCountLine line = count.getLines().stream()
                .filter(l -> read.equals(l.getProduct().getBarcode()) || read.equalsIgnoreCase(l.getProduct().getSku()))
                .findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND,
                        productService.findByCode(read).isEmpty()
                                ? "No hay ningún producto con el código " + read
                                : "Ese producto no está en este conteo (" + count.getScope() + ")"));
        line.setCounted((line.getCounted() == null ? 0 : line.getCounted()) + quantity);
        line.setCountedAt(Instant.now());
        return toResponse(count, actor, true);
    }

    /**
     * Closes the count and posts the adjustments. The difference found on the
     * shelf is applied to the current stock, so sales made while counting are
     * not undone. Products nobody counted are left as they are.
     */
    @Transactional
    public InventoryCountResponse close(Long id, CustomUserDetails actor) {
        InventoryCount count = loadOpen(id);
        if (count.getLines().stream().noneMatch(InventoryCountLine::isCounted)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Aún no se ha contado ningún producto");
        }
        for (InventoryCountLine line : count.getLines()) {
            int delta = line.difference();
            if (delta == 0) continue;
            Long productId = line.getProduct().getId();
            int stock = productRepository.findStockById(productId);
            int applied = Math.max(delta, -stock);
            if (applied != 0) {
                productService.adjustStock(productId, applied,
                        "Conteo físico " + count.getCountNumber() + (delta > 0 ? " (sobrante)" : " (faltante)"), actor);
            }
        }
        count.setStatus(InventoryCountStatus.CERRADO);
        count.setClosedBy(actor.getUser());
        count.setClosedAt(Instant.now());
        return toResponse(count, actor, true);
    }

    @Transactional
    public InventoryCountResponse cancel(Long id, CustomUserDetails actor) {
        InventoryCount count = loadOpen(id);
        count.setStatus(InventoryCountStatus.ANULADO);
        count.setClosedBy(actor.getUser());
        count.setClosedAt(Instant.now());
        return toResponse(count, actor, true);
    }

    private InventoryCount load(Long id) {
        return countRepository.findDetail(id)
                .orElseThrow(() -> new ResourceNotFoundException("Conteo no encontrado: " + id));
    }

    private InventoryCount loadOpen(Long id) {
        InventoryCount count = load(id);
        if (count.getStatus() != InventoryCountStatus.EN_CURSO) {
            throw new ApiException(HttpStatus.CONFLICT, "El conteo " + count.getCountNumber() + " ya está cerrado");
        }
        return count;
    }

    /** The warehouse counts blind while the count is open; administrators always see the figures. */
    static boolean isBlind(InventoryCount count, CustomUserDetails viewer) {
        User user = viewer != null ? viewer.getUser() : null;
        return count.getStatus() == InventoryCountStatus.EN_CURSO
                && (user == null || user.getRole() != Role.ADMINISTRADOR);
    }

    static InventoryCountResponse toResponse(InventoryCount count, CustomUserDetails viewer, boolean withLines) {
        boolean blind = isBlind(count, viewer);
        int counted = 0, withDiff = 0, shortUnits = 0, surplusUnits = 0;
        BigDecimal shortValue = BigDecimal.ZERO, surplusValue = BigDecimal.ZERO;
        for (InventoryCountLine line : count.getLines()) {
            if (!line.isCounted()) continue;
            counted++;
            int diff = line.difference();
            if (diff == 0) continue;
            withDiff++;
            BigDecimal value = line.getUnitPrice().multiply(BigDecimal.valueOf(Math.abs(diff)));
            if (diff < 0) {
                shortUnits += -diff;
                shortValue = shortValue.add(value);
            } else {
                surplusUnits += diff;
                surplusValue = surplusValue.add(value);
            }
        }
        List<InventoryCountLineResponse> lines = withLines
                ? count.getLines().stream().map(l -> toLine(l, blind)).toList()
                : List.of();
        return new InventoryCountResponse(
                count.getId(), count.getCountNumber(), count.getStatus(), count.getScope(), count.getNote(),
                count.getCreatedBy().getFullName(),
                count.getClosedBy() != null ? count.getClosedBy().getFullName() : null,
                count.getCreatedAt(), count.getClosedAt(),
                count.getLines().size(), counted,
                blind ? null : withDiff,
                blind ? null : shortUnits, blind ? null : shortValue,
                blind ? null : surplusUnits, blind ? null : surplusValue,
                blind, lines);
    }

    private static InventoryCountLineResponse toLine(InventoryCountLine line, boolean blind) {
        Product p = line.getProduct();
        Integer diff = line.isCounted() ? line.difference() : null;
        return new InventoryCountLineResponse(
                p.getId(), p.getSku(), p.getBarcode(), p.getName(),
                p.getCategory() != null ? p.getCategory().getName() : null,
                blind ? null : line.getExpected(),
                line.getCounted(),
                blind ? null : diff,
                line.getUnitPrice(),
                blind || diff == null ? null : line.getUnitPrice().multiply(BigDecimal.valueOf(diff)),
                line.getCountedAt());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
