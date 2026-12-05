package com.surtiventas.backend.collection.dto;

import java.util.List;

/** One store's open invoices and the reminders already sent to it. */
public record CustomerStatement(AgingCustomer customer, List<OpenInvoice> invoices, List<ReminderResponse> reminders) {
}
