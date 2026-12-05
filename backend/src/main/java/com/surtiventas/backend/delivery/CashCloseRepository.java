package com.surtiventas.backend.delivery;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface CashCloseRepository extends JpaRepository<CashClose, Long> {

    @Query("select c from CashClose c join fetch c.driver left join fetch c.receivedBy " +
            "where (:status is null or c.status = :status) " +
            "and (:driverId is null or c.driver.id = :driverId) " +
            "and c.closeDate between :from and :to " +
            "order by c.createdAt desc")
    List<CashClose> search(@Param("status") CashCloseStatus status,
                           @Param("driverId") Long driverId,
                           @Param("from") LocalDate from,
                           @Param("to") LocalDate to);

    @Query("select c from CashClose c join fetch c.driver left join fetch c.receivedBy where c.id = :id")
    Optional<CashClose> findDetailById(@Param("id") Long id);
}
