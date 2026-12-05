package com.surtiventas.backend.portal;

import com.surtiventas.backend.billing.Invoice;
import com.surtiventas.backend.billing.InvoiceRepository;
import com.surtiventas.backend.billing.InvoiceService;
import com.surtiventas.backend.billing.InvoiceStatus;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderRepository;
import com.surtiventas.backend.order.OrderService;
import com.surtiventas.backend.order.OrderStatus;
import com.surtiventas.backend.portal.dto.CatalogProductResponse;
import com.surtiventas.backend.portal.dto.PortalOrderRequest;
import com.surtiventas.backend.pricing.PricingAdminService;
import com.surtiventas.backend.pricing.PricingService;
import com.surtiventas.backend.pricing.Promotion;
import com.surtiventas.backend.pricing.PromotionType;
import com.surtiventas.backend.pricing.dto.PromotionResponse;
import com.surtiventas.backend.pricing.dto.Quote;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductRepository;
import com.surtiventas.backend.product.ProductService;
import com.surtiventas.backend.order.dto.OrderCreateRequest;
import com.surtiventas.backend.order.dto.OrderLineRequest;
import com.surtiventas.backend.portal.dto.PortalSummaryResponse;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Self-service portal for the store owner (COMPRADOR). Everything is scoped to
 * the store linked to the authenticated buyer account, so a buyer only ever
 * sees their own orders, invoices and account statement.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PortalService {

    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final OrderService orderService;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceService invoiceService;
    private final ProductService productService;
    private final ProductRepository productRepository;
    private final PricingService pricingService;
    private final PricingAdminService pricingAdminService;

    public PortalSummaryResponse summary(CustomUserDetails buyer) {
        Customer store = resolveStore(buyer);
        BigDecimal available = store.getCreditLimit().subtract(store.getCurrentDebt());
        return new PortalSummaryResponse(
                store.getId(),
                store.getStoreName(),
                store.getOwnerName(),
                store.getCurrentDebt(),
                store.getCreditLimit(),
                available,
                store.isOverCreditLimit(),
                orderRepository.countByCustomerId(store.getId()),
                invoiceRepository.countByCustomerIdAndStatusNot(store.getId(), InvoiceStatus.PAGADA),
                invoiceRepository.countOverdueByCustomerId(store.getId()),
                invoiceRepository.findNextDueDateByCustomerId(store.getId()),
                store.getSeller() != null ? store.getSeller().getFullName() : null,
                orderRepository.countByCustomerIdAndStatus(store.getId(), OrderStatus.POR_CONFIRMAR));
    }

    /** Active products for the store's catalog, plus how much of each it usually buys. */
    public Page<CatalogProductResponse> catalog(CustomUserDetails buyer, Long categoryId, String search,
                                                boolean onlyUsual, Pageable pageable) {
        Customer store = resolveStore(buyer);
        Map<Long, Long> usual = usualQuantities(store.getId());
        Pricing pricing = pricingFor(store);
        if (onlyUsual) {
            List<Product> products = usual.isEmpty() ? List.of()
                    : productRepository.findAllById(usual.keySet()).stream()
                    .filter(Product::isActive)
                    .filter(p -> categoryId == null || (p.getCategory() != null && categoryId.equals(p.getCategory().getId())))
                    .filter(p -> search == null || search.isBlank() || matches(p, search))
                    .sorted(Comparator.comparing((Product p) -> usual.getOrDefault(p.getId(), 0L)).reversed())
                    .toList();
            int from = (int) Math.min(pageable.getOffset(), products.size());
            int to = Math.min(from + pageable.getPageSize(), products.size());
            return new PageImpl<>(products.subList(from, to).stream().map(p -> toCatalog(p, usual, pricing)).toList(),
                    pageable, products.size());
        }
        return productService.search(categoryId, true, null, search, pageable).map(p -> toCatalog(p, usual, pricing));
    }

    @Transactional
    public Order placeOrder(CustomUserDetails buyer, PortalOrderRequest request) {
        Customer store = resolveStore(buyer);
        for (var line : request.lines()) {
            Product product = productRepository.findById(line.productId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + line.productId()));
            if (!product.isActive()) {
                throw new ApiException(HttpStatus.CONFLICT, product.getName() + " ya no está disponible");
            }
        }
        return orderService.create(new OrderCreateRequest(store.getId(), request.lines(), request.clientRequestId()), buyer);
    }

    /** A store can withdraw its catalog order while the salesperson has not confirmed it yet. */
    @Transactional
    public Order cancelOrder(CustomUserDetails buyer, Long orderId) {
        Customer store = resolveStore(buyer);
        Order order = orderService.findById(orderId);
        if (!order.getCustomer().getId().equals(store.getId())) {
            throw new ResourceNotFoundException("Order not found: " + orderId);
        }
        if (order.getStatus() != OrderStatus.POR_CONFIRMAR) {
            throw new ApiException(HttpStatus.CONFLICT,
                    "Tu vendedor ya confirmó este pedido; para cambiarlo comunícate con él");
        }
        return orderService.transition(orderId, OrderStatus.CANCELADO, "Cancelado por la tienda", null, buyer);
    }

    private Map<Long, Long> usualQuantities(Long customerId) {
        Instant since = Instant.now().minus(90, ChronoUnit.DAYS);
        Map<Long, Long> result = new HashMap<>();
        for (Object[] row : orderRepository.quantitiesByProductForCustomerSince(customerId, since)) {
            result.put((Long) row[0], ((Number) row[1]).longValue());
        }
        return result;
    }

    private static boolean matches(Product p, String search) {
        String q = search.toLowerCase(Locale.ROOT);
        return p.getName().toLowerCase(Locale.ROOT).contains(q) || p.getSku().toLowerCase(Locale.ROOT).contains(q);
    }

    /** The store's special prices and the volume promos running today. */
    private record Pricing(Map<Long, BigDecimal> special, Map<Long, Promotion> volume) {
    }

    private Pricing pricingFor(Customer store) {
        Map<Long, Promotion> volume = new HashMap<>();
        for (Promotion p : pricingService.runningPromotions()) {
            if (p.getType() == PromotionType.VOLUMEN && p.getProduct() != null) {
                volume.merge(p.getProduct().getId(), p, (a, b) -> a.getMinQuantity() <= b.getMinQuantity() ? a : b);
            }
        }
        return new Pricing(pricingService.specialPrices(store.getId()), volume);
    }

    /** Prices the cart exactly as the order will be priced. */
    public Quote quote(CustomUserDetails buyer, List<OrderLineRequest> lines) {
        return pricingService.quote(resolveStore(buyer).getId(), lines);
    }

    /** Combos running today, so the store can see them in the catalog. */
    public List<PromotionResponse> runningCombos() {
        return pricingAdminService.promotions(true).stream()
                .filter(p -> p.type() == PromotionType.COMBO)
                .toList();
    }

    private static CatalogProductResponse toCatalog(Product p, Map<Long, Long> usual, Pricing pricing) {
        BigDecimal special = pricing.special().get(p.getId());
        BigDecimal price = special != null && special.compareTo(p.getPrice()) < 0 ? special : p.getPrice();
        Promotion v = pricing.volume().get(p.getId());
        String promo = v == null ? null
                : "−" + v.getDiscountPercent().stripTrailingZeros().toPlainString() + "% desde " + v.getMinQuantity() + " und";
        return new CatalogProductResponse(
                p.getId(),
                p.getSku(),
                p.getName(),
                p.getDescription(),
                p.getCategory() != null ? p.getCategory().getId() : null,
                p.getCategory() != null ? p.getCategory().getName() : null,
                p.getUnitOfMeasure() != null ? p.getUnitOfMeasure().getAbbreviation() : null,
                price,
                p.getPrice(),
                promo,
                p.getStock() != null && p.getStock() > 0,
                usual.getOrDefault(p.getId(), 0L));
    }

    public Page<Order> orders(CustomUserDetails buyer, Pageable pageable) {
        Customer store = resolveStore(buyer);
        return orderService.search(store.getId(), null, null, pageable);
    }

    public Page<Invoice> invoices(CustomUserDetails buyer, Pageable pageable) {
        Customer store = resolveStore(buyer);
        return invoiceService.search(null, store.getId(), null, pageable);
    }

    @Transactional
    public Order repeatLastOrder(CustomUserDetails buyer) {
        Customer store = resolveStore(buyer);
        Order last = orderRepository.findFirstByCustomerIdOrderByCreatedAtDesc(store.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "No tienes pedidos previos para repetir"));

        Order full = orderRepository.findWithAssociationsById(last.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + last.getId()));

        List<OrderLineRequest> lines = full.getLines().stream()
                .map(line -> new OrderLineRequest(line.getProduct().getId(), line.getQuantity()))
                .toList();
        if (lines.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "El último pedido no tiene productos para repetir");
        }

        return orderService.create(new OrderCreateRequest(store.getId(), lines, null), buyer);
    }

    /** The buyer may only download their own store's invoices. */
    @Transactional(readOnly = true)
    public void requireOwnInvoice(CustomUserDetails buyer, Long invoiceId) {
        Customer store = resolveStore(buyer);
        boolean own = invoiceRepository.findById(invoiceId)
                .map(i -> i.getCustomer().getId().equals(store.getId()))
                .orElse(false);
        if (!own) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Factura no encontrada");
        }
    }

    private Customer resolveStore(CustomUserDetails buyer) {
        return userRepository.findCustomerByUserId(buyer.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT,
                        "Tu usuario no está vinculado a una tienda"));
    }
}
