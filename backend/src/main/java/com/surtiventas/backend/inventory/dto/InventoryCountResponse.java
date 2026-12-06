package com.surtiventas.backend.inventory.dto;

import com.surtiventas.backend.inventory.InventoryCountStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * A count with its progress. Shortage/surplus figures are null when the
 * viewer counts blind (the warehouse does not see what the system expects).
 */
public record InventoryCountResponse(
        Long id,
        String countNumber,
        InventoryCountStatus status,
        String scope,
        String note,
        String createdByName,
        String closedByName,
        Instant createdAt,
        Instant closedAt,
        int totalLines,
        int countedLines,
        Integer linesWithDifference,
        Integer shortageUnits,
        BigDecimal shortageValue,
        Integer surplusUnits,
        BigDecimal surplusValue,
        boolean blind,
        List<InventoryCountLineResponse> lines
) {
}
