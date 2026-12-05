package com.surtiventas.backend.billing;

import com.surtiventas.backend.billing.dto.CreditNoteRequest;
import com.surtiventas.backend.billing.dto.CreditNoteResponse;
import com.surtiventas.backend.billing.dto.ReturnableLine;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderLine;
import com.surtiventas.backend.order.OrderService;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductService;
import com.surtiventas.backend.security.CustomUserDetails;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Returns: the store gives back goods from an invoice. A credit note values
 * them at the net price charged, lowers the invoice balance (and the store's
 * cartera), and puts the goods back in stock unless they are damaged.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CreditNoteService {

    private final CreditNoteRepository creditNoteRepository;
    private final InvoiceService invoiceService;
    private final OrderService orderService;
    private final ProductService productService;

    public List<ReturnableLine> returnable(Long invoiceId) {
        Invoice invoice = invoiceService.findDetail(invoiceId);
        return sold(invoice).values().stream().toList();
    }

    public List<CreditNoteResponse> forInvoice(Long invoiceId) {
        return creditNoteRepository.findByInvoice(invoiceId).stream().map(this::toResponse).toList();
    }

    public Page<CreditNoteResponse> search(Pageable pageable) {
        return creditNoteRepository.findAllWithRefs(pageable).map(n -> toResponse(n, false));
    }

    public CreditNote findDetail(Long id) {
        return creditNoteRepository.findDetail(id)
                .orElseThrow(() -> new ResourceNotFoundException("Credit note not found: " + id));
    }

    @Transactional
    public CreditNoteResponse create(Long invoiceId, CreditNoteRequest request, CustomUserDetails user) {
        Invoice invoice = invoiceService.findDetail(invoiceId);
        Order order = orderService.findById(invoice.getOrder().getId());
        Map<Long, ReturnableLine> sold = sold(invoice);

        CreditNote note = CreditNote.builder()
                .noteNumber("NC-" + Instant.now().toEpochMilli())
                .invoice(invoice)
                .customer(invoice.getCustomer())
                .reason(request.reason().trim())
                .createdBy(user.getUser())
                .build();

        BigDecimal total = BigDecimal.ZERO;
        Map<Long, Boolean> seen = new HashMap<>();
        for (CreditNoteRequest.Line l : request.lines()) {
            if (l.quantity() == null || l.quantity() <= 0) {
                continue;
            }
            if (seen.put(l.productId(), true) != null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Un producto está repetido en la devolución");
            }
            ReturnableLine r = sold.get(l.productId());
            if (r == null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Ese producto no está en la factura");
            }
            if (l.quantity() > r.available()) {
                throw new ApiException(HttpStatus.CONFLICT, "De " + r.productName() + " solo se pueden devolver "
                        + r.available() + " (vendidas " + r.sold() + ", ya devueltas " + r.returned() + ")");
            }
            BigDecimal subtotal = r.unitPrice().multiply(BigDecimal.valueOf(l.quantity()));
            total = total.add(subtotal);
            note.addLine(CreditNoteLine.builder()
                    .product(orderProduct(order, l.productId()))
                    .quantity(l.quantity())
                    .unitPrice(r.unitPrice())
                    .subtotal(subtotal)
                    .restocked(l.restock())
                    .build());
        }
        if (note.getLines().isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Indica qué productos y cuántos devuelve la tienda");
        }

        BigDecimal applied = total.min(invoice.getBalance().max(BigDecimal.ZERO));
        note.setTotalAmount(total);
        note.setAppliedAmount(applied);
        note.setRefundAmount(total.subtract(applied));
        note = creditNoteRepository.save(note);

        for (CreditNoteLine line : note.getLines()) {
            if (line.isRestocked()) {
                productService.adjustStock(line.getProduct().getId(), line.getQuantity(),
                        "Devolución " + note.getNoteNumber() + " — factura " + invoice.getInvoiceNumber(), user);
            }
        }
        invoiceService.applyCredit(invoice, applied,
                "Nota crédito " + note.getNoteNumber() + " — factura " + invoice.getInvoiceNumber(), user);

        return toResponse(note);
    }

    /**
     * What the invoice sold per product, with the net unit price: the line price
     * with the order's combo discount spread proportionally.
     */
    private Map<Long, ReturnableLine> sold(Invoice invoice) {
        Order order = orderService.findById(invoice.getOrder().getId());
        BigDecimal gross = order.getLines().stream().map(OrderLine::getSubtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal factor = gross.signum() == 0 ? BigDecimal.ONE
                : invoice.getTotalAmount().divide(gross, 10, RoundingMode.HALF_UP);

        Map<Long, Long> returned = new HashMap<>();
        for (Object[] row : creditNoteRepository.returnedByProduct(invoice.getId())) {
            returned.put((Long) row[0], ((Number) row[1]).longValue());
        }

        Map<Long, int[]> qty = new LinkedHashMap<>();
        Map<Long, BigDecimal> amount = new HashMap<>();
        Map<Long, Product> products = new HashMap<>();
        for (OrderLine line : order.getLines()) {
            Long id = line.getProduct().getId();
            qty.computeIfAbsent(id, k -> new int[1])[0] += line.getQuantity();
            amount.merge(id, line.getSubtotal(), BigDecimal::add);
            products.put(id, line.getProduct());
        }

        Map<Long, ReturnableLine> result = new LinkedHashMap<>();
        for (var e : qty.entrySet()) {
            Long id = e.getKey();
            int sold = e.getValue()[0];
            int back = returned.getOrDefault(id, 0L).intValue();
            BigDecimal unit = amount.get(id).multiply(factor)
                    .divide(BigDecimal.valueOf(sold), 0, RoundingMode.HALF_UP);
            Product p = products.get(id);
            result.put(id, new ReturnableLine(id, p.getSku(), p.getName(), sold, back, Math.max(0, sold - back), unit));
        }
        return result;
    }

    private static Product orderProduct(Order order, Long productId) {
        return order.getLines().stream()
                .map(OrderLine::getProduct)
                .filter(p -> p.getId().equals(productId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + productId));
    }

    CreditNoteResponse toResponse(CreditNote n) {
        return toResponse(n, true);
    }

    private CreditNoteResponse toResponse(CreditNote n, boolean withLines) {
        List<CreditNoteResponse.Line> lines = withLines ? n.getLines().stream()
                .map(l -> new CreditNoteResponse.Line(l.getProduct().getId(), l.getProduct().getSku(),
                        l.getProduct().getName(), l.getQuantity(), l.getUnitPrice(), l.getSubtotal(), l.isRestocked()))
                .toList() : List.of();
        return new CreditNoteResponse(n.getId(), n.getNoteNumber(), n.getInvoice().getId(),
                n.getInvoice().getInvoiceNumber(), n.getCustomer().getId(), n.getCustomer().getStoreName(),
                n.getReason(), n.getTotalAmount(), n.getAppliedAmount(), n.getRefundAmount(),
                n.getCreatedBy().getFullName(), n.getCreatedAt(), lines);
    }
}
