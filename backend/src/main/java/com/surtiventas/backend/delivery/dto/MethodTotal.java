package com.surtiventas.backend.delivery.dto;

import com.surtiventas.backend.billing.PaymentMethod;

import java.math.BigDecimal;

public record MethodTotal(PaymentMethod method, int count, BigDecimal amount) {
}
