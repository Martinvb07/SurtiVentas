package com.surtiventas.backend.pricing.dto;

import com.surtiventas.backend.order.dto.OrderLineRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record QuoteRequest(Long customerId, @NotNull @Valid List<OrderLineRequest> lines) {
}
