package com.surtiventas.backend.inventory;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InventoryCountRepository extends JpaRepository<InventoryCount, Long> {

    @Query("select distinct c from InventoryCount c join fetch c.createdBy left join fetch c.closedBy "
            + "left join fetch c.lines l left join fetch l.product p left join fetch p.category "
            + "where c.id = :id")
    Optional<InventoryCount> findDetail(@Param("id") Long id);

    @Query("select distinct c from InventoryCount c join fetch c.createdBy left join fetch c.closedBy "
            + "left join fetch c.lines order by c.createdAt desc")
    List<InventoryCount> findAllWithLines();

    boolean existsByStatus(InventoryCountStatus status);
}
