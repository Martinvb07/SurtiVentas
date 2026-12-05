package com.surtiventas.backend.billing;

import com.surtiventas.backend.billing.dto.CreditNoteRequest;
import com.surtiventas.backend.billing.dto.CreditNoteResponse;
import com.surtiventas.backend.billing.dto.ReturnableLine;
import com.surtiventas.backend.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Returns of goods against an invoice (notas crédito). */
@RestController
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('FACTURADOR', 'ADMINISTRADOR')")
public class CreditNoteController {

    private final CreditNoteService creditNoteService;
    private final CreditNotePdfService pdfService;

    @GetMapping("/api/invoices/{invoiceId}/returnable")
    public List<ReturnableLine> returnable(@PathVariable Long invoiceId) {
        return creditNoteService.returnable(invoiceId);
    }

    @GetMapping("/api/invoices/{invoiceId}/credit-notes")
    public List<CreditNoteResponse> forInvoice(@PathVariable Long invoiceId) {
        return creditNoteService.forInvoice(invoiceId);
    }

    @PostMapping("/api/invoices/{invoiceId}/credit-notes")
    @ResponseStatus(HttpStatus.CREATED)
    public CreditNoteResponse create(@PathVariable Long invoiceId, @Valid @RequestBody CreditNoteRequest request,
                                     @AuthenticationPrincipal CustomUserDetails user) {
        return creditNoteService.create(invoiceId, request, user);
    }

    @GetMapping("/api/credit-notes")
    public Page<CreditNoteResponse> search(@PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC)
                                           Pageable pageable) {
        return creditNoteService.search(pageable);
    }

    @GetMapping("/api/credit-notes/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable Long id) {
        var pdf = pdfService.render(id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + pdf.fileName() + "\"")
                .body(pdf.data());
    }
}
