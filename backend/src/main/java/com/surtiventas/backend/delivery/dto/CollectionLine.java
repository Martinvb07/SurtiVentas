package com.surtiventas.backend.delivery.dto;

import com.surtiventas.backend.billing.PaymentMethod;

import java.math.BigDecimal;
import java.time.Instant;

/** One payment the driver collected, as listed in the cash close. */
public record CollectionLine(
        Long paymentId,
        String orderNumber,
        String invoiceNumber,
        String customerName,
        BigDecimal amount,
        PaymentMethod method,
        String reference,
        Instant paidAt) {
}
