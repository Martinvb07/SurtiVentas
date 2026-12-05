package com.surtiventas.backend.collection.dto;

/** Ready-to-send WhatsApp message: open {@code https://wa.me/<phone>?text=<text>}. */
public record WhatsappReminder(String phone, String text, ReminderResponse reminder) {
}
