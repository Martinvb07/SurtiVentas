package com.surtiventas.backend.report.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Any on-screen list, as the user filtered it, to turn into Excel or PDF.
 * Cells are strings or numbers in the same order as the columns.
 */
public record ExportRequest(
        @NotBlank @Size(max = 120) String title,
        @Size(max = 300) String subtitle,
        @NotEmpty @Valid List<ExportColumn> columns,
        @Size(max = 20000) List<List<Object>> rows,
        List<Object> totals) {
}
