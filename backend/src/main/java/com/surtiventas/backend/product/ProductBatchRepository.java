package com.surtiventas.backend.product;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ProductBatchRepository extends JpaRepository<ProductBatch, Long> {

    List<ProductBatch> findByProductIdOrderByExpirationDateAsc(Long productId);

    Optional<ProductBatch> findByProductIdAndBatchNumber(Long productId, String batchNumber);

    /** Lots that still have units, earliest expiry first (FEFO order). */
    @Query("select b from ProductBatch b where b.product.id = :productId and b.quantity > 0 "
            + "order by b.expirationDate asc, b.id asc")
    List<ProductBatch> findAvailable(@Param("productId") Long productId);

    /** Lots with units left that expire on or before the given date (expired ones included). */
    @Query("select b from ProductBatch b join fetch b.product p "
            + "where b.quantity > 0 and b.expirationDate <= :until and p.active = true "
            + "order by b.expirationDate asc, p.name asc")
    List<ProductBatch> findExpiringBy(@Param("until") LocalDate until);
}
