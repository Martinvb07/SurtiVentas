package com.surtiventas.backend.analytics;

import com.surtiventas.backend.analytics.dto.DeltaRow;
import com.surtiventas.backend.analytics.dto.ProfitRow;
import com.surtiventas.backend.product.ProductServiceAccess;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class AnalyticsServiceTest {

    private static Object[] row(long orderId, String total, long productId, String name, int qty, String subtotal, String unitCost) {
        return new Object[]{orderId, Instant.parse("2026-12-05T15:00:00Z"), new BigDecimal(total), 7L, "Tienda", 3L, "Vendedor",
                productId, name, "SKU" + productId, 1L, "Granos", qty, new BigDecimal(subtotal),
                unitCost == null ? null : new BigDecimal(unitCost)};
    }

    @Test
    void orderDiscountIsSpreadOverItsLines() {
        // Lines add up to 10.000 but the order total is 9.000 after a 10% discount.
        List<SaleLine> lines = AnalyticsService.toLines(List.of(
                row(1, "9000", 1, "Arroz", 2, "6000", "2000"),
                row(1, "9000", 2, "Aceite", 1, "4000", "3000")));

        assertThat(lines.get(0).revenue()).isEqualByComparingTo("5400");
        assertThat(lines.get(1).revenue()).isEqualByComparingTo("3600");
    }

    @Test
    void marginOnlyCountsLinesWithAKnownCost() {
        List<SaleLine> lines = AnalyticsService.toLines(List.of(
                row(1, "6000", 1, "Arroz", 2, "6000", "2000"),
                row(2, "5000", 2, "Panela", 1, "5000", null)));

        ProfitRow t = AnalyticsService.total(lines, "Total");

        assertThat(t.revenue()).isEqualByComparingTo("11000");
        assertThat(t.cost()).isEqualByComparingTo("4000");
        assertThat(t.margin()).isEqualByComparingTo("2000");
        assertThat(t.marginPct()).isEqualByComparingTo("33.3");
        assertThat(t.revenueWithoutCost()).isEqualByComparingTo("5000");
        assertThat(t.orders()).isEqualTo(2);
        assertThat(t.units()).isEqualTo(3);
    }

    @Test
    void groupsByTheGivenKey() {
        List<SaleLine> lines = AnalyticsService.toLines(List.of(
                row(1, "10000", 1, "Arroz", 2, "6000", "2000"),
                row(2, "3000", 1, "Arroz", 1, "3000", "2000"),
                row(1, "10000", 2, "Aceite", 1, "4000", "3000")));

        List<ProfitRow> rows = AnalyticsService.group(lines, l -> new String[]{String.valueOf(l.productId()), l.productName(), null});

        assertThat(rows).extracting(ProfitRow::label).containsExactly("Arroz", "Aceite");
        assertThat(rows.get(0).units()).isEqualTo(3);
        assertThat(rows.get(0).orders()).isEqualTo(2);
        assertThat(rows.get(0).margin()).isEqualByComparingTo("3000");
    }

    @Test
    void deltaPercentIsNullWhenThereWasNothingBefore() {
        DeltaRow up = AnalyticsService.delta("A", new BigDecimal("150"), new BigDecimal("100"));
        DeltaRow fresh = AnalyticsService.delta("B", new BigDecimal("80"), BigDecimal.ZERO);

        assertThat(up.changePct()).isEqualByComparingTo("50.0");
        assertThat(fresh.changePct()).isNull();
    }

    @Test
    void averageCostWeighsStockOnHandAndTheNewEntry() {
        // 10 on hand at 1.000 + 30 in at 1.400 = 40 at 1.300.
        assertThat(ProductServiceAccess.average(10, "1000", 30, "1400")).isEqualByComparingTo("1300");
        // No stock or no previous cost: the entry cost wins.
        assertThat(ProductServiceAccess.average(0, "1000", 5, "1200")).isEqualByComparingTo("1200");
        assertThat(ProductServiceAccess.average(8, null, 5, "1200")).isEqualByComparingTo("1200");
    }
}
