package com.surtiventas.backend.order;

import com.surtiventas.backend.product.Product;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

@Entity
@Table(name = "order_line")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderLine {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @Column(nullable = false)
    private Integer quantity;

    @Column(name = "unit_price", nullable = false, precision = 14, scale = 2)
    private BigDecimal unitPrice;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal subtotal;

    /** The catalog price when the order was taken (unitPrice may be lower). */
    @Column(name = "list_price", precision = 14, scale = 2)
    private BigDecimal listPrice;

    /** Why unitPrice differs from listPrice ("Precio especial", "Promo …"). */
    @Column(name = "price_note", length = 160)
    private String priceNote;

    /**
     * Lots the invoiced units were taken from (FEFO), as
     * {@code "LOT|qty|yyyy-mm-dd;..."}; null for products without lots.
     */
    @Column(name = "picked_lots", length = 255)
    private String pickedLots;

    /** Unit cost when the line was invoiced, for margins. */
    @Column(name = "unit_cost", precision = 14, scale = 2)
    private BigDecimal unitCost;
}
