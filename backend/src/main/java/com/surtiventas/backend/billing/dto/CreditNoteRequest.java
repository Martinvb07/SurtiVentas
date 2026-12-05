package com.surtiventas.backend.billing.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record CreditNoteRequest(
        @NotBlank @Size(max = 255) String reason,
        @NotEmpty @Valid List<Line> lines) {

    public record Line(@NotNull Long productId, @NotNull Integer quantity, boolean restock) {
    }
}
