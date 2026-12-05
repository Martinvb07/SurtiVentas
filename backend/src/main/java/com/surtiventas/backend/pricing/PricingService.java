package com.surtiventas.backend.pricing;

import com.surtiventas.backend.common.exception.ResourceNotFoundException;
import com.surtiventas.backend.order.dto.OrderLineRequest;
import com.surtiventas.backend.pricing.dto.Quote;
import com.surtiventas.backend.pricing.dto.QuoteCombo;
import com.surtiventas.backend.pricing.dto.QuoteLine;
import com.surtiventas.backend.product.Product;
import com.surtiventas.backend.product.ProductRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Prices an order for a store. Per line the store gets the best of: the list
 * price, its special price, or the list price minus a volume discount it
 * qualifies for (they never stack). Then combos found in the order are taken
 * off the total, each unit counting towards one combo at most.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PricingService {

    static final ZoneId ZONE = ZoneId.of("America/Bogota");
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private final ProductRepository productRepository;
    private final CustomerPriceRepository customerPriceRepository;
    private final PromotionRepository promotionRepository;

    public Quote quote(Long customerId, List<OrderLineRequest> requested) {
        Map<Long, Integer> quantities = new LinkedHashMap<>();
        for (OrderLineRequest line : requested) {
            quantities.merge(line.productId(), line.quantity(), Integer::sum);
        }
        Map<Long, Product> products = new HashMap<>();
        for (Long id : quantities.keySet()) {
            products.put(id, productRepository.findById(id)
                    .orElseThrow(() -> new ResourceNotFoundException("Product not found: " + id)));
        }
        return compute(quantities, products, specialPrices(customerId), runningPromotions());
    }

    /** Special prices of a store by product id (empty for no store). */
    public Map<Long, BigDecimal> specialPrices(Long customerId) {
        Map<Long, BigDecimal> map = new HashMap<>();
        if (customerId != null) {
            for (CustomerPrice cp : customerPriceRepository.findByCustomer(customerId)) {
                map.put(cp.getProduct().getId(), cp.getPrice());
            }
        }
        return map;
    }

    public List<Promotion> runningPromotions() {
        LocalDate today = LocalDate.now(ZONE);
        return promotionRepository.findActiveWithItems().stream().filter(p -> p.isRunningOn(today)).toList();
    }

    /** Pure pricing, no database: easy to test and reason about. */
    static Quote compute(Map<Long, Integer> quantities, Map<Long, Product> products,
                         Map<Long, BigDecimal> special, List<Promotion> promotions) {
        Map<Long, List<Promotion>> volumeByProduct = new HashMap<>();
        List<Promotion> combos = new ArrayList<>();
        for (Promotion p : promotions) {
            if (p.getType() == PromotionType.VOLUMEN && p.getProduct() != null) {
                volumeByProduct.computeIfAbsent(p.getProduct().getId(), k -> new ArrayList<>()).add(p);
            } else if (p.getType() == PromotionType.COMBO && !p.getItems().isEmpty()) {
                combos.add(p);
            }
        }

        List<QuoteLine> lines = new ArrayList<>();
        Map<Long, BigDecimal> unitPrices = new HashMap<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal savings = BigDecimal.ZERO;

        for (Map.Entry<Long, Integer> e : quantities.entrySet()) {
            Product product = products.get(e.getKey());
            int qty = e.getValue();
            BigDecimal list = product.getPrice();
            BigDecimal unit = list;
            String note = null;
            String hint = null;

            BigDecimal sp = special.get(product.getId());
            if (sp != null && sp.compareTo(unit) < 0) {
                unit = sp;
                note = "Precio especial";
            }

            Promotion bestVolume = null;
            Promotion nextVolume = null;
            for (Promotion v : volumeByProduct.getOrDefault(product.getId(), List.of())) {
                if (qty >= v.getMinQuantity()) {
                    if (bestVolume == null || v.getDiscountPercent().compareTo(bestVolume.getDiscountPercent()) > 0) {
                        bestVolume = v;
                    }
                } else if (nextVolume == null || v.getMinQuantity() < nextVolume.getMinQuantity()) {
                    nextVolume = v;
                }
            }
            if (bestVolume != null) {
                BigDecimal discounted = percentOff(list, bestVolume.getDiscountPercent());
                if (discounted.compareTo(unit) < 0) {
                    unit = discounted;
                    note = bestVolume.getName() + " (−" + pct(bestVolume.getDiscountPercent()) + "%)";
                }
            }
            if (nextVolume != null && percentOff(list, nextVolume.getDiscountPercent()).compareTo(unit) < 0) {
                int missing = nextVolume.getMinQuantity() - qty;
                hint = "Lleva " + missing + " más" + " y ahorra "
                        + pct(nextVolume.getDiscountPercent()) + "%";
            }

            BigDecimal lineTotal = unit.multiply(BigDecimal.valueOf(qty));
            subtotal = subtotal.add(lineTotal);
            savings = savings.add(list.subtract(unit).multiply(BigDecimal.valueOf(qty)));
            unitPrices.put(product.getId(), unit);
            lines.add(new QuoteLine(product.getId(), product.getSku(), product.getName(), qty,
                    list, unit, lineTotal, note, hint));
        }

        // Combos: the one saving most per set first, each unit used once.
        Map<Long, Integer> remaining = new HashMap<>(quantities);
        combos.sort(Comparator.comparing((Promotion c) -> comboSaving(c, unitPrices, products)).reversed());
        List<QuoteCombo> applied = new ArrayList<>();
        BigDecimal discount = BigDecimal.ZERO;
        for (Promotion combo : combos) {
            BigDecimal perSet = comboSaving(combo, unitPrices, products);
            if (perSet.signum() <= 0) {
                continue;
            }
            int times = Integer.MAX_VALUE;
            for (PromotionItem item : combo.getItems()) {
                int have = remaining.getOrDefault(item.getProduct().getId(), 0);
                times = Math.min(times, have / item.getQuantity());
            }
            if (times <= 0) {
                continue;
            }
            for (PromotionItem item : combo.getItems()) {
                remaining.merge(item.getProduct().getId(), -item.getQuantity() * times, Integer::sum);
            }
            BigDecimal d = perSet.multiply(BigDecimal.valueOf(times));
            discount = discount.add(d);
            applied.add(new QuoteCombo(combo.getId(), combo.getName(), times, d));
        }

        savings = savings.add(discount);
        return new Quote(lines, applied, subtotal, discount, subtotal.subtract(discount), savings);
    }

    /** What one set of the combo saves at the store's prices (≤ 0: not worth it). */
    private static BigDecimal comboSaving(Promotion combo, Map<Long, BigDecimal> unitPrices, Map<Long, Product> products) {
        BigDecimal normal = BigDecimal.ZERO;
        for (PromotionItem item : combo.getItems()) {
            Long id = item.getProduct().getId();
            BigDecimal unit = unitPrices.get(id);
            if (unit == null) {
                Product p = products.get(id);
                unit = p != null ? p.getPrice() : item.getProduct().getPrice();
            }
            normal = normal.add(unit.multiply(BigDecimal.valueOf(item.getQuantity())));
        }
        return normal.subtract(combo.getComboPrice());
    }

    static BigDecimal percentOff(BigDecimal price, BigDecimal percent) {
        return price.multiply(HUNDRED.subtract(percent)).divide(HUNDRED, 0, RoundingMode.HALF_UP);
    }

    static String pct(BigDecimal percent) {
        return percent.stripTrailingZeros().toPlainString();
    }
}
