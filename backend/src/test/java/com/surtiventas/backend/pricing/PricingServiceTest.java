package com.surtiventas.backend.pricing;

import com.surtiventas.backend.pricing.dto.Quote;
import com.surtiventas.backend.product.Product;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class PricingServiceTest {

    private final Product rice = Product.builder().id(1L).sku("ARR").name("Arroz").price(new BigDecimal("3000")).build();
    private final Product oil = Product.builder().id(2L).sku("ACE").name("Aceite").price(new BigDecimal("12000")).build();
    private final Product coffee = Product.builder().id(3L).sku("CAF").name("Café").price(new BigDecimal("8000")).build();
    private final Map<Long, Product> products = Map.of(1L, rice, 2L, oil, 3L, coffee);

    private static Map<Long, Integer> qty(Object... pairs) {
        Map<Long, Integer> m = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            m.put(((Number) pairs[i]).longValue(), (Integer) pairs[i + 1]);
        }
        return m;
    }

    private Promotion volume(Product p, int min, String pct) {
        return Promotion.builder().id(10L + min).name("Promo " + p.getName()).type(PromotionType.VOLUMEN)
                .product(p).minQuantity(min).discountPercent(new BigDecimal(pct)).active(true).build();
    }

    private Promotion combo(String price, Object... items) {
        Promotion c = Promotion.builder().id(99L).name("Combo desayuno").type(PromotionType.COMBO)
                .comboPrice(new BigDecimal(price)).active(true).build();
        for (int i = 0; i < items.length; i += 2) {
            c.addItem(PromotionItem.builder().product((Product) items[i]).quantity((Integer) items[i + 1]).build());
        }
        return c;
    }

    @Test
    void listPriceWhenNothingApplies() {
        Quote q = PricingService.compute(qty(1, 4), products, Map.of(), List.of());
        assertThat(q.total()).isEqualByComparingTo("12000");
        assertThat(q.savings()).isEqualByComparingTo("0");
        assertThat(q.lines().get(0).note()).isNull();
    }

    @Test
    void specialPriceOfTheStoreIsUsed() {
        Quote q = PricingService.compute(qty(1, 10), products, Map.of(1L, new BigDecimal("2700")), List.of());
        assertThat(q.lines().get(0).unitPrice()).isEqualByComparingTo("2700");
        assertThat(q.lines().get(0).note()).isEqualTo("Precio especial");
        assertThat(q.total()).isEqualByComparingTo("27000");
        assertThat(q.savings()).isEqualByComparingTo("3000");
    }

    @Test
    void volumeDiscountFromMinimumAndHintBelowIt() {
        List<Promotion> promos = List.of(volume(rice, 12, "10"));
        Quote below = PricingService.compute(qty(1, 10), products, Map.of(), promos);
        assertThat(below.lines().get(0).unitPrice()).isEqualByComparingTo("3000");
        assertThat(below.lines().get(0).hint()).isEqualTo("Lleva 2 más y ahorra 10%");

        Quote at = PricingService.compute(qty(1, 12), products, Map.of(), promos);
        assertThat(at.lines().get(0).unitPrice()).isEqualByComparingTo("2700");
        assertThat(at.lines().get(0).note()).contains("−10%");
        assertThat(at.total()).isEqualByComparingTo("32400");
    }

    @Test
    void bestPriceWinsDiscountsNeverStack() {
        // Special 2900 vs volume 10% (2700): the store gets 2700, not 2900 - 10%.
        Quote q = PricingService.compute(qty(1, 12), products, Map.of(1L, new BigDecimal("2900")),
                List.of(volume(rice, 12, "10")));
        assertThat(q.lines().get(0).unitPrice()).isEqualByComparingTo("2700");

        // Special 2500 is better than the volume discount.
        Quote q2 = PricingService.compute(qty(1, 12), products, Map.of(1L, new BigDecimal("2500")),
                List.of(volume(rice, 12, "10")));
        assertThat(q2.lines().get(0).unitPrice()).isEqualByComparingTo("2500");
        assertThat(q2.lines().get(0).note()).isEqualTo("Precio especial");
    }

    @Test
    void comboAppliesAsManyTimesAsTheOrderContainsIt() {
        // Rice ×2 + coffee ×1 = 14 000 at list → combo 12 000 saves 2 000 per set.
        Promotion breakfast = combo("12000", rice, 2, coffee, 1);
        Quote q = PricingService.compute(qty(1, 5, 3, 2), products, Map.of(), List.of(breakfast));
        assertThat(q.combos()).hasSize(1);
        assertThat(q.combos().get(0).times()).isEqualTo(2);
        assertThat(q.discount()).isEqualByComparingTo("4000");
        assertThat(q.subtotal()).isEqualByComparingTo("31000");
        assertThat(q.total()).isEqualByComparingTo("27000");
        assertThat(q.discountNote()).isEqualTo("Combo desayuno ×2");
    }

    @Test
    void comboIsSkippedWhenAnItemIsMissingOrItSavesNothing() {
        Promotion breakfast = combo("12000", rice, 2, coffee, 1);
        Quote missing = PricingService.compute(qty(1, 5), products, Map.of(), List.of(breakfast));
        assertThat(missing.discount()).isEqualByComparingTo("0");

        // With a special price the separate items already cost less than the combo.
        Quote noSaving = PricingService.compute(qty(1, 2, 3, 1), products,
                Map.of(1L, new BigDecimal("1500"), 3L, new BigDecimal("7000")), List.of(breakfast));
        assertThat(noSaving.combos()).isEmpty();
        assertThat(noSaving.total()).isEqualByComparingTo("10000");
    }
}
