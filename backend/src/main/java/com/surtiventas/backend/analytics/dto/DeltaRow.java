package com.surtiventas.backend.analytics.dto;

import java.math.BigDecimal;

/** One seller / category / product now vs the previous period. Change in % (null when previous is 0). */
public record DeltaRow(String label, BigDecimal current, BigDecimal previous, BigDecimal changePct) {
}
