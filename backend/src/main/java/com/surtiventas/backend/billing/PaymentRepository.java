package com.surtiventas.backend.billing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    @Query("select coalesce(sum(p.amount), 0) from Payment p")
    BigDecimal sumCollectedTotal();

    @Query("select coalesce(sum(p.amount), 0) from Payment p where p.paidAt >= :from")
    BigDecimal sumCollectedSince(@Param("from") Instant from);

    @Query("select function('date_format', p.paidAt, '%Y-%m'), coalesce(sum(p.amount), 0) from Payment p " +
            "where p.paidAt >= :from group by function('date_format', p.paidAt, '%Y-%m')")
    List<Object[]> collectedByMonthSince(@Param("from") Instant from);

    // ---- Cash collected on the road (cierre de caja) ----

    @Query("select p from Payment p join fetch p.invoice i join fetch i.customer join fetch i.order " +
            "where p.registeredBy.id = :userId and p.cashCloseId is null order by p.paidAt")
    List<Payment> findOpenByCollector(@Param("userId") Long userId);

    @Query("select p from Payment p join fetch p.invoice i join fetch i.customer join fetch i.order " +
            "where p.cashCloseId = :closeId order by p.paidAt")
    List<Payment> findByCashClose(@Param("closeId") Long closeId);
}
