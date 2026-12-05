package com.surtiventas.backend.delivery.dto;

import com.surtiventas.backend.billing.PaymentMethod;

import java.math.BigDecimal;

/**
 * The driver's report at the door. {@code paymentAmount} null or zero means the
 * store keeps it on credit (cartera); otherwise it is registered on the invoice.
 */
public record DeliveryForm(
        String receivedByName,
        BigDecimal latitude,
        BigDecimal longitude,
        Integer accuracyMeters,
        String note,
        BigDecimal paymentAmount,
        PaymentMethod paymentMethod,
        String paymentReference) {
}
