package com.surtiventas.backend.order.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

/** New product lines for an order the salesperson is adjusting before confirming it. */
public record OrderLinesUpdateRequest(
        @NotEmpty @Valid List<OrderLineRequest> lines
) {
}
