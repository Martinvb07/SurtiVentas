package com.surtiventas.backend.delivery;

import com.surtiventas.backend.billing.Invoice;
import com.surtiventas.backend.billing.InvoiceRepository;
import com.surtiventas.backend.billing.InvoiceService;
import com.surtiventas.backend.billing.PaymentMethod;
import com.surtiventas.backend.billing.dto.RegisterPaymentRequest;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.delivery.dto.DeliveryForm;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.order.OrderService;
import com.surtiventas.backend.order.OrderStatus;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DeliveryServiceTest {

    @Mock
    private OrderService orderService;
    @Mock
    private InvoiceService invoiceService;
    @Mock
    private InvoiceRepository invoiceRepository;
    @Mock
    private DeliveryProofRepository proofRepository;
    @Mock
    private com.surtiventas.backend.order.OrderRepository orderRepository;

    private DeliveryService service;
    private User driver;
    private CustomUserDetails driverUser;
    private Order order;
    private Invoice invoice;

    @BeforeEach
    void setUp() {
        service = new DeliveryService(orderService, invoiceService, invoiceRepository, proofRepository, orderRepository);
        driver = User.builder().id(5L).fullName("Conductor Uno").role(Role.CONDUCTOR).active(true).build();
        driverUser = new CustomUserDetails(driver);
        Customer store = Customer.builder().id(1L).storeName("Tienda").build();
        order = Order.builder().id(10L).orderNumber("PED-10").customer(store).assignedDriver(driver)
                .status(OrderStatus.ASIGNADO_RUTA).build();
        invoice = Invoice.builder().id(20L).order(order).customer(store)
                .totalAmount(new BigDecimal("80000")).paidAmount(BigDecimal.ZERO).build();
    }

    private DeliveryForm form(String amount, PaymentMethod method) {
        return new DeliveryForm("Doña Marta", new BigDecimal("4.6"), new BigDecimal("-74.08"), 12, null,
                amount == null ? null : new BigDecimal(amount), method, null);
    }

    @Test
    void collectsAtTheDoorAndStoresTheProof() {
        when(orderService.findById(10L)).thenReturn(order);
        when(invoiceRepository.findByOrderId(10L)).thenReturn(Optional.of(invoice));
        when(invoiceService.registerPayment(eq(20L), any(), eq(driverUser))).thenReturn(invoice);

        service.complete(10L, form("80000", PaymentMethod.NEQUI), null, null, driverUser);

        verify(orderService).transition(10L, OrderStatus.ENTREGADO, "Entregado a Doña Marta", null, driverUser);
        ArgumentCaptor<RegisterPaymentRequest> payment = ArgumentCaptor.forClass(RegisterPaymentRequest.class);
        verify(invoiceService).registerPayment(eq(20L), payment.capture(), eq(driverUser));
        assertThat(payment.getValue().method()).isEqualTo(PaymentMethod.NEQUI);
        assertThat(payment.getValue().amount()).isEqualByComparingTo("80000");
        ArgumentCaptor<DeliveryProof> proof = ArgumentCaptor.forClass(DeliveryProof.class);
        verify(proofRepository).save(proof.capture());
        assertThat(proof.getValue().getReceivedByName()).isEqualTo("Doña Marta");
        assertThat(proof.getValue().getAccuracyMeters()).isEqualTo(12);
    }

    @Test
    void withoutPaymentTheOrderGoesToCartera() {
        when(orderService.findById(10L)).thenReturn(order);
        when(invoiceRepository.findByOrderId(10L)).thenReturn(Optional.of(invoice));

        service.complete(10L, form(null, null), null, null, driverUser);

        verify(orderService).transition(10L, OrderStatus.CARTERA_PENDIENTE, "Entregado a crédito", null, driverUser);
        verify(invoiceService, never()).registerPayment(any(), any(), any());
    }

    @Test
    void cannotCollectMoreThanTheBalance() {
        when(orderService.findById(10L)).thenReturn(order);
        when(invoiceRepository.findByOrderId(10L)).thenReturn(Optional.of(invoice));

        assertThatThrownBy(() -> service.complete(10L, form("90000", PaymentMethod.EFECTIVO), null, null, driverUser))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("supera el saldo");
        verify(orderService, never()).transition(any(), any(), anyString(), isNull(), any());
    }

    @Test
    void anotherDriverCannotDeliverIt() {
        User other = User.builder().id(6L).role(Role.CONDUCTOR).build();
        when(orderService.findById(10L)).thenReturn(order);

        assertThatThrownBy(() -> service.complete(10L, form(null, null), null, null, new CustomUserDetails(other)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("otro conductor");
    }
}
