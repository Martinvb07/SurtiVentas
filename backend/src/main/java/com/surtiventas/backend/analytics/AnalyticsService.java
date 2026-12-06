package com.surtiventas.backend.analytics;

import com.surtiventas.backend.analytics.dto.ComparisonReport;
import com.surtiventas.backend.analytics.dto.CumulativePoint;
import com.surtiventas.backend.analytics.dto.DailySummary;
import com.surtiventas.backend.analytics.dto.DeltaRow;
import com.surtiventas.backend.analytics.dto.InactiveCustomer;
import com.surtiventas.backend.analytics.dto.PeriodStats;
import com.surtiventas.backend.analytics.dto.ProfitRow;
import com.surtiventas.backend.analytics.dto.ProfitabilityReport;
import com.surtiventas.backend.analytics.dto.RankingRow;
import com.surtiventas.backend.commission.CommissionService;
import com.surtiventas.backend.commission.dto.CommissionResponse;
import com.surtiventas.backend.common.exception.BusinessRuleException;
import com.surtiventas.backend.order.OrderStatus;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;

/**
 * Management reports: margins, period comparisons, inactive stores, seller
 * ranking and the daily summary. Everything is built from one "sold lines"
 * query so the figures agree with each other (and with commissions).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AnalyticsService {

    static final ZoneId ZONE = ZoneId.of("America/Bogota");
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final String[] MONTHS =
            {"enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
                    "octubre", "noviembre", "diciembre"};

    private final AnalyticsRepository repository;
    private final CommissionService commissionService;

    // ---------------------------------------------------------------- lines

    /** Sold lines of [from, to) — both dates in Bogota time, {@code to} exclusive. */
    List<SaleLine> lines(LocalDate from, LocalDate to) {
        return toLines(repository.saleLines(start(from), start(to)));
    }

    /** Spreads each order's discount over its lines so revenues add up to the order totals. */
    static List<SaleLine> toLines(List<Object[]> rows) {
        Map<Long, BigDecimal> subtotalByOrder = new HashMap<>();
        for (Object[] r : rows) {
            subtotalByOrder.merge((Long) r[0], dec(r[13]), BigDecimal::add);
        }
        List<SaleLine> lines = new ArrayList<>(rows.size());
        for (Object[] r : rows) {
            Long orderId = (Long) r[0];
            BigDecimal orderTotal = dec(r[2]);
            BigDecimal subtotals = subtotalByOrder.get(orderId);
            BigDecimal subtotal = dec(r[13]);
            BigDecimal revenue = subtotals.signum() == 0 ? BigDecimal.ZERO
                    : subtotal.multiply(orderTotal).divide(subtotals, 2, RoundingMode.HALF_UP);
            lines.add(new SaleLine(orderId, ((Instant) r[1]).atZone(ZONE).toLocalDate(),
                    (Long) r[3], (String) r[4], (Long) r[5], (String) r[6],
                    (Long) r[7], (String) r[8], (String) r[9], (Long) r[10], (String) r[11],
                    ((Number) r[12]).intValue(), revenue, r[14] == null ? null : dec(r[14])));
        }
        return lines;
    }

    // -------------------------------------------------------- profitability

    public ProfitabilityReport profitability(LocalDate from, LocalDate to, String groupBy) {
        LocalDate[] range = range(from, to);
        String by = groupBy == null ? "product" : groupBy;
        Function<SaleLine, String[]> key = switch (by) {
            case "category" -> l -> new String[]{String.valueOf(l.categoryId()),
                    l.categoryName() == null ? "Sin categoría" : l.categoryName(), null};
            case "customer" -> l -> new String[]{String.valueOf(l.customerId()), l.customerName(), null};
            case "seller" -> l -> new String[]{String.valueOf(l.sellerId()),
                    l.sellerName() == null ? "Sin vendedor" : l.sellerName(), null};
            case "product" -> l -> new String[]{String.valueOf(l.productId()), l.productName(), l.sku()};
            default -> throw new BusinessRuleException("Agrupación inválida: " + by);
        };
        List<SaleLine> lines = lines(range[0], range[1].plusDays(1));
        List<ProfitRow> rows = group(lines, key);
        rows.sort(Comparator.comparing(ProfitRow::margin).reversed().thenComparing(ProfitRow::revenue, Comparator.reverseOrder()));
        List<String> withoutCost = lines.stream().filter(l -> !l.costKnown()).map(SaleLine::productName)
                .distinct().sorted().toList();
        return new ProfitabilityReport(range[0], range[1], by, total(lines, "Total"), rows, withoutCost);
    }

    static List<ProfitRow> group(List<SaleLine> lines, Function<SaleLine, String[]> key) {
        Map<String, String[]> labels = new LinkedHashMap<>();
        Map<String, List<SaleLine>> groups = new LinkedHashMap<>();
        for (SaleLine l : lines) {
            String[] k = key.apply(l);
            labels.putIfAbsent(k[0], k);
            groups.computeIfAbsent(k[0], x -> new ArrayList<>()).add(l);
        }
        List<ProfitRow> rows = new ArrayList<>();
        groups.forEach((k, ls) -> rows.add(row(k, labels.get(k)[1], labels.get(k)[2], ls)));
        return rows;
    }

    static ProfitRow total(List<SaleLine> lines, String label) {
        return row("total", label, null, lines);
    }

    private static ProfitRow row(String key, String label, String detail, List<SaleLine> lines) {
        long units = 0;
        BigDecimal revenue = BigDecimal.ZERO;
        BigDecimal costedRevenue = BigDecimal.ZERO;
        BigDecimal cost = BigDecimal.ZERO;
        Set<Long> orders = new HashSet<>();
        for (SaleLine l : lines) {
            units += l.quantity();
            revenue = revenue.add(l.revenue());
            orders.add(l.orderId());
            if (l.costKnown()) {
                costedRevenue = costedRevenue.add(l.revenue());
                cost = cost.add(l.cost());
            }
        }
        BigDecimal margin = costedRevenue.subtract(cost);
        BigDecimal pct = costedRevenue.signum() == 0 ? null
                : margin.multiply(HUNDRED).divide(costedRevenue, 1, RoundingMode.HALF_UP);
        return new ProfitRow(key, label, detail, units, orders.size(), revenue, cost, margin, pct,
                revenue.subtract(costedRevenue));
    }

    // ----------------------------------------------------------- comparison

    /**
     * This period so far vs the same stretch of the previous period and of the
     * same period last year. {@code period}: day, week (Monday start) or month.
     */
    public ComparisonReport comparison(String period, LocalDate asOf) {
        String p = period == null ? "month" : period;
        LocalDate today = asOf != null ? asOf : LocalDate.now(ZONE);
        LocalDate curFrom;
        LocalDate prevFrom;
        LocalDate yearFrom;
        String curLabel;
        String prevLabel;
        switch (p) {
            case "day" -> {
                curFrom = today;
                prevFrom = today.minusWeeks(1);
                yearFrom = today.minusYears(1);
                curLabel = "Hoy";
                prevLabel = "Mismo día semana pasada";
            }
            case "week" -> {
                curFrom = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
                prevFrom = curFrom.minusWeeks(1);
                yearFrom = curFrom.minusWeeks(52);
                curLabel = "Esta semana";
                prevLabel = "Semana pasada";
            }
            case "month" -> {
                curFrom = today.withDayOfMonth(1);
                prevFrom = curFrom.minusMonths(1);
                yearFrom = curFrom.minusYears(1);
                curLabel = cap(MONTHS[curFrom.getMonthValue() - 1]);
                prevLabel = cap(MONTHS[prevFrom.getMonthValue() - 1]);
            }
            default -> throw new BusinessRuleException("Periodo inválido: " + p);
        }
        int elapsed = (int) ChronoUnit.DAYS.between(curFrom, today) + 1;
        // Same number of days into each period (capped at the previous period's length).
        LocalDate prevNextStart = switch (p) {
            case "day" -> prevFrom.plusDays(1);
            case "week" -> prevFrom.plusWeeks(1);
            default -> prevFrom.plusMonths(1);
        };
        LocalDate prevTo = min(prevFrom.plusDays(elapsed), prevNextStart);
        LocalDate yearTo = p.equals("month") ? min(yearFrom.plusDays(elapsed), yearFrom.plusMonths(1))
                : yearFrom.plusDays(elapsed);
        LocalDate curTo = today.plusDays(1);

        List<SaleLine> cur = lines(curFrom, curTo);
        List<SaleLine> prevPeriodAll = lines(prevFrom, prevNextStart);
        List<SaleLine> prev = prevPeriodAll.stream().filter(l -> l.day().isBefore(prevTo)).toList();
        List<SaleLine> year = lines(yearFrom, yearTo);

        String yearLabel = p.equals("month") ? cap(MONTHS[yearFrom.getMonthValue() - 1]) + " " + yearFrom.getYear()
                : "Hace un año";

        // Day-by-day running totals: the full previous period, the current one up to today.
        int periodDays = (int) ChronoUnit.DAYS.between(curFrom, switch (p) {
            case "day" -> curFrom.plusDays(1);
            case "week" -> curFrom.plusWeeks(1);
            default -> curFrom.plusMonths(1);
        });
        int prevDays = (int) ChronoUnit.DAYS.between(prevFrom, prevNextStart);
        List<CumulativePoint> series = new ArrayList<>();
        if (periodDays > 1) {
            BigDecimal[] curDaily = daily(cur, curFrom, periodDays);
            BigDecimal[] prevDaily = daily(prevPeriodAll, prevFrom, prevDays);
            BigDecimal c = BigDecimal.ZERO;
            BigDecimal v = BigDecimal.ZERO;
            for (int d = 0; d < Math.max(periodDays, prevDays); d++) {
                if (d < periodDays) c = c.add(curDaily[d]);
                if (d < prevDays) v = v.add(prevDaily[d]);
                series.add(new CumulativePoint(d + 1, d < elapsed ? c : null, d < prevDays ? v : null));
            }
        }

        return new ComparisonReport(p,
                stats(curLabel, curFrom, today, cur),
                stats(prevLabel, prevFrom, prevTo.minusDays(1), prev),
                stats(yearLabel, yearFrom, yearTo.minusDays(1), year),
                series,
                deltas(cur, prev, l -> l.sellerName() == null ? "Sin vendedor" : l.sellerName()),
                deltas(cur, prev, l -> l.categoryName() == null ? "Sin categoría" : l.categoryName()),
                movers(cur, prev, true),
                movers(cur, prev, false));
    }

    private static BigDecimal[] daily(List<SaleLine> lines, LocalDate from, int days) {
        BigDecimal[] out = new BigDecimal[days];
        java.util.Arrays.fill(out, BigDecimal.ZERO);
        for (SaleLine l : lines) {
            int i = (int) ChronoUnit.DAYS.between(from, l.day());
            if (i >= 0 && i < days) out[i] = out[i].add(l.revenue());
        }
        return out;
    }

    static PeriodStats stats(String label, LocalDate from, LocalDate to, List<SaleLine> lines) {
        ProfitRow t = total(lines, label);
        long customers = lines.stream().map(SaleLine::customerId).distinct().count();
        BigDecimal avg = t.orders() == 0 ? BigDecimal.ZERO
                : t.revenue().divide(BigDecimal.valueOf(t.orders()), 0, RoundingMode.HALF_UP);
        return new PeriodStats(label, from, to, t.revenue(), t.orders(), avg, customers, t.units(), t.margin());
    }

    static List<DeltaRow> deltas(List<SaleLine> cur, List<SaleLine> prev, Function<SaleLine, String> key) {
        Map<String, BigDecimal> c = sum(cur, key);
        Map<String, BigDecimal> p = sum(prev, key);
        Set<String> keys = new HashSet<>(c.keySet());
        keys.addAll(p.keySet());
        return keys.stream()
                .map(k -> delta(k, c.getOrDefault(k, BigDecimal.ZERO), p.getOrDefault(k, BigDecimal.ZERO)))
                .sorted(Comparator.comparing(DeltaRow::current).reversed())
                .toList();
    }

    /** Products that grew (or dropped) the most in money vs the previous period. */
    private static List<DeltaRow> movers(List<SaleLine> cur, List<SaleLine> prev, boolean up) {
        List<DeltaRow> all = deltas(cur, prev, SaleLine::productName);
        Comparator<DeltaRow> byDiff = Comparator.comparing(d -> d.current().subtract(d.previous()));
        return all.stream()
                .filter(d -> up ? d.current().compareTo(d.previous()) > 0 : d.current().compareTo(d.previous()) < 0)
                .sorted(up ? byDiff.reversed() : byDiff)
                .limit(5)
                .toList();
    }

    private static Map<String, BigDecimal> sum(List<SaleLine> lines, Function<SaleLine, String> key) {
        Map<String, BigDecimal> m = new HashMap<>();
        for (SaleLine l : lines) m.merge(key.apply(l), l.revenue(), BigDecimal::add);
        return m;
    }

    static DeltaRow delta(String label, BigDecimal current, BigDecimal previous) {
        BigDecimal pct = previous.signum() == 0 ? null
                : current.subtract(previous).multiply(HUNDRED).divide(previous, 1, RoundingMode.HALF_UP);
        return new DeltaRow(label, current, previous, pct);
    }

    // ----------------------------------------------------- inactive stores

    /** Stores that haven't bought in {@code days} days (or never). A seller only sees theirs. */
    public List<InactiveCustomer> inactiveCustomers(int days, CustomUserDetails actor) {
        Long sellerId = actor.getUser().getRole() == Role.VENDEDOR ? actor.getUser().getId() : null;
        LocalDate today = LocalDate.now(ZONE);
        List<InactiveCustomer> out = new ArrayList<>();
        for (Object[] r : repository.customerActivity(sellerId)) {
            Instant last = (Instant) r[8];
            Instant since = last != null ? last : (Instant) r[11];
            long inactive = ChronoUnit.DAYS.between(since.atZone(ZONE).toLocalDate(), today);
            if (inactive < days) continue;
            long orders = ((Number) r[9]).longValue();
            BigDecimal total = dec(r[10]);
            BigDecimal avg = orders == 0 ? BigDecimal.ZERO
                    : total.divide(BigDecimal.valueOf(orders), 0, RoundingMode.HALF_UP);
            out.add(new InactiveCustomer((Long) r[0], (String) r[1], (String) r[2], (String) r[3], (String) r[4],
                    (Long) r[5], (String) r[6], dec(r[7]), last, inactive, orders, avg, total));
        }
        // The ones that used to buy the most first: they're the ones worth a call.
        out.sort(Comparator.comparing(InactiveCustomer::totalBought).reversed()
                .thenComparing(InactiveCustomer::daysInactive, Comparator.reverseOrder()));
        return out;
    }

    // -------------------------------------------------------------- ranking

    public List<RankingRow> ranking(String month, CustomUserDetails actor) {
        YearMonth ym = parseMonth(month);
        List<SaleLine> lines = lines(ym.atDay(1), ym.plusMonths(1).atDay(1));
        Map<Long, List<SaleLine>> bySeller = new HashMap<>();
        for (SaleLine l : lines) {
            if (l.sellerId() != null) bySeller.computeIfAbsent(l.sellerId(), k -> new ArrayList<>()).add(l);
        }
        List<CommissionResponse> commissions = commissionService.getCommissions(ym.toString());
        List<RankingRow> rows = new ArrayList<>();
        for (CommissionResponse c : commissions) {
            List<SaleLine> ls = bySeller.getOrDefault(c.sellerId(), List.of());
            long orders = ls.stream().map(SaleLine::orderId).distinct().count();
            long customers = ls.stream().map(SaleLine::customerId).distinct().count();
            rows.add(new RankingRow(0, c.sellerId(), c.sellerName(), c.achievedSales(), orders, customers,
                    c.targetAmount(), c.attainmentPct(), c.goalMet(),
                    Objects.equals(c.sellerId(), actor.getUser().getId())));
        }
        // Goal attainment decides when there are goals; otherwise money sold.
        rows.sort(Comparator.comparing((RankingRow r) -> r.attainmentPct() == null ? BigDecimal.valueOf(-1) : r.attainmentPct())
                .reversed()
                .thenComparing(RankingRow::sales, Comparator.reverseOrder()));
        List<RankingRow> ranked = new ArrayList<>(rows.size());
        for (int i = 0; i < rows.size(); i++) {
            RankingRow r = rows.get(i);
            ranked.add(new RankingRow(i + 1, r.sellerId(), r.sellerName(), r.sales(), r.orders(), r.customers(),
                    r.targetAmount(), r.attainmentPct(), r.goalMet(), r.me()));
        }
        return ranked;
    }

    // -------------------------------------------------------- daily summary

    public DailySummary dailySummary(LocalDate date) {
        LocalDate day = date != null ? date : LocalDate.now(ZONE);
        LocalDate next = day.plusDays(1);
        List<SaleLine> lines = lines(day, next);
        List<SaleLine> lastWeek = lines(day.minusWeeks(1), day.minusWeeks(1).plusDays(1));
        ProfitRow t = total(lines, "Día");
        ProfitRow prev = total(lastWeek, "Semana pasada");
        BigDecimal avg = t.orders() == 0 ? BigDecimal.ZERO
                : t.revenue().divide(BigDecimal.valueOf(t.orders()), 0, RoundingMode.HALF_UP);

        List<ProfitRow> products = group(lines, l -> new String[]{String.valueOf(l.productId()), l.productName(), l.sku()});
        products.sort(Comparator.comparing(ProfitRow::revenue).reversed());
        List<ProfitRow> sellers = group(lines, l -> new String[]{String.valueOf(l.sellerId()),
                l.sellerName() == null ? "Sin vendedor" : l.sellerName(), null});
        sellers.sort(Comparator.comparing(ProfitRow::revenue).reversed());

        BigDecimal monthSales = total(lines(day.withDayOfMonth(1), next), "Mes").revenue();
        Instant from = start(day);
        Instant to = start(next);
        return new DailySummary(day, t.revenue(), prev.revenue(), t.orders(), prev.orders(), avg,
                t.margin(), t.marginPct(),
                repository.invoiced(from, to), repository.collected(from, to),
                repository.reachedStatus(OrderStatus.ENTREGADO, from, to),
                repository.reachedStatus(OrderStatus.NOVEDAD, from, to),
                repository.newCustomers(from, to),
                lines.stream().map(SaleLine::customerId).distinct().count(),
                monthSales,
                repository.overdueDebt(LocalDate.now(ZONE)),
                repository.lowStockProducts(),
                repository.lotsExpiringBy(LocalDate.now(ZONE).plusDays(15)),
                products.stream().limit(5).toList(),
                sellers);
    }

    // -------------------------------------------------------------- helpers

    private static LocalDate[] range(LocalDate from, LocalDate to) {
        LocalDate today = LocalDate.now(ZONE);
        LocalDate f = from != null ? from : today.withDayOfMonth(1);
        LocalDate t = to != null ? to : today;
        if (t.isBefore(f)) throw new BusinessRuleException("La fecha final es anterior a la inicial");
        if (ChronoUnit.DAYS.between(f, t) > 731) throw new BusinessRuleException("El rango máximo es de dos años");
        return new LocalDate[]{f, t};
    }

    private static YearMonth parseMonth(String month) {
        if (month == null || month.isBlank()) return YearMonth.now(ZONE);
        try {
            return YearMonth.parse(month);
        } catch (DateTimeParseException e) {
            throw new BusinessRuleException("Mes inválido (formato esperado YYYY-MM): " + month);
        }
    }

    private static Instant start(LocalDate d) {
        return d.atStartOfDay(ZONE).toInstant();
    }

    private static LocalDate min(LocalDate a, LocalDate b) {
        return a.isBefore(b) ? a : b;
    }

    private static String cap(String s) {
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    static BigDecimal dec(Object v) {
        if (v == null) return BigDecimal.ZERO;
        if (v instanceof BigDecimal b) return b;
        return BigDecimal.valueOf(((Number) v).doubleValue());
    }
}
