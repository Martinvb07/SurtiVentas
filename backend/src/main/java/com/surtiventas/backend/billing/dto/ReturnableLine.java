package com.surtiventas.backend.billing.dto;

import java.math.BigDecimal;

/** A product of the invoice and how much of it can still be returned. */
public record ReturnableLine(
        Long productId,
        String sku,
        String productName,
        int sold,
        int returned,
        int available,
        /** Net unit price charged (what each returned unit credits). */
        BigDecimal unitPrice) {
}
