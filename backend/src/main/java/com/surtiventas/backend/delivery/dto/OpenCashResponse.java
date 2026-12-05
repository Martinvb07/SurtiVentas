package com.surtiventas.backend.delivery.dto;

import java.math.BigDecimal;
import java.util.List;

/** The driver's collections not yet closed: what should be in the bag right now. */
public record OpenCashResponse(
        List<CollectionLine> payments,
        List<MethodTotal> byMethod,
        BigDecimal cashTotal,
        BigDecimal digitalTotal,
        BigDecimal total) {
}
