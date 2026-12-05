package com.surtiventas.backend.delivery;

import com.surtiventas.backend.billing.Invoice;
import com.surtiventas.backend.billing.Payment;
import com.surtiventas.backend.billing.PaymentMethod;
import com.surtiventas.backend.billing.PaymentRepository;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.delivery.dto.CashCloseRequest;
import com.surtiventas.backend.delivery.dto.CashCloseResponse;
import com.surtiventas.backend.notification.NotificationService;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CashCloseServiceTest {

    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private CashCloseRepository cashCloseRepository;
    @Mock
    private NotificationService notificationService;

    private CashCloseService service;
    private User driver;
    private CustomUserDetails driverUser;

    @BeforeEach
    void setUp() {
        service = new CashCloseService(paymentRepository, cashCloseRepository, notificationService);
        driver = User.builder().id(5L).fullName("Conductor Uno").role(Role.CONDUCTOR).active(true).build();
        driverUser = new CustomUserDetails(driver);
    }

    private Payment payment(long id, String amount, PaymentMethod method) {
        Customer store = Customer.builder().id(1L).storeName("Tienda").build();
        Order order = Order.builder().id(id).orderNumber("PED-" + id).customer(store).build();
        Invoice invoice = Invoice.builder().id(id).invoiceNumber("FAC-" + id).order(order).customer(store).build();
        return Payment.builder().id(id).invoice(invoice).amount(new BigDecimal(amount)).method(method).registeredBy(driver).build();
    }

    @Test
    void closeSplitsCashFromWalletsAndComputesShortfall() {
        List<Payment> open = List.of(
                payment(1, "50000", PaymentMethod.EFECTIVO),
                payment(2, "30000", PaymentMethod.NEQUI),
                payment(3, "20000", PaymentMethod.EFECTIVO));
        when(paymentRepository.findOpenByCollector(5L)).thenReturn(open);
        when(cashCloseRepository.save(any())).thenAnswer(inv -> {
            CashClose c = inv.getArgument(0);
            c.setId(9L);
            return c;
        });

        CashCloseResponse r = service.close(new CashCloseRequest(new BigDecimal("68000"), null), driverUser);

        assertThat(r.cashTotal()).isEqualByComparingTo("70000");
        assertThat(r.digitalTotal()).isEqualByComparingTo("30000");
        assertThat(r.total()).isEqualByComparingTo("100000");
        assertThat(r.difference()).isEqualByComparingTo("-2000");
        assertThat(r.status()).isEqualTo(CashCloseStatus.PENDIENTE);
        assertThat(open).allMatch(p -> p.getCashCloseId() == 9L);
        verify(notificationService).onCashClosed(eq(9L), eq("Conductor Uno"), any());
    }

    @Test
    void cannotCloseWithoutCollections() {
        when(paymentRepository.findOpenByCollector(5L)).thenReturn(List.of());
        assertThatThrownBy(() -> service.close(new CashCloseRequest(BigDecimal.ZERO, null), driverUser))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("No tienes cobros");
    }

    @Test
    void receiveTwiceIsRejected() {
        CashClose close = CashClose.builder().id(3L).driver(driver).status(CashCloseStatus.RECIBIDO).build();
        when(cashCloseRepository.findDetailById(3L)).thenReturn(Optional.of(close));
        User biller = User.builder().id(7L).fullName("Facturador").role(Role.FACTURADOR).build();
        assertThatThrownBy(() -> service.receive(3L, null, new CustomUserDetails(biller)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("ya fue recibido");
    }
}
