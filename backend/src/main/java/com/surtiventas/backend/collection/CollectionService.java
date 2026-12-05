package com.surtiventas.backend.collection;

import com.surtiventas.backend.billing.Invoice;
import com.surtiventas.backend.billing.InvoicePdfService;
import com.surtiventas.backend.billing.InvoiceRepository;
import com.surtiventas.backend.collection.dto.AgingBuckets;
import com.surtiventas.backend.collection.dto.AgingCustomer;
import com.surtiventas.backend.collection.dto.AgingReport;
import com.surtiventas.backend.collection.dto.CustomerStatement;
import com.surtiventas.backend.collection.dto.OpenInvoice;
import com.surtiventas.backend.collection.dto.ReminderResponse;
import com.surtiventas.backend.collection.dto.WhatsappReminder;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.customer.Customer;
import com.surtiventas.backend.customer.CustomerRepository;
import com.surtiventas.backend.report.Brand;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Cartera: what each store owes split by age (por vencer, 1–30, 31–60, 61–90,
 * +90 days), each store's open invoices, and reminders by WhatsApp or email
 * (with the invoices attached as PDF). A salesperson only sees their stores.
 */
@Service
@RequiredArgsConstructor
public class CollectionService {

    private final InvoiceRepository invoiceRepository;
    private final CustomerRepository customerRepository;
    private final CollectionReminderRepository reminderRepository;
    private final InvoicePdfService invoicePdfService;
    private final ObjectProvider<JavaMailSender> mailSender;

    @Value("${app.mail.from:SurtiVentas <no-reply@surtiventas.co>}")
    private String mailFrom;

    @Transactional(readOnly = true)
    public AgingReport aging(Long sellerId, CustomUserDetails actingUser) {
        LocalDate today = Brand.today();
        List<Invoice> open = invoiceRepository.findOpen(null, scopeSeller(sellerId, actingUser));
        Map<Long, List<Invoice>> byCustomer = new LinkedHashMap<>();
        for (Invoice i : open) {
            if (i.getBalance().signum() > 0) {
                byCustomer.computeIfAbsent(i.getCustomer().getId(), k -> new ArrayList<>()).add(i);
            }
        }
        Map<Long, Instant> lastReminder = new HashMap<>();
        for (Object[] row : reminderRepository.lastByCustomer()) {
            lastReminder.put((Long) row[0], (Instant) row[1]);
        }

        List<AgingCustomer> customers = new ArrayList<>();
        Bucketer all = new Bucketer();
        for (List<Invoice> invoices : byCustomer.values()) {
            Customer c = invoices.get(0).getCustomer();
            Bucketer b = new Bucketer();
            invoices.forEach(i -> {
                b.add(i, today);
                all.add(i, today);
            });
            customers.add(toCustomer(c, invoices, b, today, lastReminder.get(c.getId())));
        }
        customers.sort(Comparator.comparingInt(AgingCustomer::maxDaysOverdue).reversed()
                .thenComparing(a -> a.buckets().total(), Comparator.reverseOrder()));
        int overdueCustomers = (int) customers.stream().filter(c -> c.maxDaysOverdue() > 0).count();
        return new AgingReport(today, all.buckets(), customers.size(), overdueCustomers, customers);
    }

    @Transactional(readOnly = true)
    public CustomerStatement statement(Long customerId, CustomUserDetails actingUser) {
        LocalDate today = Brand.today();
        Customer c = requireCustomer(customerId, actingUser);
        List<Invoice> invoices = invoiceRepository.findOpen(customerId, null).stream()
                .filter(i -> i.getBalance().signum() > 0).toList();
        Bucketer b = new Bucketer();
        invoices.forEach(i -> b.add(i, today));
        List<ReminderResponse> reminders = reminderRepository.findByCustomer(customerId).stream()
                .map(CollectionService::toReminder).toList();
        Instant last = reminders.isEmpty() ? null : reminders.get(0).createdAt();
        List<OpenInvoice> lines = invoices.stream().map(i -> new OpenInvoice(i.getId(), i.getInvoiceNumber(),
                i.getOrder().getOrderNumber(), i.getDueDate(), daysOverdue(i, today), i.getTotalAmount(),
                i.getPaidAmount(), i.getBalance(), i.getStatus())).toList();
        return new CustomerStatement(toCustomer(c, invoices, b, today, last), lines, reminders);
    }

    /** Logs a WhatsApp reminder and returns the message to open in WhatsApp. */
    @Transactional
    public WhatsappReminder whatsapp(Long customerId, CustomUserDetails actingUser) {
        Customer c = requireCustomer(customerId, actingUser);
        List<Invoice> invoices = openInvoices(customerId);
        String phone = normalizePhone(c.getPhone());
        if (phone == null) {
            throw new ApiException(HttpStatus.CONFLICT, "La tienda no tiene un celular válido registrado");
        }
        String text = message(c, invoices, Brand.today(), false);
        CollectionReminder r = log(c, ReminderChannel.WHATSAPP, invoices, phone, actingUser.getUser());
        return new WhatsappReminder(phone, text, toReminder(r));
    }

    /** Emails the store its statement with every open invoice attached as PDF. */
    @Transactional
    public ReminderResponse email(Long customerId, CustomUserDetails actingUser) {
        Customer c = requireCustomer(customerId, actingUser);
        if (c.getEmail() == null || c.getEmail().isBlank()) {
            throw new ApiException(HttpStatus.CONFLICT, "La tienda no tiene correo registrado");
        }
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                    "El envío de correos aún no está configurado en el servidor. Usa WhatsApp mientras tanto.");
        }
        List<Invoice> invoices = openInvoices(customerId);
        try {
            MimeMessage mime = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
            helper.setFrom(mailFrom);
            helper.setTo(c.getEmail().trim());
            BigDecimal due = invoices.stream().map(Invoice::getBalance).reduce(BigDecimal.ZERO, BigDecimal::add);
            helper.setSubject("Estado de cuenta " + c.getStoreName() + " — saldo " + Brand.money(due));
            helper.setText(message(c, invoices, Brand.today(), true), true);
            for (Invoice i : invoices) {
                InvoicePdfService.InvoicePdf pdf = invoicePdfService.render(i.getId());
                helper.addAttachment(pdf.fileName(), new ByteArrayResource(pdf.data()), "application/pdf");
            }
            sender.send(mime);
        } catch (MessagingException | MailException e) {
            throw new ApiException(HttpStatus.BAD_GATEWAY, "No se pudo enviar el correo: " + e.getMessage());
        }
        return toReminder(log(c, ReminderChannel.EMAIL, invoices, c.getEmail().trim(), actingUser.getUser()));
    }

    public boolean emailEnabled() {
        return mailSender.getIfAvailable() != null;
    }

    // ------------------------------------------------------------------ helpers

    private List<Invoice> openInvoices(Long customerId) {
        List<Invoice> invoices = invoiceRepository.findOpen(customerId, null).stream()
                .filter(i -> i.getBalance().signum() > 0).toList();
        if (invoices.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "La tienda no tiene saldo pendiente");
        }
        return invoices;
    }

    private Long scopeSeller(Long sellerId, CustomUserDetails actingUser) {
        User u = actingUser.getUser();
        return u.getRole() == Role.VENDEDOR ? u.getId() : sellerId;
    }

    private Customer requireCustomer(Long customerId, CustomUserDetails actingUser) {
        Customer c = customerRepository.findById(customerId)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente no encontrado: " + customerId));
        User u = actingUser.getUser();
        if (u.getRole() == Role.VENDEDOR && (c.getSeller() == null || !c.getSeller().getId().equals(u.getId()))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Esta tienda es de otro vendedor");
        }
        return c;
    }

    private CollectionReminder log(Customer c, ReminderChannel channel, List<Invoice> invoices, String recipient, User user) {
        BigDecimal due = invoices.stream().map(Invoice::getBalance).reduce(BigDecimal.ZERO, BigDecimal::add);
        return reminderRepository.save(CollectionReminder.builder()
                .customerId(c.getId())
                .channel(channel)
                .amountDue(due)
                .invoices(invoices.size())
                .recipient(recipient)
                .sentBy(user)
                .build());
    }

    static int daysOverdue(Invoice i, LocalDate today) {
        if (i.getDueDate() == null) {
            return 0;
        }
        return (int) Math.max(0, ChronoUnit.DAYS.between(i.getDueDate(), today));
    }

    /** Colombian mobile numbers to international format for wa.me (57 + 10 digits). */
    static String normalizePhone(String raw) {
        if (raw == null) {
            return null;
        }
        String digits = raw.replaceAll("\\D", "");
        if (digits.length() == 10 && digits.startsWith("3")) {
            return "57" + digits;
        }
        if (digits.length() == 12 && digits.startsWith("573")) {
            return digits;
        }
        return digits.length() >= 11 ? digits : null;
    }

    static String message(Customer c, List<Invoice> invoices, LocalDate today, boolean html) {
        String name = c.getOwnerName() != null && !c.getOwnerName().isBlank()
                ? c.getOwnerName().trim().split("\\s+")[0] : c.getStoreName();
        BigDecimal due = invoices.stream().map(Invoice::getBalance).reduce(BigDecimal.ZERO, BigDecimal::add);
        boolean anyOverdue = invoices.stream().anyMatch(i -> daysOverdue(i, today) > 0);
        StringBuilder sb = new StringBuilder();
        String nl = html ? "<br>" : "\n";
        String b0 = html ? "<b>" : "*";
        String b1 = html ? "</b>" : "*";
        sb.append("Hola ").append(esc(name, html)).append(", le saludamos de SurtiVentas.").append(nl).append(nl);
        sb.append(anyOverdue
                ? "Le recordamos que " + esc(c.getStoreName(), html) + " tiene facturas pendientes por pagar:"
                : "Le compartimos el estado de cuenta de " + esc(c.getStoreName(), html) + ":").append(nl);
        for (Invoice i : invoices) {
            int d = daysOverdue(i, today);
            sb.append("• ").append(i.getInvoiceNumber()).append(": ").append(Brand.money(i.getBalance()))
                    .append(d > 0 ? " (vencida hace " + d + (d == 1 ? " día)" : " días)")
                            : " (vence " + Brand.date(i.getDueDate()) + ")")
                    .append(nl);
        }
        sb.append(nl).append("Saldo total: ").append(b0).append(Brand.money(due)).append(b1).append(nl).append(nl);
        sb.append("Puede pagar en efectivo a nuestro conductor, por Nequi, Daviplata o transferencia. ")
                .append("Si ya realizó el pago, por favor ignore este mensaje.").append(nl).append(nl)
                .append("¡Gracias por su compra!");
        return html ? "<div style=\"font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#1c2733\">" + sb + "</div>"
                : sb.toString();
    }

    private static String esc(String s, boolean html) {
        return html ? HtmlUtils.htmlEscape(s) : s;
    }

    private static AgingCustomer toCustomer(Customer c, List<Invoice> invoices, Bucketer b, LocalDate today, Instant last) {
        int maxDays = invoices.stream().mapToInt(i -> daysOverdue(i, today)).max().orElse(0);
        LocalDate oldest = invoices.stream().map(Invoice::getDueDate).filter(java.util.Objects::nonNull)
                .min(LocalDate::compareTo).orElse(null);
        return new AgingCustomer(c.getId(), c.getStoreName(), c.getOwnerName(), c.getPhone(), c.getEmail(),
                c.getSeller() == null ? null : c.getSeller().getFullName(), invoices.size(), maxDays, oldest,
                b.buckets(), last);
    }

    private static ReminderResponse toReminder(CollectionReminder r) {
        return new ReminderResponse(r.getId(), r.getChannel(), r.getAmountDue(), r.getInvoices(), r.getRecipient(),
                r.getSentBy() == null ? null : r.getSentBy().getFullName(), r.getCreatedAt());
    }

    /** Accumulates balances into the age buckets. */
    static final class Bucketer {
        private BigDecimal current = BigDecimal.ZERO;
        private BigDecimal d30 = BigDecimal.ZERO;
        private BigDecimal d60 = BigDecimal.ZERO;
        private BigDecimal d90 = BigDecimal.ZERO;
        private BigDecimal over = BigDecimal.ZERO;

        void add(Invoice i, LocalDate today) {
            BigDecimal bal = i.getBalance();
            int d = daysOverdue(i, today);
            if (d == 0) {
                current = current.add(bal);
            } else if (d <= 30) {
                d30 = d30.add(bal);
            } else if (d <= 60) {
                d60 = d60.add(bal);
            } else if (d <= 90) {
                d90 = d90.add(bal);
            } else {
                over = over.add(bal);
            }
        }

        AgingBuckets buckets() {
            return new AgingBuckets(current, d30, d60, d90, over, current.add(d30).add(d60).add(d90).add(over));
        }
    }
}
