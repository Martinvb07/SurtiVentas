package com.surtiventas.backend.collection.dto;

import com.surtiventas.backend.collection.ReminderChannel;

import java.math.BigDecimal;
import java.time.Instant;

public record ReminderResponse(Long id, ReminderChannel channel, BigDecimal amountDue, int invoices,
                               String recipient, String sentByName, Instant createdAt) {
}
