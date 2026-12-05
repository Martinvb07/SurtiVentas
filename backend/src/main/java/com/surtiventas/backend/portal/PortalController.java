package com.surtiventas.backend.portal;

import com.surtiventas.backend.billing.InvoiceMapper;
import com.surtiventas.backend.billing.dto.InvoiceResponse;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderMapper;
import com.surtiventas.backend.order.dto.OrderResponse;
import com.surtiventas.backend.portal.dto.CatalogProductResponse;
import com.surtiventas.backend.portal.dto.PortalOrderRequest;
import com.surtiventas.backend.portal.dto.PortalSummaryResponse;
import jakarta.validation.Valid;
import com.surtiventas.backend.security.CustomUserDetails;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import com.surtiventas.backend.pricing.dto.PromotionResponse;
import com.surtiventas.backend.pricing.dto.Quote;
import java.util.List;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Buyer self-service portal. Locked to COMPRADOR; the store is derived from the
 * authenticated principal so no store id ever comes from the client.
 */
@RestController
@RequestMapping("/api/portal")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@PreAuthorize("hasRole('COMPRADOR')")
public class PortalController {

    private final PortalService portalService;
    private final OrderMapper orderMapper;
    private final InvoiceMapper invoiceMapper;
    private final com.surtiventas.backend.billing.InvoicePdfService invoicePdfService;

    @GetMapping("/invoices/{id}/pdf")
    public ResponseEntity<byte[]> invoicePdf(@AuthenticationPrincipal CustomUserDetails buyer,
                                             @org.springframework.web.bind.annotation.PathVariable Long id) {
        portalService.requireOwnInvoice(buyer, id);
        var pdf = invoicePdfService.render(id);
        return ResponseEntity.ok()
                .contentType(org.springframework.http.MediaType.APPLICATION_PDF)
                .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + pdf.fileName() + "\"")
                .body(pdf.data());
    }

    @PostMapping("/quote")
    public ResponseEntity<Quote> quote(@AuthenticationPrincipal CustomUserDetails buyer,
                                       @Valid @RequestBody PortalOrderRequest request) {
        return ResponseEntity.ok(portalService.quote(buyer, request.lines()));
    }

    @GetMapping("/combos")
    public ResponseEntity<List<PromotionResponse>> combos() {
        return ResponseEntity.ok(portalService.runningCombos());
    }

    @GetMapping("/summary")
    public ResponseEntity<PortalSummaryResponse> summary(@AuthenticationPrincipal CustomUserDetails buyer) {
        return ResponseEntity.ok(portalService.summary(buyer));
    }

    @GetMapping("/orders")
    public ResponseEntity<Page<OrderResponse>> orders(@AuthenticationPrincipal CustomUserDetails buyer,
                                                      Pageable pageable) {
        return ResponseEntity.ok(portalService.orders(buyer, pageable).map(orderMapper::toSummaryResponse));
    }

    @GetMapping("/invoices")
    public ResponseEntity<Page<InvoiceResponse>> invoices(@AuthenticationPrincipal CustomUserDetails buyer,
                                                          Pageable pageable) {
        return ResponseEntity.ok(portalService.invoices(buyer, pageable).map(invoiceMapper::toSummaryResponse));
    }

    @GetMapping("/catalog")
    public ResponseEntity<Page<CatalogProductResponse>> catalog(@AuthenticationPrincipal CustomUserDetails buyer,
                                                                @RequestParam(required = false) Long categoryId,
                                                                @RequestParam(required = false) String search,
                                                                @RequestParam(defaultValue = "false") boolean usual,
                                                                Pageable pageable) {
        return ResponseEntity.ok(portalService.catalog(buyer, categoryId, search, usual, pageable));
    }

    @PostMapping("/orders")
    public ResponseEntity<OrderResponse> placeOrder(@AuthenticationPrincipal CustomUserDetails buyer,
                                                    @Valid @RequestBody PortalOrderRequest request) {
        Order order = portalService.placeOrder(buyer, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(orderMapper.toResponse(order));
    }

    @PostMapping("/orders/{id}/cancel")
    public ResponseEntity<OrderResponse> cancelOrder(@AuthenticationPrincipal CustomUserDetails buyer,
                                                     @PathVariable Long id) {
        return ResponseEntity.ok(orderMapper.toResponse(portalService.cancelOrder(buyer, id)));
    }

    @PostMapping("/orders/repeat-last")
    public ResponseEntity<OrderResponse> repeatLastOrder(@AuthenticationPrincipal CustomUserDetails buyer) {
        Order order = portalService.repeatLastOrder(buyer);
        return ResponseEntity.status(HttpStatus.CREATED).body(orderMapper.toResponse(order));
    }
}
