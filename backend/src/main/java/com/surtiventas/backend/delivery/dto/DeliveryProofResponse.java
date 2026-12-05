package com.surtiventas.backend.delivery.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record DeliveryProofResponse(
        Long orderId,
        String receivedByName,
        boolean hasPhoto,
        boolean hasSignature,
        BigDecimal latitude,
        BigDecimal longitude,
        Integer accuracyMeters,
        String note,
        String deliveredByName,
        Instant deliveredAt) {
}
