package com.surtiventas.backend.delivery;

import com.surtiventas.backend.billing.PaymentMethod;
import com.surtiventas.backend.delivery.dto.CashCloseReceiveRequest;
import com.surtiventas.backend.delivery.dto.CashCloseRequest;
import com.surtiventas.backend.delivery.dto.CashCloseResponse;
import com.surtiventas.backend.delivery.dto.DeliveryForm;
import com.surtiventas.backend.delivery.dto.DeliveryProofResponse;
import com.surtiventas.backend.delivery.dto.DeliveryResultResponse;
import com.surtiventas.backend.delivery.dto.DeliveryStopResponse;
import com.surtiventas.backend.delivery.dto.OpenCashResponse;
import com.surtiventas.backend.security.CustomUserDetails;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.TimeUnit;

/** Delivery at the door (collection + proof) and the driver's daily cash close. */
@RestController
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
public class DeliveryController {

    private final DeliveryService deliveryService;
    private final CashCloseService cashCloseService;

    @GetMapping("/api/deliveries/mine")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'CONDUCTOR')")
    public List<DeliveryStopResponse> mine(@AuthenticationPrincipal CustomUserDetails actingUser) {
        return deliveryService.myStops(actingUser);
    }

    @PostMapping(value = "/api/deliveries/{orderId}/complete", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'CONDUCTOR')")
    public DeliveryResultResponse complete(@PathVariable Long orderId,
                                           @RequestParam(required = false) String receivedByName,
                                           @RequestParam(required = false) BigDecimal latitude,
                                           @RequestParam(required = false) BigDecimal longitude,
                                           @RequestParam(required = false) Integer accuracyMeters,
                                           @RequestParam(required = false) String note,
                                           @RequestParam(required = false) BigDecimal paymentAmount,
                                           @RequestParam(required = false) PaymentMethod paymentMethod,
                                           @RequestParam(required = false) String paymentReference,
                                           @RequestParam(required = false) MultipartFile photo,
                                           @RequestParam(required = false) MultipartFile signature,
                                           @AuthenticationPrincipal CustomUserDetails actingUser) {
        DeliveryForm form = new DeliveryForm(receivedByName, latitude, longitude, accuracyMeters, note,
                paymentAmount, paymentMethod, paymentReference);
        return deliveryService.complete(orderId, form, photo, signature, actingUser);
    }

    @GetMapping("/api/deliveries/{orderId}/proof")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR', 'BODEGUERO', 'CONDUCTOR', 'FACTURADOR')")
    public ResponseEntity<DeliveryProofResponse> proof(@PathVariable Long orderId) {
        return ResponseEntity.ok(deliveryService.getProof(orderId));
    }

    @GetMapping("/api/deliveries/{orderId}/proof/photo")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR', 'BODEGUERO', 'CONDUCTOR', 'FACTURADOR')")
    public ResponseEntity<byte[]> photo(@PathVariable Long orderId) {
        return image(deliveryService.getPhoto(orderId));
    }

    @GetMapping("/api/deliveries/{orderId}/proof/signature")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR', 'BODEGUERO', 'CONDUCTOR', 'FACTURADOR')")
    public ResponseEntity<byte[]> signature(@PathVariable Long orderId) {
        return image(deliveryService.getSignature(orderId));
    }

    // ---- Cierre de caja ----

    @GetMapping("/api/cash-closes/open")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'CONDUCTOR')")
    public OpenCashResponse open(@AuthenticationPrincipal CustomUserDetails actingUser) {
        return cashCloseService.open(actingUser);
    }

    @PostMapping("/api/cash-closes")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'CONDUCTOR')")
    public CashCloseResponse close(@Valid @RequestBody CashCloseRequest request,
                                   @AuthenticationPrincipal CustomUserDetails actingUser) {
        return cashCloseService.close(request, actingUser);
    }

    @GetMapping("/api/cash-closes")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'FACTURADOR', 'CONDUCTOR')")
    public List<CashCloseResponse> search(@RequestParam(required = false) CashCloseStatus status,
                                          @RequestParam(required = false) Long driverId,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                          @AuthenticationPrincipal CustomUserDetails actingUser) {
        return cashCloseService.search(status, driverId, from, to, actingUser);
    }

    @GetMapping("/api/cash-closes/{id}")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'FACTURADOR', 'CONDUCTOR')")
    public CashCloseResponse detail(@PathVariable Long id, @AuthenticationPrincipal CustomUserDetails actingUser) {
        return cashCloseService.detail(id, actingUser);
    }

    @PostMapping("/api/cash-closes/{id}/receive")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'FACTURADOR')")
    public CashCloseResponse receive(@PathVariable Long id, @RequestBody(required = false) CashCloseReceiveRequest request,
                                     @AuthenticationPrincipal CustomUserDetails actingUser) {
        return cashCloseService.receive(id, request == null ? null : request.note(), actingUser);
    }

    private static ResponseEntity<byte[]> image(DeliveryService.ProofImage img) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(img.contentType()))
                .cacheControl(CacheControl.maxAge(1, TimeUnit.HOURS).cachePrivate())
                .body(img.data());
    }
}
