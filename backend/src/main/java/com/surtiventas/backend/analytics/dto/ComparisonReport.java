package com.surtiventas.backend.analytics.dto;

import java.util.List;

public record ComparisonReport(
        String period,
        PeriodStats current,
        PeriodStats previous,
        PeriodStats lastYear,
        List<CumulativePoint> series,
        List<DeltaRow> bySeller,
        List<DeltaRow> byCategory,
        List<DeltaRow> risers,
        List<DeltaRow> fallers
) {
}
