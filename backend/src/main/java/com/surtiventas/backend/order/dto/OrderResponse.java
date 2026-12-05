package com.surtiventas.backend.order.dto;

import com.surtiventas.backend.order.OrderStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record OrderResponse(
        Long id,
        String orderNumber,
        Long customerId,
        String customerName,
        OrderStatus status,
        com.surtiventas.backend.order.OrderOrigin origin,
        Long sellerId,
        String sellerName,
        Long createdById,
        Long assignedDriverId,
        String assignedDriverName,
        BigDecimal totalAmount,
        BigDecimal discountAmount,
        String discountNote,
        List<OrderLineResponse> lines,
        Instant createdAt,
        Instant updatedAt
) {
}
