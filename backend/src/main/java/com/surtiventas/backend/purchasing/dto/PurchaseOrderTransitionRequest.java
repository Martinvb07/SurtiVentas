package com.surtiventas.backend.purchasing.dto;

import com.surtiventas.backend.purchasing.PurchaseOrderStatus;
import jakarta.validation.constraints.NotNull;

public record PurchaseOrderTransitionRequest(
        @NotNull PurchaseOrderStatus targetStatus,
        String note,
        /** Lot and expiry per line, required for batch-tracked products when entering into inventory. */
        java.util.List<LotEntry> lots
) {
    public record LotEntry(Long lineId, String batchNumber, java.time.LocalDate expirationDate) {
    }
}
