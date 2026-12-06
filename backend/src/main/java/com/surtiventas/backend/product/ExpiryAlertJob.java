package com.surtiventas.backend.product;

import com.surtiventas.backend.notification.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/** Every morning, warns the warehouse about expired lots and lots expiring within two weeks. */
@Component
@RequiredArgsConstructor
public class ExpiryAlertJob {

    static final int WARNING_DAYS = 15;

    private final ProductBatchRepository batchRepository;
    private final NotificationService notificationService;

    @Scheduled(cron = "${app.inventory.expiry-cron:0 20 6 * * *}", zone = "America/Bogota")
    @Transactional(readOnly = true)
    public void run() {
        LocalDate today = LocalDate.now(ZoneId.of("America/Bogota"));
        List<ProductBatch> lots = batchRepository.findExpiringBy(today.plusDays(WARNING_DAYS));
        long expired = lots.stream().filter(b -> b.getExpirationDate().isBefore(today)).count();
        long soon = lots.size() - expired;
        if (lots.isEmpty()) {
            return;
        }
        notificationService.onExpiringLots((int) expired, (int) soon);
    }
}
