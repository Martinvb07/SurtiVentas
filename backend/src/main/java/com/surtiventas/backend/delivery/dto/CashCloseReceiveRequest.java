package com.surtiventas.backend.delivery.dto;

import jakarta.validation.constraints.Size;

public record CashCloseReceiveRequest(@Size(max = 500) String note) {
}
