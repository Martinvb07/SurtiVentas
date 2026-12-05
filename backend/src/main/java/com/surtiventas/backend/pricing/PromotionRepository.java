package com.surtiventas.backend.pricing;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface PromotionRepository extends JpaRepository<Promotion, Long> {

    @Query("select distinct p from Promotion p left join fetch p.product left join fetch p.items i "
            + "left join fetch i.product order by p.active desc, p.createdAt desc")
    List<Promotion> findAllWithItems();

    @Query("select distinct p from Promotion p left join fetch p.product left join fetch p.items i "
            + "left join fetch i.product where p.active = true")
    List<Promotion> findActiveWithItems();

    @Query("select distinct p from Promotion p left join fetch p.product left join fetch p.items i "
            + "left join fetch i.product where p.id = :id")
    Optional<Promotion> findWithItems(Long id);
}
