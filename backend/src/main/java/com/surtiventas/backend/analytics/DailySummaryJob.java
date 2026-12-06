package com.surtiventas.backend.analytics;

import com.surtiventas.backend.analytics.dto.DailySummary;
import com.surtiventas.backend.analytics.dto.ProfitRow;
import com.surtiventas.backend.notification.NotificationService;
import com.surtiventas.backend.report.Brand;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import com.surtiventas.backend.user.UserRepository;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.math.BigDecimal;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Every evening the managers get the day in one glance: in-app notification
 * and, when mail is configured, an email to every active administrator.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class DailySummaryJob {

    private static final DateTimeFormatter DAY =
            DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", Locale.forLanguageTag("es-CO"));

    private final AnalyticsService analyticsService;
    private final NotificationService notificationService;
    private final UserRepository userRepository;
    private final ObjectProvider<JavaMailSender> mailSender;

    @Value("${app.daily-summary.enabled:true}")
    private boolean enabled;

    @Value("${app.daily-summary.email:true}")
    private boolean email;

    @Value("${app.mail.from:SurtiVentas <no-reply@surtiventas.co>}")
    private String mailFrom;

    @Scheduled(cron = "${app.daily-summary.cron:0 40 19 * * *}", zone = "America/Bogota")
    public void run() {
        if (!enabled) return;
        DailySummary s = analyticsService.dailySummary(null);
        notificationService.onDailySummary("Resumen del día",
                "Ventas " + Brand.money(s.sales()) + " · " + s.orders() + (s.orders() == 1 ? " pedido" : " pedidos")
                        + " · recaudo " + Brand.money(s.collected()));
        if (email) emailAdmins(s);
    }

    public boolean emailEnabled() {
        return mailSender.getIfAvailable() != null;
    }

    /** Emails the summary to every active administrator with an address. Returns how many got it. */
    public int emailAdmins(DailySummary s) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null) return 0;
        int sent = 0;
        for (User admin : userRepository.findByRoleAndActiveTrue(Role.ADMINISTRADOR)) {
            if (admin.getEmail() == null || admin.getEmail().isBlank()) continue;
            try {
                MimeMessage mime = sender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(mime, false, "UTF-8");
                helper.setFrom(mailFrom);
                helper.setTo(admin.getEmail().trim());
                helper.setSubject("Resumen del " + s.date().format(DAY) + " — ventas " + Brand.money(s.sales()));
                helper.setText(html(s), true);
                sender.send(mime);
                sent++;
            } catch (MessagingException | MailException e) {
                log.warn("No se pudo enviar el resumen diario a {}: {}", admin.getEmail(), e.getMessage());
            }
        }
        return sent;
    }

    static String html(DailySummary s) {
        StringBuilder b = new StringBuilder();
        b.append("<div style=\"font-family:Arial,sans-serif;color:#1d2939;max-width:560px\">")
                .append("<h2 style=\"color:#1b4a7a;margin:0 0 4px\">Resumen del día</h2>")
                .append("<p style=\"color:#667085;margin:0 0 16px\">").append(esc(s.date().format(DAY))).append("</p>")
                .append("<table style=\"width:100%;border-collapse:collapse\">");
        kpi(b, "Ventas", Brand.money(s.sales()) + change(s.sales(), s.salesPrev()));
        kpi(b, "Pedidos", s.orders() + " (semana pasada " + s.ordersPrev() + ")");
        kpi(b, "Ticket promedio", Brand.money(s.avgTicket()));
        if (s.marginPct() != null) kpi(b, "Margen", Brand.money(s.margin()) + " · " + s.marginPct() + "%");
        kpi(b, "Facturado", Brand.money(s.invoiced()));
        kpi(b, "Recaudado", Brand.money(s.collected()));
        kpi(b, "Entregas", s.delivered() + (s.incidents() > 0 ? " · " + s.incidents() + " con novedad" : ""));
        kpi(b, "Tiendas atendidas", s.customersServed() + (s.newCustomers() > 0 ? " · " + s.newCustomers() + " nuevas" : ""));
        kpi(b, "Ventas del mes", Brand.money(s.monthSales()));
        kpi(b, "Cartera vencida", Brand.money(s.overdueDebt()));
        kpi(b, "Alertas de bodega", s.lowStockProducts() + " con stock bajo · " + s.expiringLots() + " lotes por vencer");
        b.append("</table>");
        if (!s.sellers().isEmpty()) {
            b.append("<h3 style=\"margin:20px 0 6px\">Vendedores</h3><table style=\"width:100%;border-collapse:collapse\">");
            for (ProfitRow r : s.sellers()) kpi(b, r.label(), Brand.money(r.revenue()) + " · " + r.orders() + " pedidos");
            b.append("</table>");
        }
        if (!s.topProducts().isEmpty()) {
            b.append("<h3 style=\"margin:20px 0 6px\">Lo más vendido</h3><table style=\"width:100%;border-collapse:collapse\">");
            for (ProfitRow r : s.topProducts()) kpi(b, r.label(), r.units() + " und · " + Brand.money(r.revenue()));
            b.append("</table>");
        }
        b.append("<p style=\"color:#98a2b3;font-size:12px;margin-top:24px\">SurtiVentas · resumen automático</p></div>");
        return b.toString();
    }

    private static void kpi(StringBuilder b, String k, String v) {
        b.append("<tr><td style=\"padding:6px 0;border-bottom:1px solid #eaecf0;color:#667085\">").append(esc(k))
                .append("</td><td style=\"padding:6px 0;border-bottom:1px solid #eaecf0;text-align:right;font-weight:600\">")
                .append(esc(v)).append("</td></tr>");
    }

    private static String change(BigDecimal now, BigDecimal before) {
        if (before == null || before.signum() == 0) return "";
        BigDecimal pct = now.subtract(before).multiply(BigDecimal.valueOf(100))
                .divide(before, 0, java.math.RoundingMode.HALF_UP);
        return " (" + (pct.signum() >= 0 ? "+" : "") + pct + "% vs semana pasada)";
    }

    private static String esc(String s) {
        return HtmlUtils.htmlEscape(s == null ? "" : s);
    }
}
