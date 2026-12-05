package com.surtiventas.backend.billing;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface CreditNoteRepository extends JpaRepository<CreditNote, Long> {

    @Query("select distinct n from CreditNote n join fetch n.createdBy left join fetch n.lines l "
            + "left join fetch l.product where n.invoice.id = :invoiceId order by n.createdAt desc")
    List<CreditNote> findByInvoice(@Param("invoiceId") Long invoiceId);

    @Query("select distinct n from CreditNote n join fetch n.invoice join fetch n.customer join fetch n.createdBy "
            + "left join fetch n.lines l left join fetch l.product where n.id = :id")
    Optional<CreditNote> findDetail(@Param("id") Long id);

    @Query(value = "select n from CreditNote n join fetch n.invoice join fetch n.customer join fetch n.createdBy",
            countQuery = "select count(n) from CreditNote n")
    Page<CreditNote> findAllWithRefs(Pageable pageable);

    /** Units already returned per product for an invoice: [productId, quantity]. */
    @Query("select l.product.id, sum(l.quantity) from CreditNoteLine l where l.creditNote.invoice.id = :invoiceId "
            + "group by l.product.id")
    List<Object[]> returnedByProduct(@Param("invoiceId") Long invoiceId);
}
