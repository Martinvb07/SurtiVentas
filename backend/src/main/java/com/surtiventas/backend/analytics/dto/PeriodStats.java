package com.surtiventas.backend.analytics.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PeriodStats(
        String label,
        LocalDate from,
        LocalDate to,
        BigDecimal sales,
        long orders,
        BigDecimal avgTicket,
        long customers,
        long units,
        BigDecimal margin
) {
}
