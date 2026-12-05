package com.surtiventas.backend.pricing.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * An order priced for a store: special prices, volume discounts and combos.
 * total = subtotal - discount; savings = everything below list prices.
 */
public record Quote(
        List<QuoteLine> lines,
        List<QuoteCombo> combos,
        BigDecimal subtotal,
        BigDecimal discount,
        BigDecimal total,
        BigDecimal savings) {

    public String discountNote() {
        if (combos.isEmpty()) {
            return null;
        }
        return String.join(", ", combos.stream()
                .map(c -> c.times() > 1 ? c.name() + " ×" + c.times() : c.name())
                .toList());
    }
}
