package com.surtiventas.backend.delivery.dto;

import com.surtiventas.backend.delivery.CashCloseStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record CashCloseResponse(
        Long id,
        Long driverId,
        String driverName,
        LocalDate closeDate,
        int paymentsCount,
        BigDecimal cashTotal,
        BigDecimal digitalTotal,
        BigDecimal total,
        BigDecimal declaredCash,
        BigDecimal difference,
        String note,
        CashCloseStatus status,
        String receivedByName,
        Instant receivedAt,
        String receivedNote,
        Instant createdAt,
        List<MethodTotal> byMethod,
        List<CollectionLine> payments) {
}
