package com.surtiventas.backend.billing.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record CreditNoteResponse(
        Long id,
        String noteNumber,
        Long invoiceId,
        String invoiceNumber,
        Long customerId,
        String customerName,
        String reason,
        BigDecimal totalAmount,
        BigDecimal appliedAmount,
        BigDecimal refundAmount,
        String createdByName,
        Instant createdAt,
        List<Line> lines) {

    public record Line(Long productId, String sku, String productName, int quantity,
                       BigDecimal unitPrice, BigDecimal subtotal, boolean restocked) {
    }
}
