package com.surtiventas.backend.order;

import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.customer.CustomerRepository;
import com.surtiventas.backend.notification.NotificationService;
import com.surtiventas.backend.order.dto.OrderCreateRequest;
import com.surtiventas.backend.order.dto.OrderLineRequest;
import com.surtiventas.backend.pricing.PricingService;
import com.surtiventas.backend.pricing.dto.Quote;
import com.surtiventas.backend.pricing.dto.QuoteLine;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductRepository;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import com.surtiventas.backend.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final OrderStateMachine orderStateMachine;
    private final CustomerRepository customerRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final PricingService pricingService;

    public Page<Order> search(Long customerId, OrderStatus status, Long assignedDriverId, Pageable pageable) {
        return search(customerId, status, assignedDriverId, null, null, pageable);
    }

    public Page<Order> search(Long customerId, OrderStatus status, Long assignedDriverId, Long sellerId,
                              OrderOrigin origin, Pageable pageable) {
        return orderRepository.findAll(
                OrderSpecifications.withFilters(customerId, status, assignedDriverId, sellerId, origin), pageable);
    }

    public Order findById(Long id) {
        return orderRepository.findWithAssociationsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found: " + id));
    }

    public List<OrderStatusHistory> getHistory(Long orderId) {
        findById(orderId);
        return historyRepository.findByOrderIdOrderByChangedAtAsc(orderId);
    }

    @Transactional
    public Order create(OrderCreateRequest request, CustomUserDetails actingUser) {
        // Idempotent replay: a queued offline order re-synced with the same
        // client key returns the original order instead of duplicating it.
        String clientRequestId = normalizeClientRequestId(request.clientRequestId());
        if (clientRequestId != null) {
            Optional<Order> existing = orderRepository.findByClientRequestId(clientRequestId);
            if (existing.isPresent()) {
                return findById(existing.get().getId());
            }
        }

        Customer customer = customerRepository.findById(request.customerId())
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found: " + request.customerId()));
        if (!customer.isActive()) {
            throw new ApiException(HttpStatus.CONFLICT, "El cliente está inactivo");
        }
        User user = actingUser.getUser();

        // A store ordering from the portal: the order is credited to (and must
        // be confirmed by) the store's salesperson. Without an assigned
        // salesperson it goes straight to billing.
        boolean fromPortal = user.getRole() == Role.COMPRADOR;
        User seller = fromPortal ? customer.getSeller() : user;
        OrderStatus initialStatus = fromPortal && seller != null ? OrderStatus.POR_CONFIRMAR : OrderStatus.CREADO;

        Order order = Order.builder()
                .orderNumber(generateOrderNumber())
                .customer(customer)
                .clientRequestId(clientRequestId)
                .status(initialStatus)
                .origin(fromPortal ? OrderOrigin.PORTAL : OrderOrigin.VISITA)
                .seller(seller)
                .createdBy(user)
                .build();
        replaceLines(order, request.lines());

        order = orderRepository.save(order);
        if (initialStatus == OrderStatus.POR_CONFIRMAR) {
            recordHistory(order, null, initialStatus, user, "Pedido hecho por la tienda desde el catálogo");
            notificationService.onPortalOrderToConfirm(order);
        } else {
            recordHistory(order, null, initialStatus, user,
                    fromPortal ? "Pedido hecho por la tienda desde el catálogo" : "Pedido creado");
            notificationService.onOrderCreated(order);
        }

        return findById(order.getId());
    }

    /**
     * The salesperson adjusts a store's portal order before confirming it
     * (adds the promo, fixes quantities…). Only while it is POR_CONFIRMAR.
     */
    @Transactional
    public Order updateLines(Long orderId, List<OrderLineRequest> lines, CustomUserDetails actingUser) {
        Order order = findById(orderId);
        User user = actingUser.getUser();
        if (order.getStatus() != OrderStatus.POR_CONFIRMAR) {
            throw new ApiException(HttpStatus.CONFLICT, "Solo se pueden ajustar pedidos por confirmar");
        }
        requireOwningSeller(order, user);
        if (lines == null || lines.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "El pedido debe tener al menos un producto");
        }
        order.getLines().clear();
        replaceLines(order, lines);
        order = orderRepository.save(order);
        recordHistory(order, OrderStatus.POR_CONFIRMAR, OrderStatus.POR_CONFIRMAR, user, "Pedido ajustado por el vendedor");
        return findById(order.getId());
    }

    @Transactional
    public Order transition(Long orderId, OrderStatus targetStatus, String note, Long driverId, CustomUserDetails actingUser) {
        Order order = findById(orderId);
        User user = actingUser.getUser();
        Role role = user.getRole();

        OrderStatus currentStatus = order.getStatus();
        orderStateMachine.validate(currentStatus, targetStatus, role);
        if (currentStatus == OrderStatus.POR_CONFIRMAR && role == Role.VENDEDOR) {
            requireOwningSeller(order, user);
        }

        if (targetStatus == OrderStatus.ASIGNADO_RUTA) {
            order.setAssignedDriver(resolveDriver(driverId));
        }

        order.setStatus(targetStatus);
        order = orderRepository.save(order);

        recordHistory(order, currentStatus, targetStatus, user, note);
        if (currentStatus == OrderStatus.POR_CONFIRMAR && targetStatus == OrderStatus.CREADO) {
            // Confirmed by the salesperson: from here on it is a normal order.
            notificationService.onOrderCreated(order);
        } else {
            notificationService.onOrderTransition(order, currentStatus, targetStatus);
        }

        return findById(order.getId());
    }

    private void replaceLines(Order order, List<OrderLineRequest> lineRequests) {
        // The server always prices the order: special price of the store,
        // volume discounts and combos (see PricingService).
        Quote quote = pricingService.quote(order.getCustomer().getId(), lineRequests);
        for (QuoteLine q : quote.lines()) {
            Product product = productRepository.findById(q.productId())
                    .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + q.productId()));
            // No stock check here on purpose: the seller can take the order even
            // without stock; procurement + the stock guard happen at invoicing.
            order.addLine(OrderLine.builder()
                    .product(product)
                    .quantity(q.quantity())
                    .unitPrice(q.unitPrice())
                    .listPrice(q.listPrice())
                    .priceNote(q.note())
                    .subtotal(q.subtotal())
                    .build());
        }
        order.setDiscountAmount(quote.discount());
        order.setDiscountNote(quote.discountNote());
        order.setTotalAmount(quote.total());
    }

    /** A salesperson can only handle the portal orders of their own stores. */
    private void requireOwningSeller(Order order, User user) {
        if (user.getRole() == Role.ADMINISTRADOR) {
            return;
        }
        if (order.getSeller() == null || !order.getSeller().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Este pedido es de otro vendedor");
        }
    }

    private User resolveDriver(Long driverId) {
        if (driverId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Debe indicar el conductor asignado");
        }
        User driver = userRepository.findById(driverId)
                .orElseThrow(() -> new ResourceNotFoundException("Driver not found: " + driverId));
        if (driver.getRole() != Role.CONDUCTOR) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "El usuario indicado no tiene rol de conductor");
        }
        return driver;
    }

    private void recordHistory(Order order, OrderStatus from, OrderStatus to, User changedBy, String note) {
        OrderStatusHistory history = OrderStatusHistory.builder()
                .order(order)
                .fromStatus(from)
                .toStatus(to)
                .changedBy(changedBy)
                .note(note)
                .build();
        historyRepository.save(history);
    }

    private String normalizeClientRequestId(String clientRequestId) {
        if (clientRequestId == null || clientRequestId.isBlank()) {
            return null;
        }
        return clientRequestId.trim();
    }

    private String generateOrderNumber() {
        return "PED-" + Instant.now().toEpochMilli();
    }
}
