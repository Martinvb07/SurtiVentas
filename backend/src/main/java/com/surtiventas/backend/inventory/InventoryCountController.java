package com.surtiventas.backend.inventory;

import com.surtiventas.backend.inventory.dto.CountEntryRequest;
import com.surtiventas.backend.inventory.dto.InventoryCountResponse;
import com.surtiventas.backend.inventory.dto.ScanRequest;
import com.surtiventas.backend.inventory.dto.StartCountRequest;
import com.surtiventas.backend.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/inventory-counts")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'BODEGUERO')")
public class InventoryCountController {

    private final InventoryCountService service;

    @GetMapping
    public List<InventoryCountResponse> list(@AuthenticationPrincipal CustomUserDetails user) {
        return service.list(user);
    }

    @GetMapping("/{id}")
    public InventoryCountResponse get(@PathVariable Long id, @AuthenticationPrincipal CustomUserDetails user) {
        return service.get(id, user);
    }

    @PostMapping
    public ResponseEntity<InventoryCountResponse> start(@Valid @RequestBody StartCountRequest request,
                                                        @AuthenticationPrincipal CustomUserDetails user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.start(request.categoryId(), request.note(), user));
    }

    @PutMapping("/{id}/lines/{productId}")
    public InventoryCountResponse record(@PathVariable Long id, @PathVariable Long productId,
                                         @Valid @RequestBody CountEntryRequest request,
                                         @AuthenticationPrincipal CustomUserDetails user) {
        return service.record(id, productId, request.counted(), user);
    }

    @PostMapping("/{id}/scan")
    public InventoryCountResponse scan(@PathVariable Long id, @Valid @RequestBody ScanRequest request,
                                       @AuthenticationPrincipal CustomUserDetails user) {
        return service.scan(id, request.code(), request.quantity() == null ? 1 : request.quantity(), user);
    }

    @PostMapping("/{id}/close")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public InventoryCountResponse close(@PathVariable Long id, @AuthenticationPrincipal CustomUserDetails user) {
        return service.close(id, user);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public InventoryCountResponse cancel(@PathVariable Long id, @AuthenticationPrincipal CustomUserDetails user) {
        return service.cancel(id, user);
    }
}
