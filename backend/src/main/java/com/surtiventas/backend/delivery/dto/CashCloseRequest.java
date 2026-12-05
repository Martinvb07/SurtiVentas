package com.surtiventas.backend.delivery.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CashCloseRequest(
        @NotNull @DecimalMin(value = "0", message = "El efectivo no puede ser negativo") BigDecimal declaredCash,
        @Size(max = 500) String note) {
}
