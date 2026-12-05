package com.surtiventas.backend.collection;

import com.surtiventas.backend.billing.Invoice;
import com.surtiventas.backend.billing.InvoicePdfService;
import com.surtiventas.backend.billing.InvoiceRepository;
import com.surtiventas.backend.billing.InvoiceStatus;
import com.surtiventas.backend.collection.dto.AgingReport;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.customer.CustomerRepository;
import com.surtiventas.backend.order.Order;
import com.surtiventas.backend.report.Brand;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CollectionServiceTest {

    @Mock
    private InvoiceRepository invoiceRepository;
    @Mock
    private CustomerRepository customerRepository;
    @Mock
    private CollectionReminderRepository reminderRepository;
    @Mock
    private InvoicePdfService invoicePdfService;
    @Mock
    private ObjectProvider<JavaMailSender> mailSender;

    private CollectionService service;
    private CustomUserDetails admin;
    private Customer store;

    @BeforeEach
    void setUp() {
        service = new CollectionService(invoiceRepository, customerRepository, reminderRepository, invoicePdfService, mailSender);
        admin = new CustomUserDetails(User.builder().id(1L).fullName("Admin").role(Role.ADMINISTRADOR).build());
        store = Customer.builder().id(7L).storeName("Tienda Uno").ownerName("Marta Ruiz").phone("310 555 1234").build();
    }

    private Invoice invoice(long id, int daysOverdue, String balance) {
        LocalDate today = Brand.today();
        return Invoice.builder().id(id).invoiceNumber("FAC-" + id).customer(store)
                .order(Order.builder().id(id).orderNumber("PED-" + id).build())
                .dueDate(today.minusDays(daysOverdue)).totalAmount(new BigDecimal(balance))
                .paidAmount(BigDecimal.ZERO).status(InvoiceStatus.PENDIENTE).build();
    }

    @Test
    void splitsBalancesIntoAgeBuckets() {
        when(invoiceRepository.findOpen(isNull(), isNull())).thenReturn(List.of(
                invoice(1, -5, "100"), invoice(2, 10, "200"), invoice(3, 45, "300"), invoice(4, 75, "400"), invoice(5, 120, "500")));
        when(reminderRepository.lastByCustomer()).thenReturn(List.of());

        AgingReport r = service.aging(null, admin);

        assertThat(r.totals().current()).isEqualByComparingTo("100");
        assertThat(r.totals().d1to30()).isEqualByComparingTo("200");
        assertThat(r.totals().d31to60()).isEqualByComparingTo("300");
        assertThat(r.totals().d61to90()).isEqualByComparingTo("400");
        assertThat(r.totals().over90()).isEqualByComparingTo("500");
        assertThat(r.totals().total()).isEqualByComparingTo("1500");
        assertThat(r.customers()).hasSize(1);
        assertThat(r.customers().get(0).maxDaysOverdue()).isEqualTo(120);
        assertThat(r.overdueCustomers()).isEqualTo(1);
    }

    @Test
    void whatsappMessageListsInvoicesAndUsesColombianNumber() {
        when(customerRepository.findById(7L)).thenReturn(Optional.of(store));
        when(invoiceRepository.findOpen(7L, null)).thenReturn(List.of(invoice(2, 10, "200000")));
        when(reminderRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var r = service.whatsapp(7L, admin);

        assertThat(r.phone()).isEqualTo("573105551234");
        assertThat(r.text()).contains("Hola Marta").contains("FAC-2").contains("vencida hace 10 días").contains("$ 200.000");
        assertThat(r.reminder().channel()).isEqualTo(ReminderChannel.WHATSAPP);
    }

    @Test
    void sellerCannotRemindAnotherSellersStore() {
        User other = User.builder().id(99L).role(Role.VENDEDOR).build();
        store.setSeller(User.builder().id(2L).role(Role.VENDEDOR).build());
        when(customerRepository.findById(7L)).thenReturn(Optional.of(store));

        assertThatThrownBy(() -> service.whatsapp(7L, new CustomUserDetails(other)))
                .isInstanceOf(ApiException.class).hasMessageContaining("otro vendedor");
    }

    @Test
    void emailWithoutMailServerExplainsItIsNotConfigured() {
        store.setEmail("tienda@correo.com");
        when(customerRepository.findById(7L)).thenReturn(Optional.of(store));
        when(mailSender.getIfAvailable()).thenReturn(null);

        assertThatThrownBy(() -> service.email(7L, admin))
                .isInstanceOf(ApiException.class).hasMessageContaining("no está configurado");
    }

    @Test
    void normalizesPhones() {
        assertThat(CollectionService.normalizePhone("3001234567")).isEqualTo("573001234567");
        assertThat(CollectionService.normalizePhone("+57 300 123 4567")).isEqualTo("573001234567");
        assertThat(CollectionService.normalizePhone("601 2345")).isNull();
        assertThat(CollectionService.normalizePhone(null)).isNull();
    }
}
