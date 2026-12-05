package com.surtiventas.backend.delivery.dto;

import java.math.BigDecimal;

/** One stop of the driver's route: where to go and how much to collect. */
public record DeliveryStopResponse(
        Long orderId,
        String orderNumber,
        Long customerId,
        String customerName,
        String ownerName,
        String phone,
        String address,
        BigDecimal latitude,
        BigDecimal longitude,
        BigDecimal totalAmount,
        String invoiceNumber,
        BigDecimal balance) {
}
