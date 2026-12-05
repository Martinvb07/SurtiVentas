package com.surtiventas.backend.order;

import com.surtiventas.backend.common.exception.BusinessRuleException;
import com.surtiventas.backend.user.Role;
import org.springframework.stereotype.Component;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * Hand-rolled state machine for the order lifecycle instead of Spring State
 * Machine: the lifecycle is a linear transition table plus a per-transition
 * allowed-roles check plus an audit-log write, so a
 * {@code Map<OrderStatus, Set<OrderStatus>>} is trivially unit-testable
 * with plain JUnit, easy to extend (e.g. a notification hook per
 * transition), and adds no extra runtime/config footprint.
 */
@Component
public class OrderStateMachine {

    private final Map<OrderStatus, Set<OrderStatus>> allowedTransitions = new EnumMap<>(OrderStatus.class);
    private final Map<TransitionKey, Set<Role>> transitionRoles = new java.util.HashMap<>();

    public OrderStateMachine() {
        // New flow: the seller's order goes straight to the biller, who invoices
        // it (committing stock) before the warehouse picks it and the driver
        // delivers it. There is no admin-approval step (PENDIENTE_APROBACION /
        // APROBADO remain in the enum for legacy rows but are out of the flow).
        // A store's portal order first waits for its salesperson to confirm it.
        allow(OrderStatus.POR_CONFIRMAR, EnumSet.of(OrderStatus.CREADO, OrderStatus.CANCELADO));
        allow(OrderStatus.CREADO, EnumSet.of(OrderStatus.FACTURADO, OrderStatus.CANCELADO));
        allow(OrderStatus.FACTURADO, EnumSet.of(OrderStatus.EN_ALISTAMIENTO, OrderStatus.CANCELADO));
        allow(OrderStatus.EN_ALISTAMIENTO, EnumSet.of(OrderStatus.ALISTADO));
        allow(OrderStatus.ALISTADO, EnumSet.of(OrderStatus.ASIGNADO_RUTA));
        allow(OrderStatus.ASIGNADO_RUTA, EnumSet.of(OrderStatus.ENTREGADO, OrderStatus.NOVEDAD));
        allow(OrderStatus.NOVEDAD, EnumSet.of(OrderStatus.ASIGNADO_RUTA, OrderStatus.CANCELADO));
        allow(OrderStatus.ENTREGADO, EnumSet.of(OrderStatus.PAGADO, OrderStatus.CARTERA_PENDIENTE));
        allow(OrderStatus.CARTERA_PENDIENTE, EnumSet.of(OrderStatus.PAGADO));
        allow(OrderStatus.PAGADO, EnumSet.noneOf(OrderStatus.class));
        allow(OrderStatus.CANCELADO, EnumSet.noneOf(OrderStatus.class));

        allowRoles(OrderStatus.POR_CONFIRMAR, OrderStatus.CREADO, Role.VENDEDOR);
        allowRoles(OrderStatus.POR_CONFIRMAR, OrderStatus.CANCELADO, Role.VENDEDOR, Role.COMPRADOR);
        allowRoles(OrderStatus.CREADO, OrderStatus.FACTURADO, Role.FACTURADOR);
        allowRoles(OrderStatus.CREADO, OrderStatus.CANCELADO, Role.VENDEDOR);
        allowRoles(OrderStatus.FACTURADO, OrderStatus.EN_ALISTAMIENTO, Role.BODEGUERO);
        allowRoles(OrderStatus.EN_ALISTAMIENTO, OrderStatus.ALISTADO, Role.BODEGUERO);
        // ALISTADO/NOVEDAD -> ASIGNADO_RUTA (assigning the driver) and the
        // *_ -> CANCELADO transitions are admin-only (ADMINISTRADOR bypass).
        allowRoles(OrderStatus.ASIGNADO_RUTA, OrderStatus.ENTREGADO, Role.CONDUCTOR);
        allowRoles(OrderStatus.ASIGNADO_RUTA, OrderStatus.NOVEDAD, Role.CONDUCTOR);
        allowRoles(OrderStatus.ENTREGADO, OrderStatus.PAGADO, Role.FACTURADOR, Role.CONDUCTOR);
        // The driver settles the delivery at the door: paid on the spot or on credit.
        allowRoles(OrderStatus.ENTREGADO, OrderStatus.CARTERA_PENDIENTE, Role.FACTURADOR, Role.CONDUCTOR);
        allowRoles(OrderStatus.CARTERA_PENDIENTE, OrderStatus.PAGADO, Role.FACTURADOR);
    }

    /**
     * Throws {@link BusinessRuleException} if {@code target} is not reachable
     * from {@code current} at all, or if {@code actingRole} is not permitted
     * to perform that specific transition. ADMINISTRADOR may perform any
     * transition that is structurally valid.
     */
    public void validate(OrderStatus current, OrderStatus target, Role actingRole) {
        Set<OrderStatus> reachable = allowedTransitions.getOrDefault(current, Set.of());
        if (!reachable.contains(target)) {
            throw new BusinessRuleException(
                    "Cannot transition order from " + current + " to " + target);
        }

        if (actingRole == Role.ADMINISTRADOR) {
            return;
        }

        Set<Role> permittedRoles = transitionRoles.getOrDefault(new TransitionKey(current, target), Set.of());
        if (!permittedRoles.contains(actingRole)) {
            throw new BusinessRuleException(
                    "Role " + actingRole + " is not permitted to transition an order from " + current + " to " + target);
        }
    }

    private void allow(OrderStatus from, Set<OrderStatus> to) {
        allowedTransitions.put(from, to);
    }

    private void allowRoles(OrderStatus from, OrderStatus to, Role... roles) {
        transitionRoles.put(new TransitionKey(from, to), EnumSet.copyOf(Set.of(roles)));
    }

    private record TransitionKey(OrderStatus from, OrderStatus to) {
    }
}
