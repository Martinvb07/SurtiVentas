package com.surtiventas.backend.product;

import com.surtiventas.backend.product.dto.ExpiringBatchResponse;
import com.surtiventas.backend.product.dto.ProductBatchRequest;
import com.surtiventas.backend.product.dto.ProductBatchResponse;
import com.surtiventas.backend.product.dto.ProductCreateRequest;
import com.surtiventas.backend.product.dto.ProductResponse;
import com.surtiventas.backend.product.dto.ProductUpdateRequest;
import com.surtiventas.backend.product.dto.StockMovementRequest;
import com.surtiventas.backend.product.dto.StockMovementResponse;
import com.surtiventas.backend.security.CustomUserDetails;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/products")
@RequiredArgsConstructor
@SecurityRequirement(name = "bearerAuth")
public class ProductController {

    private final ProductService productService;
    private final ProductMapper productMapper;

    @GetMapping
    public ResponseEntity<Page<ProductResponse>> search(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) Boolean lowStock,
            @RequestParam(required = false) String search,
            Pageable pageable,
            @AuthenticationPrincipal CustomUserDetails actingUser) {
        Page<ProductResponse> page = productService.search(categoryId, active, lowStock, search, pageable)
                .map(p -> view(p, actingUser));
        return ResponseEntity.ok(page);
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProductResponse> getById(@PathVariable Long id,
                                                   @AuthenticationPrincipal CustomUserDetails actingUser) {
        return ResponseEntity.ok(view(productService.findById(id), actingUser));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<ProductResponse> create(@Valid @RequestBody ProductCreateRequest request) {
        Product product = productService.create(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(productMapper.toResponse(product));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<ProductResponse> update(@PathVariable Long id, @Valid @RequestBody ProductUpdateRequest request) {
        Product product = productService.update(id, request);
        return ResponseEntity.ok(productMapper.toResponse(product));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMINISTRADOR')")
    public ResponseEntity<Void> deactivate(@PathVariable Long id) {
        productService.deactivate(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/stock-movements")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'BODEGUERO')")
    public ResponseEntity<ProductResponse> adjustStock(@PathVariable Long id,
                                                         @Valid @RequestBody StockMovementRequest request,
                                                         @AuthenticationPrincipal CustomUserDetails actingUser) {
        Product product = productService.adjustStock(id, request.quantityDelta(), request.reason(), actingUser);
        return ResponseEntity.ok(view(product, actingUser));
    }

    @GetMapping("/{id}/stock-movements")
    public ResponseEntity<List<StockMovementResponse>> getStockMovements(@PathVariable Long id) {
        List<StockMovementResponse> movements = productService.getStockMovements(id).stream()
                .map(productMapper::toResponse)
                .toList();
        return ResponseEntity.ok(movements);
    }

    @GetMapping("/{id}/batches")
    public ResponseEntity<List<ProductBatchResponse>> getBatches(@PathVariable Long id) {
        List<ProductBatchResponse> batches = productService.getBatches(id).stream()
                .map(productMapper::toResponse)
                .toList();
        return ResponseEntity.ok(batches);
    }

    @PostMapping("/{id}/batches")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'BODEGUERO')")
    public ResponseEntity<ProductBatchResponse> addBatch(@PathVariable Long id,
                                                           @Valid @RequestBody ProductBatchRequest request,
                                                           @AuthenticationPrincipal CustomUserDetails actingUser) {
        ProductBatch batch = productService.addBatch(id, request, actingUser);
        return ResponseEntity.status(HttpStatus.CREATED).body(productMapper.toResponse(batch));
    }

    @PostMapping("/{id}/batches/{batchId}/write-off")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'BODEGUERO')")
    public ResponseEntity<ProductBatchResponse> writeOffBatch(@PathVariable Long id, @PathVariable Long batchId,
                                                                @AuthenticationPrincipal CustomUserDetails actingUser) {
        return ResponseEntity.ok(productMapper.toResponse(productService.writeOffBatch(id, batchId, actingUser)));
    }

    /** Scanner lookup by barcode or SKU. */
    @GetMapping("/lookup")
    public ResponseEntity<List<ProductResponse>> lookup(@RequestParam String code,
                                                        @AuthenticationPrincipal CustomUserDetails actingUser) {
        return ResponseEntity.ok(productService.findByCode(code).stream().map(p -> view(p, actingUser)).toList());
    }

    /** Expired lots and lots expiring within {@code days}, with stock left. */
    @GetMapping("/batches/expiring")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'BODEGUERO')")
    public ResponseEntity<List<ExpiringBatchResponse>> expiring(@RequestParam(defaultValue = "60") int days) {
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("America/Bogota"));
        return ResponseEntity.ok(productService.expiring(days).stream()
                .map(b -> new ExpiringBatchResponse(
                        b.getId(), b.getProduct().getId(), b.getProduct().getSku(), b.getProduct().getName(),
                        b.getBatchNumber(), b.getQuantity(), b.getExpirationDate(),
                        java.time.temporal.ChronoUnit.DAYS.between(today, b.getExpirationDate()),
                        b.getProduct().getPrice().multiply(java.math.BigDecimal.valueOf(b.getQuantity()))))
                .toList());
    }

    /** Which lots to pick a quantity from (FEFO), without moving stock. */
    @GetMapping("/{id}/fefo")
    public ResponseEntity<List<ProductService.FefoPick>> fefo(@PathVariable Long id, @RequestParam int quantity) {
        return ResponseEntity.ok(productService.fefoPlan(id, quantity));
    }

    /** FEFO picking hints for several lines at once: productId -> lots to take from. */
    @PostMapping("/fefo-plan")
    public ResponseEntity<java.util.Map<Long, List<ProductService.FefoPick>>> fefoPlan(
            @RequestBody List<FefoLine> lines) {
        java.util.Map<Long, List<ProductService.FefoPick>> plan = new java.util.LinkedHashMap<>();
        for (FefoLine line : lines) {
            if (line.productId() == null || line.quantity() <= 0) continue;
            List<ProductService.FefoPick> picks = productService.fefoPlan(line.productId(), line.quantity());
            if (!picks.isEmpty()) plan.put(line.productId(), picks);
        }
        return ResponseEntity.ok(plan);
    }

    public record FefoLine(Long productId, int quantity) {
    }

    @DeleteMapping("/{id}/batches/{batchId}")
    @PreAuthorize("hasAnyRole('ADMINISTRADOR', 'BODEGUERO')")
    public ResponseEntity<Void> deleteBatch(@PathVariable Long id, @PathVariable Long batchId) {
        productService.deleteBatch(id, batchId);
        return ResponseEntity.noContent().build();
    }

    /** The purchase cost is the administrator's business: hidden from every other role. */
    private ProductResponse view(Product product, CustomUserDetails actingUser) {
        ProductResponse r = productMapper.toResponse(product);
        boolean admin = actingUser != null && actingUser.getUser().getRole() == com.surtiventas.backend.user.Role.ADMINISTRADOR;
        if (admin || r.cost() == null) return r;
        return new ProductResponse(r.id(), r.sku(), r.barcode(), r.name(), r.description(), r.category(),
                r.unitOfMeasure(), r.price(), null, r.stock(), r.minStock(), r.lowStock(), r.batchTracked(),
                r.active(), r.createdAt(), r.updatedAt());
    }
}
