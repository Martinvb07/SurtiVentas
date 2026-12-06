package com.surtiventas.backend.replenishment;

import com.surtiventas.backend.notification.NotificationService;
import com.surtiventas.backend.purchasing.PurchaseOrder;
import com.surtiventas.backend.purchasing.PurchaseOrderService;
import com.surtiventas.backend.purchasing.dto.PurchaseOrderCreateRequest;
import com.surtiventas.backend.purchasing.dto.PurchaseOrderLineRequest;
import com.surtiventas.backend.replenishment.dto.GeneratedPurchaseOrder;
import com.surtiventas.backend.replenishment.dto.ReplenishmentItem;
import com.surtiventas.backend.replenishment.dto.SupplierReplenishment;
import com.surtiventas.backend.security.CustomUserDetails;
import com.surtiventas.backend.user.Role;
import com.surtiventas.backend.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;

/**
 * Automatic purchase orders: turns every supplier group of the replenishment
 * suggestions into a draft purchase order in one go. Runs on demand from the
 * "Compras sugeridas" page and, when {@code app.replenishment.auto-draft} is on,
 * every morning — the drafts still wait for a person to review and send them.
 * Products already on an open order are not suggested again, so re-running
 * (or a second backend instance running it too) does not duplicate orders.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AutoPurchaseService {

    private final ReplenishmentService replenishmentService;
    private final PurchaseOrderService purchaseOrderService;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Value("${app.replenishment.auto-draft:false}")
    private boolean autoDraft;

    @Value("${app.replenishment.lead-days:3}")
    private int leadDays;

    @Transactional
    public List<GeneratedPurchaseOrder> generateDrafts(CustomUserDetails actor) {
        LocalDate expected = LocalDate.now(ZoneId.of("America/Bogota")).plusDays(leadDays);
        List<GeneratedPurchaseOrder> created = new ArrayList<>();
        for (SupplierReplenishment group : replenishmentService.getSuggestions()) {
            if (group.supplierId() == null || group.items().isEmpty()) {
                continue;
            }
            List<PurchaseOrderLineRequest> lines = group.items().stream()
                    .map(item -> new PurchaseOrderLineRequest(item.productId(), item.suggestedQty(), item.unitCost()))
                    .toList();
            PurchaseOrder po = purchaseOrderService.create(
                    new PurchaseOrderCreateRequest(group.supplierId(), expected, lines), actor);
            created.add(new GeneratedPurchaseOrder(po.getId(), po.getOrderNumber(), group.supplierName(),
                    group.items().stream().mapToInt(ReplenishmentItem::suggestedQty).sum(),
                    lines.size(), po.getTotalAmount()));
        }
        if (!created.isEmpty()) {
            BigDecimal total = created.stream().map(GeneratedPurchaseOrder::total).reduce(BigDecimal.ZERO, BigDecimal::add);
            notificationService.onDraftPurchaseOrders(created.size(), total);
        }
        return created;
    }

    /** Every morning at 6:10 (Bogotá), when enabled. */
    @Scheduled(cron = "${app.replenishment.auto-cron:0 10 6 * * *}", zone = "America/Bogota")
    public void scheduledDrafts() {
        if (!autoDraft) {
            return;
        }
        userRepository.findFirstByRoleAndActiveTrueOrderByIdAsc(Role.ADMINISTRADOR).ifPresentOrElse(admin -> {
            List<GeneratedPurchaseOrder> created = generateDrafts(new CustomUserDetails(admin));
            log.info("Compras automáticas: {} órdenes de compra en borrador", created.size());
        }, () -> log.warn("Compras automáticas: no hay un administrador activo a nombre de quien crearlas"));
    }
}
