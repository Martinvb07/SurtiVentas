package com.surtiventas.backend.auth.dto;

import jakarta.validation.constraints.NotBlank;

public record TwoFactorVerifyRequest(@NotBlank String challenge, @NotBlank String code) {
}
