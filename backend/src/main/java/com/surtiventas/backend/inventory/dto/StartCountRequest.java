package com.surtiventas.backend.inventory.dto;

import jakarta.validation.constraints.Size;

/** {@code categoryId} null counts the whole active catalog. */
public record StartCountRequest(Long categoryId, @Size(max = 255) String note) {
}
