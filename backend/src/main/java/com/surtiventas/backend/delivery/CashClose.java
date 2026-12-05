package com.surtiventas.backend.delivery;

import com.surtiventas.backend.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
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
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** A driver's daily cash close: what was collected on the road and what is handed over. */
@Entity
@Table(name = "cash_close")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CashClose {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "driver_id", nullable = false)
    private User driver;

    @Column(name = "close_date", nullable = false)
    private LocalDate closeDate;

    @Column(name = "payments_count", nullable = false)
    private int paymentsCount;

    @Column(name = "cash_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal cashTotal;

    @Column(name = "digital_total", nullable = false, precision = 14, scale = 2)
    private BigDecimal digitalTotal;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal total;

    @Column(name = "declared_cash", nullable = false, precision = 14, scale = 2)
    private BigDecimal declaredCash;

    /** declaredCash - cashTotal: negative means money is missing. */
    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal difference;

    @Column(length = 500)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private CashCloseStatus status = CashCloseStatus.PENDIENTE;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "received_by")
    private User receivedBy;

    @Column(name = "received_at")
    private Instant receivedAt;

    @Column(name = "received_note", length = 500)
    private String receivedNote;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
}
