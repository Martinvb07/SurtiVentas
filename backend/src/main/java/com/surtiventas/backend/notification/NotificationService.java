package com.surtiventas.backend.notification;

import com.surtiventas.backend.notification.dto.NotificationMessage;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderStatus;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.user.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.EnumMap;
import java.util.Map;

/**
 * Turns order lifecycle changes into real-time notifications for the role that
 * owns the next step, published to that role's STOMP topic
 * ({@code /topic/notifications/<ROLE>}).
 */
@Service
@RequiredArgsConstructor
public class NotificationService {

    private record Target(Role role, String title) {
    }

    /** Which role to alert when an order enters a given status. */
    private static final Map<OrderStatus, Target> TARGETS = buildTargets();

    private final SimpMessagingTemplate messagingTemplate;

    /** A brand-new order is waiting for the biller to review and invoice it. */
    public void onOrderCreated(Order order) {
        send(Role.FACTURADOR, "Nuevo pedido para facturar", order);
    }

    /** A store ordered from the catalog: tell its salesperson to review and confirm it. */
    public void onPortalOrderToConfirm(Order order) {
        if (order.getSeller() == null) {
            return;
        }
        NotificationMessage notification = new NotificationMessage(
                "POR_CONFIRMAR",
                "Pedido de tienda por confirmar",
                order.getCustomer().getStoreName() + " te dejó el pedido " + order.getOrderNumber(),
                order.getId(),
                order.getOrderNumber(),
                Instant.now());
        messagingTemplate.convertAndSend(userTopic(order.getSeller().getId()), notification);
    }

    /** Personal topic of one user (e.g. a salesperson's own stores). */
    public static String userTopic(Long userId) {
        return "/topic/notifications.user." + userId;
    }

    public void onOrderTransition(Order order, OrderStatus from, OrderStatus to) {
        Target target = TARGETS.get(to);
        if (target == null) {
            return;
        }
        send(target.role(), target.title(), order);
    }

    /** A product just fell to (or below) its minimum stock: warn bodega and gerencia. */
    public void onLowStock(Product product) {
        boolean out = product.getStock() <= 0;
        NotificationMessage notification = new NotificationMessage(
                out ? "STOCK_AGOTADO" : "STOCK_BAJO",
                out ? "Producto agotado" : "Stock bajo",
                product.getName() + (out ? " se agotó" : " — quedan " + product.getStock()
                        + " (mínimo " + product.getMinStock() + ")"),
                null,
                null,
                Instant.now());
        messagingTemplate.convertAndSend("/topic/notifications." + Role.BODEGUERO.name(), notification);
        messagingTemplate.convertAndSend("/topic/notifications." + Role.ADMINISTRADOR.name(), notification);
    }

    /** Daily lot check: expired lots to write off and lots close to expiring to move first. */
    public void onExpiringLots(int expired, int soon) {
        String body = (expired > 0 ? expired + (expired == 1 ? " lote vencido" : " lotes vencidos") : "")
                + (expired > 0 && soon > 0 ? " y " : "")
                + (soon > 0 ? soon + (soon == 1 ? " lote vence" : " lotes vencen") + " en menos de 15 días" : "");
        NotificationMessage notification = new NotificationMessage(
                "LOTES_VENCIMIENTO", "Revisa vencimientos", body, null, null, Instant.now());
        messagingTemplate.convertAndSend("/topic/notifications." + Role.BODEGUERO.name(), notification);
        messagingTemplate.convertAndSend("/topic/notifications." + Role.ADMINISTRADOR.name(), notification);
    }

    /** Automatic purchasing left draft purchase orders to review and send. */
    public void onDraftPurchaseOrders(int count, java.math.BigDecimal total) {
        NotificationMessage notification = new NotificationMessage(
                "OC_BORRADOR",
                count == 1 ? "Orden de compra lista para revisar" : count + " órdenes de compra listas para revisar",
                "Compras sugeridas por $" + String.format(java.util.Locale.US, "%,.0f", total).replace(',', '.')
                        + " en borrador",
                null,
                null,
                Instant.now());
        messagingTemplate.convertAndSend("/topic/notifications." + Role.ADMINISTRADOR.name(), notification);
        messagingTemplate.convertAndSend("/topic/notifications." + Role.FACTURADOR.name(), notification);
    }

    /** End-of-day summary for the managers. */
    public void onDailySummary(String title, String body) {
        NotificationMessage notification = new NotificationMessage(
                "RESUMEN_DIA", title, body, null, null, Instant.now());
        messagingTemplate.convertAndSend("/topic/notifications." + Role.ADMINISTRADOR.name(), notification);
    }

    /** The nightly database copy is missing or old. */
    public void onBackupStale(String body) {
        NotificationMessage notification = new NotificationMessage(
                "BACKUP", "Copia de seguridad atrasada", body, null, null, Instant.now());
        messagingTemplate.convertAndSend("/topic/notifications." + Role.ADMINISTRADOR.name(), notification);
    }

    /** A driver closed their cash for the day: the office must receive the money. */
    public void onCashClosed(Long closeId, String driverName, java.math.BigDecimal total) {
        NotificationMessage notification = new NotificationMessage(
                "CIERRE_CAJA",
                "Cierre de caja por recibir",
                driverName + " cerró caja por $" + String.format(java.util.Locale.US, "%,.0f", total).replace(',', '.'),
                null,
                null,
                Instant.now());
        messagingTemplate.convertAndSend("/topic/notifications." + Role.FACTURADOR.name(), notification);
        messagingTemplate.convertAndSend("/topic/notifications." + Role.ADMINISTRADOR.name(), notification);
    }

    private void send(Role role, String title, Order order) {
        NotificationMessage notification = new NotificationMessage(
                order.getStatus().name(),
                title,
                "Pedido " + order.getOrderNumber() + " — " + order.getCustomer().getStoreName(),
                order.getId(),
                order.getOrderNumber(),
                Instant.now());
        // Dot separator (not slash) so the destination is a valid single-segment
        // RabbitMQ topic when the STOMP broker relay is used in HA mode.
        messagingTemplate.convertAndSend("/topic/notifications." + role.name(), notification);
    }

    private static Map<OrderStatus, Target> buildTargets() {
        Map<OrderStatus, Target> targets = new EnumMap<>(OrderStatus.class);
        targets.put(OrderStatus.FACTURADO, new Target(Role.BODEGUERO, "Pedido facturado, listo para alistar"));
        targets.put(OrderStatus.ASIGNADO_RUTA, new Target(Role.CONDUCTOR, "Pedido asignado a tu ruta"));
        targets.put(OrderStatus.ENTREGADO, new Target(Role.FACTURADOR, "Pedido entregado, registrar pago"));
        targets.put(OrderStatus.NOVEDAD, new Target(Role.ADMINISTRADOR, "Novedad reportada en un pedido"));
        return targets;
    }
}
