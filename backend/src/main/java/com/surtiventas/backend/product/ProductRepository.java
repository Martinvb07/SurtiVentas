package com.surtiventas.backend.product;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProductRepository extends JpaRepository<Product, Long>, JpaSpecificationExecutor<Product> {

    boolean existsBySku(String sku);

    boolean existsByBarcode(String barcode);

    boolean existsByBarcodeAndIdNot(String barcode, Long id);

    /** Scanner lookup: the code read may be the package barcode or the internal SKU. */
    @Query("select p from Product p join fetch p.category join fetch p.unitOfMeasure "
            + "where p.barcode = :code or lower(p.sku) = lower(:code)")
    List<Product> findByCode(@Param("code") String code);

    @Query("select p from Product p join fetch p.category join fetch p.unitOfMeasure where p.id = :id")
    Optional<Product> findWithAssociationsById(@Param("id") Long id);

    /**
     * Applies a stock delta atomically in the database: the row is updated only
     * if the result stays non-negative, so two concurrent sales of the last unit
     * can never both succeed (the database row lock serializes them). Returns
     * the number of rows updated: 0 means there was not enough stock.
     */
    @Modifying(flushAutomatically = true)
    @Query("update Product p set p.stock = p.stock + :delta where p.id = :id and p.stock + :delta >= 0")
    int applyStockDelta(@Param("id") Long id, @Param("delta") int delta);

    /** Reads the current stock straight from the database (bypasses the persistence context). */
    @Query("select p.stock from Product p where p.id = :id")
    Integer findStockById(@Param("id") Long id);

    // ---- Dashboard aggregations ----

    @Query("select count(p) from Product p where p.active = true and p.stock <= p.minStock")
    long countLowStock();

    @Query("select p from Product p where p.active = true and p.stock <= p.minStock order by (p.stock - p.minStock) asc")
    List<Product> findLowStock(Pageable pageable);
}
