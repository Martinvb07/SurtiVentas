package com.surtiventas.backend.report;

import com.surtiventas.backend.report.dto.ExportRequest;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.text.Normalizer;

/** "Exportar a Excel / PDF" for any list on screen. */
@RestController
@RequestMapping("/api/exports")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@PreAuthorize("isAuthenticated()")
public class ExportController {

    private static final MediaType XLSX =
            MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

    private final ExportService exportService;

    @PostMapping("/xlsx")
    public ResponseEntity<byte[]> xlsx(@Valid @RequestBody ExportRequest request) {
        return file(exportService.xlsx(request), XLSX, request.title(), "xlsx");
    }

    @PostMapping("/pdf")
    public ResponseEntity<byte[]> pdf(@Valid @RequestBody ExportRequest request) {
        return file(exportService.pdf(request), MediaType.APPLICATION_PDF, request.title(), "pdf");
    }

    static ResponseEntity<byte[]> file(byte[] data, MediaType type, String title, String ext) {
        String base = Normalizer.normalize(title, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                .replaceAll("[^A-Za-z0-9]+", "-").replaceAll("(^-|-$)", "").toLowerCase();
        String name = (base.isEmpty() ? "surtiventas" : base) + "." + ext;
        return ResponseEntity.ok()
                .contentType(type)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(name, StandardCharsets.UTF_8).build().toString())
                .body(data);
    }
}
