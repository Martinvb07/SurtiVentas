package com.surtiventas.backend.inventory.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

/** A scanner read: adds {@code quantity} (default 1) to the product with that barcode/SKU. */
public record ScanRequest(@NotBlank String code, @Min(1) Integer quantity) {
}
