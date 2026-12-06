package com.surtiventas.backend.analytics.dto;

import java.math.BigDecimal;

/** Running sales on day N of the period, this period vs previous (null once past today). */
public record CumulativePoint(int day, BigDecimal current, BigDecimal previous) {
}
