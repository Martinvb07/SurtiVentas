package com.surtiventas.backend.collection.dto;

import java.time.Instant;
import java.time.LocalDate;

public record AgingCustomer(
        Long customerId,
        String storeName,
        String ownerName,
        String phone,
        String email,
        String sellerName,
        int openInvoices,
        int maxDaysOverdue,
        LocalDate oldestDueDate,
        AgingBuckets buckets,
        Instant lastReminderAt) {
}
