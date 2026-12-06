package com.surtiventas.backend.inventory.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** Sets the counted units of a product (replaces any earlier figure). */
public record CountEntryRequest(@NotNull @Min(0) Integer counted) {
}
