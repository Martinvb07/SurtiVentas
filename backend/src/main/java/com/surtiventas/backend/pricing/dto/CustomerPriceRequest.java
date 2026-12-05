package com.surtiventas.backend.pricing.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record CustomerPriceRequest(@NotNull Long productId, @NotNull @DecimalMin("1") BigDecimal price) {
}
