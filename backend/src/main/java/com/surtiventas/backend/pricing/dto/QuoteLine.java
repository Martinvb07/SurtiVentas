package com.surtiventas.backend.pricing.dto;

import java.math.BigDecimal;

/**
 * One priced line. {@code note} says why unitPrice is below listPrice;
 * {@code hint} nudges toward a nearby volume discount ("Lleva 2 más…").
 */
public record QuoteLine(
        Long productId,
        String sku,
        String productName,
        int quantity,
        BigDecimal listPrice,
        BigDecimal unitPrice,
        BigDecimal subtotal,
        String note,
        String hint) {
}
