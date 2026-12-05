package com.surtiventas.backend.pricing;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.customer.CustomerRepository;
import com.surtiventas.backend.pricing.dto.CustomerPriceRequest;
import com.surtiventas.backend.pricing.dto.CustomerPriceResponse;
import com.surtiventas.backend.pricing.dto.PromotionRequest;
import com.surtiventas.backend.pricing.dto.PromotionResponse;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductRepository;
import com.surtiventas.backend.report.Brand;
import com.surtiventas.backend.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Managing promotions and the special prices of each store. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PricingAdminService {

    private final PromotionRepository promotionRepository;
    private final CustomerPriceRepository customerPriceRepository;
    private final ProductRepository productRepository;
    private final CustomerRepository customerRepository;

    // Promotions -------------------------------------------------------------

    public List<PromotionResponse> promotions(boolean onlyRunning) {
        LocalDate today = LocalDate.now(PricingService.ZONE);
        return promotionRepository.findAllWithItems().stream()
                .filter(p -> !onlyRunning || p.isRunningOn(today))
                .map(p -> toResponse(p, today))
                .toList();
    }

    @Transactional
    public PromotionResponse create(PromotionRequest request, CustomUserDetails user) {
        Promotion promotion = Promotion.builder().createdBy(user.getUser()).build();
        apply(promotion, request);
        promotion = promotionRepository.save(promotion);
        return toResponse(promotion, LocalDate.now(PricingService.ZONE));
    }

    @Transactional
    public PromotionResponse update(Long id, PromotionRequest request) {
        Promotion promotion = findPromotion(id);
        apply(promotion, request);
        promotion = promotionRepository.save(promotion);
        return toResponse(promotion, LocalDate.now(PricingService.ZONE));
    }

    @Transactional
    public PromotionResponse setActive(Long id, boolean active) {
        Promotion promotion = findPromotion(id);
        promotion.setActive(active);
        return toResponse(promotionRepository.save(promotion), LocalDate.now(PricingService.ZONE));
    }

    @Transactional
    public void delete(Long id) {
        promotionRepository.delete(findPromotion(id));
    }

    private Promotion findPromotion(Long id) {
        return promotionRepository.findWithItems(id)
                .orElseThrow(() -> new ResourceNotFoundException("Promotion not found: " + id));
    }

    private void apply(Promotion p, PromotionRequest r) {
        if (r.startsOn() != null && r.endsOn() != null && r.endsOn().isBefore(r.startsOn())) {
            throw bad("La fecha final es anterior a la inicial");
        }
        p.setName(r.name().trim());
        p.setType(r.type());
        p.setStartsOn(r.startsOn());
        p.setEndsOn(r.endsOn());
        p.getItems().clear();
        if (r.type() == PromotionType.VOLUMEN) {
            if (r.productId() == null) throw bad("Elige el producto de la promoción");
            if (r.minQuantity() == null || r.minQuantity() < 2) throw bad("La cantidad mínima debe ser 2 o más");
            if (r.discountPercent() == null || r.discountPercent().signum() <= 0
                    || r.discountPercent().compareTo(BigDecimal.valueOf(90)) > 0) {
                throw bad("El descuento debe estar entre 1% y 90%");
            }
            p.setProduct(product(r.productId()));
            p.setMinQuantity(r.minQuantity());
            p.setDiscountPercent(r.discountPercent());
            p.setComboPrice(null);
        } else {
            if (r.items() == null || r.items().size() < 2) throw bad("Un combo lleva al menos 2 productos");
            Set<Long> seen = new HashSet<>();
            BigDecimal normal = BigDecimal.ZERO;
            for (var item : r.items()) {
                if (item.quantity() == null || item.quantity() < 1) throw bad("Cada producto del combo necesita cantidad");
                if (!seen.add(item.productId())) throw bad("Un producto está repetido en el combo");
                Product product = product(item.productId());
                normal = normal.add(product.getPrice().multiply(BigDecimal.valueOf(item.quantity())));
                p.addItem(PromotionItem.builder().product(product).quantity(item.quantity()).build());
            }
            if (r.comboPrice() == null || r.comboPrice().signum() <= 0) throw bad("Ponle precio al combo");
            if (r.comboPrice().compareTo(normal) >= 0) {
                throw bad("El precio del combo debe ser menor que comprar los productos por separado ("
                        + Brand.money(normal) + ")");
            }
            p.setComboPrice(r.comboPrice());
            p.setProduct(null);
            p.setMinQuantity(null);
            p.setDiscountPercent(null);
        }
    }

    private PromotionResponse toResponse(Promotion p, LocalDate today) {
        List<PromotionResponse.Item> items = p.getItems().stream()
                .map(i -> new PromotionResponse.Item(i.getProduct().getId(), i.getProduct().getSku(),
                        i.getProduct().getName(), i.getQuantity(), i.getProduct().getPrice()))
                .toList();
        BigDecimal normal = null;
        String label;
        if (p.getType() == PromotionType.COMBO) {
            normal = items.stream().map(i -> i.listPrice().multiply(BigDecimal.valueOf(i.quantity())))
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            int units = items.stream().mapToInt(PromotionResponse.Item::quantity).sum();
            label = units + " productos por " + Brand.money(p.getComboPrice());
        } else {
            label = "−" + PricingService.pct(p.getDiscountPercent()) + "% desde " + p.getMinQuantity() + " und";
        }
        return new PromotionResponse(p.getId(), p.getName(), p.getType(),
                p.getProduct() != null ? p.getProduct().getId() : null,
                p.getProduct() != null ? p.getProduct().getName() : null,
                p.getMinQuantity(), p.getDiscountPercent(), p.getComboPrice(), normal,
                p.getStartsOn(), p.getEndsOn(), p.isActive(), p.isRunningOn(today), label, items);
    }

    // Special prices ---------------------------------------------------------

    public List<CustomerPriceResponse> customerPrices(Long customerId) {
        customer(customerId);
        return customerPriceRepository.findByCustomer(customerId).stream().map(this::toResponse).toList();
    }

    /** Stores with special prices: customerId → how many. */
    public Map<Long, Long> customersWithPrices() {
        Map<Long, Long> map = new HashMap<>();
        for (Object[] row : customerPriceRepository.countByCustomer()) {
            map.put((Long) row[0], ((Number) row[1]).longValue());
        }
        return map;
    }

    @Transactional
    public CustomerPriceResponse setPrice(Long customerId, CustomerPriceRequest request, CustomUserDetails user) {
        Customer customer = customer(customerId);
        Product product = product(request.productId());
        CustomerPrice cp = customerPriceRepository.find(customerId, product.getId())
                .orElseGet(() -> CustomerPrice.builder().customer(customer).product(product).build());
        cp.setPrice(request.price());
        cp.setUpdatedBy(user.getUser());
        return toResponse(customerPriceRepository.saveAndFlush(cp));
    }

    @Transactional
    public void removePrice(Long customerId, Long productId) {
        customerPriceRepository.find(customerId, productId).ifPresent(customerPriceRepository::delete);
    }

    private CustomerPriceResponse toResponse(CustomerPrice cp) {
        Product p = cp.getProduct();
        BigDecimal pct = p.getPrice().signum() == 0 ? BigDecimal.ZERO
                : p.getPrice().subtract(cp.getPrice()).multiply(BigDecimal.valueOf(100))
                .divide(p.getPrice(), 1, RoundingMode.HALF_UP);
        return new CustomerPriceResponse(p.getId(), p.getSku(), p.getName(),
                p.getUnitOfMeasure() != null ? p.getUnitOfMeasure().getAbbreviation() : null,
                p.getPrice(), cp.getPrice(), pct, cp.getUpdatedAt());
    }

    private Product product(Long id) {
        return productRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Product not found: " + id));
    }

    private Customer customer(Long id) {
        return customerRepository.findById(id).orElseThrow(() -> new ResourceNotFoundException("Customer not found: " + id));
    }

    private static ApiException bad(String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, message);
    }
}
