package com.surtiventas.backend.report.dto;

import jakarta.validation.constraints.NotBlank;

/** A column of an exported list. {@code type}: text (default), money, number or date. */
public record ExportColumn(@NotBlank String label, String type) {

    public String kind() {
        return type == null ? "text" : type;
    }
}
