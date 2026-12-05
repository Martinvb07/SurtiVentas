package com.surtiventas.backend.collection.dto;

import java.math.BigDecimal;

/** Balance by age: not yet due, 1–30, 31–60, 61–90 and more than 90 days overdue. */
public record AgingBuckets(
        BigDecimal current,
        BigDecimal d1to30,
        BigDecimal d31to60,
        BigDecimal d61to90,
        BigDecimal over90,
        BigDecimal total) {
}
