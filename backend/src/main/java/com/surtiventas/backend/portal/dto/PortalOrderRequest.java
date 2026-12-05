package com.surtiventas.backend.portal.dto;

import com.surtiventas.backend.order.dto.OrderLineRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/** An order a store places from the catalog; the store comes from the login. */
public record PortalOrderRequest(
        @NotEmpty @Valid @Size(max = 200) List<OrderLineRequest> lines,
        /** Idempotency key so a double tap / retry never duplicates the order. */
        @Size(max = 36) String clientRequestId
) {
}
