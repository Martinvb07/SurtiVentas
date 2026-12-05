package com.surtiventas.backend.collection.dto;

import com.surtiventas.backend.billing.InvoiceStatus;

import java.math.BigDecimal;
import java.time.LocalDate;

public record OpenInvoice(
        Long invoiceId,
        String invoiceNumber,
        String orderNumber,
        LocalDate dueDate,
        int daysOverdue,
        BigDecimal totalAmount,
        BigDecimal paidAmount,
        BigDecimal balance,
        InvoiceStatus status) {
}
