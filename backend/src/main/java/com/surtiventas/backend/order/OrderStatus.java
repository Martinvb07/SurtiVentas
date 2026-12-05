package com.surtiventas.backend.order;

public enum OrderStatus {
    /** Placed by the store from the portal; waits for its salesperson to confirm it. */
    POR_CONFIRMAR,
    CREADO,
    PENDIENTE_APROBACION,
    APROBADO,
    EN_ALISTAMIENTO,
    ALISTADO,
    ASIGNADO_RUTA,
    ENTREGADO,
    NOVEDAD,
    FACTURADO,
    PAGADO,
    CARTERA_PENDIENTE,
    CANCELADO
}
