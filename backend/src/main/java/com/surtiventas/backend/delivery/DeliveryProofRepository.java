package com.surtiventas.backend.delivery;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface DeliveryProofRepository extends JpaRepository<DeliveryProof, Long> {

    @Query("select d from DeliveryProof d join fetch d.deliveredBy where d.orderId = :orderId")
    Optional<DeliveryProof> findByOrderId(@Param("orderId") Long orderId);

    boolean existsByOrderId(Long orderId);
}
