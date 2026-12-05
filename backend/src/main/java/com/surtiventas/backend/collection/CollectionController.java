package com.surtiventas.backend.collection;

import com.surtiventas.backend.collection.dto.AgingReport;
import com.surtiventas.backend.collection.dto.CustomerStatement;
import com.surtiventas.backend.collection.dto.ReminderResponse;
import com.surtiventas.backend.collection.dto.WhatsappReminder;
import com.surtiventas.backend.security.CustomUserDetails;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Cartera por edades and collection reminders. */
@RestController
@RequestMapping("/api/collections")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'FACTURADOR', 'VENDEDOR')")
public class CollectionController {

    private final CollectionService collectionService;

    @GetMapping("/aging")
    public AgingReport aging(@RequestParam(required = false) Long sellerId,
                             @AuthenticationPrincipal CustomUserDetails actingUser) {
        return collectionService.aging(sellerId, actingUser);
    }

    @GetMapping("/settings")
    public Map<String, Boolean> settings() {
        return Map.of("emailEnabled", collectionService.emailEnabled());
    }

    @GetMapping("/customers/{customerId}")
    public CustomerStatement statement(@PathVariable Long customerId,
                                       @AuthenticationPrincipal CustomUserDetails actingUser) {
        return collectionService.statement(customerId, actingUser);
    }

    @PostMapping("/customers/{customerId}/whatsapp")
    public WhatsappReminder whatsapp(@PathVariable Long customerId,
                                     @AuthenticationPrincipal CustomUserDetails actingUser) {
        return collectionService.whatsapp(customerId, actingUser);
    }

    @PostMapping("/customers/{customerId}/email")
    public ReminderResponse email(@PathVariable Long customerId,
                                  @AuthenticationPrincipal CustomUserDetails actingUser) {
        return collectionService.email(customerId, actingUser);
    }
}
