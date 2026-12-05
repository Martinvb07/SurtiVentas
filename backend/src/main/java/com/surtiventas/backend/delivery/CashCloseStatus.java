package com.surtiventas.backend.delivery;

public enum CashCloseStatus {
    /** The driver closed the day and still has to hand the money over. */
    PENDIENTE,
    /** The office counted and received the money. */
    RECIBIDO
}
