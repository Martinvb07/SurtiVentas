package com.surtiventas.backend.pricing.dto;

import com.surtiventas.backend.pricing.PromotionType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record PromotionRequest(
        @NotBlank @Size(max = 120) String name,
        @NotNull PromotionType type,
        Long productId,
        Integer minQuantity,
        BigDecimal discountPercent,
        BigDecimal comboPrice,
        LocalDate startsOn,
        LocalDate endsOn,
        @Valid List<PromotionItemRequest> items) {

    public record PromotionItemRequest(@NotNull Long productId, @NotNull Integer quantity) {
    }
}
