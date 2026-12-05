package com.surtiventas.backend.delivery;

import com.surtiventas.backend.billing.Payment;
import com.surtiventas.backend.billing.PaymentMethod;
import com.surtiventas.backend.billing.PaymentRepository;
import com.surtiventas.backend.common.exception.ApiException;
import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.delivery.dto.CashCloseRequest;
import com.surtiventas.backend.delivery.dto.CashCloseResponse;
import com.surtiventas.backend.delivery.dto.CollectionLine;
import com.surtiventas.backend.delivery.dto.MethodTotal;
import com.surtiventas.backend.delivery.dto.OpenCashResponse;
import com.surtiventas.backend.notification.NotificationService;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;

/**
 * Daily cash close (cierre de caja): the driver closes what they collected on
 * the road; cash must be handed over physically, wallet/transfer payments only
 * need to be checked. The office then marks the close as received.
 */
@Service
@RequiredArgsConstructor
public class CashCloseService {

    private static final ZoneId ZONE = ZoneId.of("America/Bogota");

    private final PaymentRepository paymentRepository;
    private final CashCloseRepository cashCloseRepository;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public OpenCashResponse open(CustomUserDetails actingUser) {
        List<Payment> payments = paymentRepository.findOpenByCollector(actingUser.getUser().getId());
        Totals t = totals(payments);
        return new OpenCashResponse(lines(payments), t.byMethod(), t.cash(), t.digital(), t.total());
    }

    @Transactional
    public CashCloseResponse close(CashCloseRequest request, CustomUserDetails actingUser) {
        User driver = actingUser.getUser();
        List<Payment> payments = paymentRepository.findOpenByCollector(driver.getId());
        if (payments.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "No tienes cobros pendientes por cerrar");
        }
        Totals t = totals(payments);
        CashClose close = cashCloseRepository.save(CashClose.builder()
                .driver(driver)
                .closeDate(LocalDate.now(ZONE))
                .paymentsCount(payments.size())
                .cashTotal(t.cash())
                .digitalTotal(t.digital())
                .total(t.total())
                .declaredCash(request.declaredCash())
                .difference(request.declaredCash().subtract(t.cash()))
                .note(blankToNull(request.note()))
                .build());
        payments.forEach(p -> p.setCashCloseId(close.getId()));
        paymentRepository.saveAll(payments);

        notificationService.onCashClosed(close.getId(), driver.getFullName(), t.total());
        return toResponse(close, payments);
    }

    @Transactional(readOnly = true)
    public List<CashCloseResponse> search(CashCloseStatus status, Long driverId, LocalDate from, LocalDate to,
                                          CustomUserDetails actingUser) {
        User user = actingUser.getUser();
        Long scopedDriver = user.getRole() == Role.CONDUCTOR ? user.getId() : driverId;
        LocalDate end = to == null ? LocalDate.now(ZONE) : to;
        LocalDate start = from == null ? end.minusDays(30) : from;
        return cashCloseRepository.search(status, scopedDriver, start, end).stream()
                .map(c -> toResponse(c, null))
                .toList();
    }

    @Transactional(readOnly = true)
    public CashCloseResponse detail(Long id, CustomUserDetails actingUser) {
        CashClose close = find(id);
        User user = actingUser.getUser();
        if (user.getRole() == Role.CONDUCTOR && !close.getDriver().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Este cierre es de otro conductor");
        }
        return toResponse(close, paymentRepository.findByCashClose(id));
    }

    @Transactional
    public CashCloseResponse receive(Long id, String note, CustomUserDetails actingUser) {
        CashClose close = find(id);
        if (close.getStatus() == CashCloseStatus.RECIBIDO) {
            throw new ApiException(HttpStatus.CONFLICT, "Este cierre ya fue recibido");
        }
        close.setStatus(CashCloseStatus.RECIBIDO);
        close.setReceivedBy(actingUser.getUser());
        close.setReceivedAt(Instant.now());
        close.setReceivedNote(blankToNull(note));
        cashCloseRepository.save(close);
        return toResponse(close, paymentRepository.findByCashClose(id));
    }

    private CashClose find(Long id) {
        return cashCloseRepository.findDetailById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Cierre de caja no encontrado: " + id));
    }

    private record Totals(List<MethodTotal> byMethod, BigDecimal cash, BigDecimal digital, BigDecimal total) {
    }

    static boolean isCash(PaymentMethod method) {
        return method == PaymentMethod.EFECTIVO;
    }

    private static Totals totals(List<Payment> payments) {
        Map<PaymentMethod, BigDecimal> amounts = new EnumMap<>(PaymentMethod.class);
        Map<PaymentMethod, Integer> counts = new EnumMap<>(PaymentMethod.class);
        BigDecimal cash = BigDecimal.ZERO;
        BigDecimal digital = BigDecimal.ZERO;
        for (Payment p : payments) {
            amounts.merge(p.getMethod(), p.getAmount(), BigDecimal::add);
            counts.merge(p.getMethod(), 1, Integer::sum);
            if (isCash(p.getMethod())) {
                cash = cash.add(p.getAmount());
            } else {
                digital = digital.add(p.getAmount());
            }
        }
        List<MethodTotal> byMethod = new ArrayList<>();
        amounts.forEach((m, a) -> byMethod.add(new MethodTotal(m, counts.get(m), a)));
        return new Totals(byMethod, cash, digital, cash.add(digital));
    }

    private static List<CollectionLine> lines(List<Payment> payments) {
        return payments.stream()
                .map(p -> new CollectionLine(p.getId(), p.getInvoice().getOrder().getOrderNumber(),
                        p.getInvoice().getInvoiceNumber(), p.getInvoice().getCustomer().getStoreName(),
                        p.getAmount(), p.getMethod(), p.getReference(), p.getPaidAt()))
                .toList();
    }

    private static CashCloseResponse toResponse(CashClose c, List<Payment> payments) {
        return new CashCloseResponse(c.getId(), c.getDriver().getId(), c.getDriver().getFullName(), c.getCloseDate(),
                c.getPaymentsCount(), c.getCashTotal(), c.getDigitalTotal(), c.getTotal(), c.getDeclaredCash(),
                c.getDifference(), c.getNote(), c.getStatus(),
                c.getReceivedBy() == null ? null : c.getReceivedBy().getFullName(), c.getReceivedAt(),
                c.getReceivedNote(), c.getCreatedAt(),
                payments == null ? null : totals(payments).byMethod(),
                payments == null ? null : lines(payments));
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
