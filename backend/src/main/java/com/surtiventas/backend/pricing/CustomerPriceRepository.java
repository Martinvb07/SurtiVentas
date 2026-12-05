package com.surtiventas.backend.pricing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface CustomerPriceRepository extends JpaRepository<CustomerPrice, Long> {

    @Query("select cp from CustomerPrice cp join fetch cp.product p left join fetch p.unitOfMeasure "
            + "where cp.customer.id = :customerId order by p.name")
    List<CustomerPrice> findByCustomer(@Param("customerId") Long customerId);

    @Query("select cp from CustomerPrice cp where cp.customer.id = :customerId and cp.product.id = :productId")
    Optional<CustomerPrice> find(@Param("customerId") Long customerId, @Param("productId") Long productId);

    /** How many special prices each store has: [customerId, count]. */
    @Query("select cp.customer.id, count(cp) from CustomerPrice cp group by cp.customer.id")
    List<Object[]> countByCustomer();
}
