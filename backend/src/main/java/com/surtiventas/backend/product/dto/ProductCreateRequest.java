package com.surtiventas.backend.product.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record ProductCreateRequest(
        @NotBlank @Size(max = 40) String sku,
        @Size(max = 64) String barcode,
        @NotBlank @Size(max = 150) String name,
        @Size(max = 500) String description,
        @NotNull Long categoryId,
        @NotNull Long unitOfMeasureId,
        @NotNull @DecimalMin(value = "0.0", inclusive = true) BigDecimal price,
        @DecimalMin(value = "0.0", inclusive = true) BigDecimal cost,
        @NotNull @Min(0) Integer initialStock,
        @NotNull @Min(0) Integer minStock,
        boolean batchTracked
) {
}
