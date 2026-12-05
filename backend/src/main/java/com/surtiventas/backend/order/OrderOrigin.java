package com.surtiventas.backend.order;

/**
 * Where an order came from. Commissions pay a different rate per origin:
 * a VISITA order was taken by the salesperson, a PORTAL order was placed by
 * the store itself from the catalog (and confirmed by its salesperson).
 */
public enum OrderOrigin {
    VISITA,
    PORTAL
}
