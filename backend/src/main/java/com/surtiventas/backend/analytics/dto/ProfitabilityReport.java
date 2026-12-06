package com.surtiventas.backend.analytics.dto;

import java.time.LocalDate;
import java.util.List;

public record ProfitabilityReport(
        LocalDate from,
        LocalDate to,
        String groupBy,
        ProfitRow totals,
        List<ProfitRow> rows,
        /** Products sold in the period that still have no cost. */
        List<String> productsWithoutCost
) {
}
