package com.surtiventas.backend.billing;

import com.surtiventas.backend.billing.dto.CreditNoteRequest;
import com.surtiventas.backend.billing.dto.CreditNoteResponse;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderLine;
import com.surtiventas.backend.order.OrderService;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductService;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class CreditNoteServiceTest {

    @Mock private CreditNoteRepository creditNoteRepository;
    @Mock private InvoiceService invoiceService;
    @Mock private OrderService orderService;
    @Mock private ProductService productService;
    @InjectMocks private CreditNoteService service;

    private final User biller = User.builder().id(5L).fullName("Facturador").role(Role.FACTURADOR).build();
    private final CustomUserDetails user = new CustomUserDetails(biller);
    private final Product rice = Product.builder().id(1L).sku("ARR").name("Arroz").price(new BigDecimal("3000")).build();
    private final Product oil = Product.builder().id(2L).sku("ACE").name("Aceite").price(new BigDecimal("12000")).build();
    private Invoice invoice;

    @BeforeEach
    void setUp() {
        Customer store = Customer.builder().id(9L).storeName("Tienda").build();
        // 10 rice × 3000 + 2 oil × 12000 = 54 000, minus a 4 000 combo → 50 000.
        Order order = Order.builder().id(7L).customer(store).discountAmount(new BigDecimal("4000")).build();
        order.addLine(OrderLine.builder().product(rice).quantity(10).unitPrice(new BigDecimal("3000"))
                .subtotal(new BigDecimal("30000")).build());
        order.addLine(OrderLine.builder().product(oil).quantity(2).unitPrice(new BigDecimal("12000"))
                .subtotal(new BigDecimal("24000")).build());
        invoice = Invoice.builder().id(3L).invoiceNumber("FAC-1").order(order).customer(store)
                .totalAmount(new BigDecimal("50000")).paidAmount(BigDecimal.ZERO).build();

        when(invoiceService.findDetail(3L)).thenReturn(invoice);
        when(orderService.findById(7L)).thenReturn(order);
        when(creditNoteRepository.returnedByProduct(3L)).thenReturn(List.of());
        when(creditNoteRepository.save(any())).thenAnswer(inv -> {
            CreditNote n = inv.getArgument(0);
            n.setId(40L);
            n.setCreatedAt(Instant.now());
            saved = n;
            return n;
        });
        when(creditNoteRepository.findDetail(40L)).thenAnswer(inv -> Optional.of(lastSaved()));
    }

    private CreditNote saved;

    private CreditNote lastSaved() {
        return saved;
    }

    private CreditNoteResponse create(CreditNoteRequest.Line... lines) {
        return service.create(3L, new CreditNoteRequest("Producto vencido", List.of(lines)), user);
    }

    @Test
    void returnableSpreadsTheComboDiscountOverTheNetPrice() {
        var lines = service.returnable(3L);
        // factor 50 000 / 54 000: rice 3000 → 2778, oil 12000 → 11111.
        assertThat(lines).hasSize(2);
        assertThat(lines.get(0).unitPrice()).isEqualByComparingTo("2778");
        assertThat(lines.get(0).available()).isEqualTo(10);
        assertThat(lines.get(1).unitPrice()).isEqualByComparingTo("11111");
    }

    @Test
    void returnLowersTheInvoiceAndRestocksOnlyWhatIsSellable() {
        CreditNoteResponse r = create(new CreditNoteRequest.Line(1L, 4, true), new CreditNoteRequest.Line(2L, 1, false));
        assertThat(r.totalAmount()).isEqualByComparingTo("22223"); // 4×2778 + 11111
        assertThat(r.appliedAmount()).isEqualByComparingTo("22223");
        assertThat(r.refundAmount()).isEqualByComparingTo("0");
        verify(productService).adjustStock(eq(1L), eq(4), anyString(), eq(user));
        verify(productService, never()).adjustStock(eq(2L), any(), anyString(), any());
        verify(invoiceService).applyCredit(eq(invoice), eq(new BigDecimal("22223")), anyString(), eq(user));
    }

    @Test
    void returnOnAPaidInvoiceBecomesARefund() {
        invoice.setPaidAmount(new BigDecimal("50000"));
        CreditNoteResponse r = create(new CreditNoteRequest.Line(1L, 2, true));
        assertThat(r.appliedAmount()).isEqualByComparingTo("0");
        assertThat(r.refundAmount()).isEqualByComparingTo("5556");
    }

    @Test
    void cannotReturnMoreThanWasSoldMinusAlreadyReturned() {
        when(creditNoteRepository.returnedByProduct(3L)).thenReturn(List.<Object[]>of(new Object[]{1L, 8L}));
        assertThatThrownBy(() -> create(new CreditNoteRequest.Line(1L, 3, true)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("solo se pueden devolver 2");
    }

    @Test
    void emptyReturnIsRejected() {
        assertThatThrownBy(() -> create(new CreditNoteRequest.Line(1L, 0, true)))
                .isInstanceOf(ApiException.class);
    }
}
