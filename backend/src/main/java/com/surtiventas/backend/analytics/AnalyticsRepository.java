package com.surtiventas.backend.analytics;

import com.surtiventas.backend.order.Order;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Read-only queries behind the management reports. */
public interface AnalyticsRepository extends Repository<Order, Long> {

    String SOLD = "o.status not in (com.surtiventas.backend.order.OrderStatus.CANCELADO, "
            + "com.surtiventas.backend.order.OrderStatus.POR_CONFIRMAR)";

    /**
     * One row per sold line: order id, created at, order total, customer id/name,
     * seller id/name, product id/name/sku, category id/name, quantity, line
     * subtotal and unit cost (line snapshot, else the product's current cost).
     */
    @Query("select o.id, o.createdAt, o.totalAmount, cu.id, cu.storeName, s.id, s.fullName, "
            + "p.id, p.name, p.sku, c.id, c.name, l.quantity, l.subtotal, coalesce(l.unitCost, p.cost) "
            + "from Order o join o.customer cu left join o.seller s join o.lines l join l.product p "
            + "left join p.category c "
            + "where o.createdAt >= :from and o.createdAt < :to and " + SOLD)
    List<Object[]> saleLines(@Param("from") Instant from, @Param("to") Instant to);

    /**
     * Active customers with their last purchase: id, store, owner, phone, address,
     * seller id, seller name, current debt, last order at, orders, total bought.
     */
    @Query("select c.id, c.storeName, c.ownerName, c.phone, c.address, s.id, s.fullName, c.currentDebt, "
            + "max(o.createdAt), count(o.id), coalesce(sum(o.totalAmount), 0), c.createdAt "
            + "from Customer c left join c.seller s "
            + "left join Order o on o.customer = c and " + SOLD + " "
            + "where c.active = true and (:sellerId is null or s.id = :sellerId) "
            + "group by c.id, c.storeName, c.ownerName, c.phone, c.address, s.id, s.fullName, c.currentDebt, c.createdAt")
    List<Object[]> customerActivity(@Param("sellerId") Long sellerId);

    @Query("select count(c) from Customer c where c.createdAt >= :from and c.createdAt < :to")
    long newCustomers(@Param("from") Instant from, @Param("to") Instant to);

    @Query("select coalesce(sum(i.totalAmount), 0) from Invoice i where i.issuedAt >= :from and i.issuedAt < :to")
    BigDecimal invoiced(@Param("from") Instant from, @Param("to") Instant to);

    @Query("select coalesce(sum(p.amount), 0) from Payment p where p.paidAt >= :from and p.paidAt < :to")
    BigDecimal collected(@Param("from") Instant from, @Param("to") Instant to);

    @Query("select count(distinct h.order.id) from OrderStatusHistory h "
            + "where h.toStatus = :status and h.changedAt >= :from and h.changedAt < :to")
    long reachedStatus(@Param("status") com.surtiventas.backend.order.OrderStatus status,
                       @Param("from") Instant from, @Param("to") Instant to);

    @Query("select coalesce(sum(i.totalAmount - i.paidAmount - i.creditedAmount), 0) from Invoice i "
            + "where i.status <> com.surtiventas.backend.billing.InvoiceStatus.PAGADA and i.dueDate < :today")
    BigDecimal overdueDebt(@Param("today") LocalDate today);

    @Query("select count(p) from Product p where p.active = true and p.stock <= p.minStock")
    long lowStockProducts();

    @Query("select count(b) from ProductBatch b where b.quantity > 0 and b.expirationDate <= :until")
    long lotsExpiringBy(@Param("until") LocalDate until);
}
