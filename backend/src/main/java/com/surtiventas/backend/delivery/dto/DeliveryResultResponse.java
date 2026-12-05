package com.surtiventas.backend.delivery.dto;

import com.surtiventas.backend.billing.PaymentMethod;
import com.surtiventas.backend.order.OrderStatus;

import java.math.BigDecimal;

/** What happened at the door: the order's new state and what was collected. */
public record DeliveryResultResponse(
        Long orderId,
        String orderNumber,
        OrderStatus status,
        BigDecimal collected,
        PaymentMethod method,
        BigDecimal pendingBalance) {
}
