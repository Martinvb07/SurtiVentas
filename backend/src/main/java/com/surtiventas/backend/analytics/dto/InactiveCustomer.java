package com.surtiventas.backend.analytics.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record InactiveCustomer(
        Long customerId,
        String storeName,
        String ownerName,
        String phone,
        String address,
        Long sellerId,
        String sellerName,
        BigDecimal currentDebt,
        /** Null when the store never bought. */
        Instant lastOrderAt,
        /** Days since the last order, or since the store was created if it never bought. */
        long daysInactive,
        long orders,
        BigDecimal avgTicket,
        BigDecimal totalBought
) {
}
