package com.surtiventas.backend.billing;

import com.surtiventas.backend.order.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InvoiceRepository extends JpaRepository<Invoice, Long>, JpaSpecificationExecutor<Invoice> {

    boolean existsByOrderId(Long orderId);

    Optional<Invoice> findByOrderId(Long orderId);

    // ---- Cartera (aging) ----

    @Query("select i from Invoice i join fetch i.customer c join fetch i.order left join fetch c.seller " +
            "where i.status <> com.surtiventas.backend.billing.InvoiceStatus.PAGADA " +
            "and (:customerId is null or c.id = :customerId) " +
            "and (:sellerId is null or c.seller.id = :sellerId) order by i.dueDate")
    List<Invoice> findOpen(@Param("customerId") Long customerId, @Param("sellerId") Long sellerId);

    // ---- Buyer portal (account statement) ----

    long countByCustomerIdAndStatusNot(Long customerId, InvoiceStatus status);

    @Query("select count(i) from Invoice i where i.customer.id = :customerId " +
            "and i.status <> com.surtiventas.backend.billing.InvoiceStatus.PAGADA and i.dueDate < CURRENT_DATE")
    long countOverdueByCustomerId(@Param("customerId") Long customerId);

    @Query("select min(i.dueDate) from Invoice i where i.customer.id = :customerId " +
            "and i.status <> com.surtiventas.backend.billing.InvoiceStatus.PAGADA")
    java.time.LocalDate findNextDueDateByCustomerId(@Param("customerId") Long customerId);

    @Query("select distinct i from Invoice i " +
            "join fetch i.order " +
            "join fetch i.customer " +
            "left join fetch i.payments p " +
            "left join fetch p.registeredBy " +
            "where i.id = :id")
    Optional<Invoice> findDetailById(@Param("id") Long id);

    // ---- Finance report (income) ----

    @Query("select coalesce(sum(i.totalAmount), 0) from Invoice i")
    java.math.BigDecimal sumInvoicedTotal();

    @Query("select coalesce(sum(i.totalAmount), 0) from Invoice i where i.issuedAt >= :from")
    java.math.BigDecimal sumInvoicedSince(@Param("from") java.time.Instant from);

    @Query("select function('date_format', i.issuedAt, '%Y-%m'), coalesce(sum(i.totalAmount), 0) from Invoice i " +
            "where i.issuedAt >= :from group by function('date_format', i.issuedAt, '%Y-%m')")
    List<Object[]> invoicedByMonthSince(@Param("from") java.time.Instant from);

    /** Freshly taken orders (CREADO) that don't have an invoice yet — the biller's queue. */
    @Query("select o from Order o join fetch o.customer " +
            "where o.status = com.surtiventas.backend.order.OrderStatus.CREADO " +
            "and not exists (select 1 from Invoice i where i.order = o) " +
            "order by o.createdAt asc")
    List<Order> findBillableOrders();
}
