package com.surtiventas.backend.pricing;

import com.surtiventas.backend.pricing.dto.CustomerPriceRequest;
import com.surtiventas.backend.pricing.dto.CustomerPriceResponse;
import com.surtiventas.backend.pricing.dto.PromotionRequest;
import com.surtiventas.backend.pricing.dto.PromotionResponse;
import com.surtiventas.backend.pricing.dto.Quote;
import com.surtiventas.backend.pricing.dto.QuoteRequest;
import com.surtiventas.backend.security.CustomUserDetails;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Promotions, special prices per store and order quotes. */
@RestController
@RequestMapping("/api/pricing")
@RequiredArgsConstructor
public class PricingController {

    private final PricingService pricingService;
    private final PricingAdminService adminService;

    /** Prices an order before it is sent, exactly as the server will. */
    @PostMapping("/quote")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR', 'FACTURADOR')")
    public Quote quote(@Valid @RequestBody QuoteRequest request) {
        return pricingService.quote(request.customerId(), request.lines());
    }

    @GetMapping("/promotions")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR', 'FACTURADOR')")
    public List<PromotionResponse> promotions(@RequestParam(defaultValue = "false") boolean running) {
        return adminService.promotions(running);
    }

    @PostMapping("/promotions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public PromotionResponse create(@Valid @RequestBody PromotionRequest request,
                                    @AuthenticationPrincipal CustomUserDetails user) {
        return adminService.create(request, user);
    }

    @PutMapping("/promotions/{id}")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public PromotionResponse update(@PathVariable Long id, @Valid @RequestBody PromotionRequest request) {
        return adminService.update(id, request);
    }

    @PatchMapping("/promotions/{id}/active")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public PromotionResponse setActive(@PathVariable Long id, @RequestParam boolean value) {
        return adminService.setActive(id, value);
    }

    @DeleteMapping("/promotions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public void delete(@PathVariable Long id) {
        adminService.delete(id);
    }

    @GetMapping("/customers")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR')")
    public Map<Long, Long> customersWithPrices() {
        return adminService.customersWithPrices();
    }

    @GetMapping("/customers/{customerId}/prices")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'VENDEDOR')")
    public List<CustomerPriceResponse> customerPrices(@PathVariable Long customerId) {
        return adminService.customerPrices(customerId);
    }

    @PutMapping("/customers/{customerId}/prices")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public CustomerPriceResponse setPrice(@PathVariable Long customerId, @Valid @RequestBody CustomerPriceRequest request,
                                          @AuthenticationPrincipal CustomUserDetails user) {
        return adminService.setPrice(customerId, request, user);
    }

    @DeleteMapping("/customers/{customerId}/prices/{productId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public void removePrice(@PathVariable Long customerId, @PathVariable Long productId) {
        adminService.removePrice(customerId, productId);
    }
}
