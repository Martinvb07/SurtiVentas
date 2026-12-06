package com.surtiventas.backend.analytics.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** The manager's end-of-day summary. "Prev" figures are the same weekday last week. */
public record DailySummary(
        LocalDate date,
        BigDecimal sales,
        BigDecimal salesPrev,
        long orders,
        long ordersPrev,
        BigDecimal avgTicket,
        BigDecimal margin,
        BigDecimal marginPct,
        BigDecimal invoiced,
        BigDecimal collected,
        long delivered,
        long incidents,
        long newCustomers,
        long customersServed,
        BigDecimal monthSales,
        BigDecimal overdueDebt,
        long lowStockProducts,
        long expiringLots,
        List<ProfitRow> topProducts,
        List<ProfitRow> sellers
) {
}
