package com.surtiventas.backend.pricing.dto;

import java.math.BigDecimal;

public record QuoteCombo(Long promotionId, String name, int times, BigDecimal discount) {
}
