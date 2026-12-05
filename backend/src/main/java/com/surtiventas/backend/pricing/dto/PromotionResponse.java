package com.surtiventas.backend.pricing.dto;

import com.surtiventas.backend.pricing.PromotionType;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record PromotionResponse(
        Long id,
        String name,
        PromotionType type,
        Long productId,
        String productName,
        Integer minQuantity,
        BigDecimal discountPercent,
        BigDecimal comboPrice,
        /** COMBO: what the set costs at list prices. */
        BigDecimal normalPrice,
        LocalDate startsOn,
        LocalDate endsOn,
        boolean active,
        /** Active and within its dates today. */
        boolean running,
        /** Short human description: "−10% desde 12 und", "3 productos por $ 25.000". */
        String label,
        List<Item> items) {

    public record Item(Long productId, String sku, String productName, int quantity, BigDecimal listPrice) {
    }
}
