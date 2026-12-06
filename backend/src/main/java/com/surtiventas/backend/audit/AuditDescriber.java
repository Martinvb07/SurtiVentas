package com.surtiventas.backend.audit;

import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns "POST /api/orders/15/transition" into "Cambió el estado del pedido #15 a ENTREGADO".
 * Specific rules first; anything else gets a generic "Creó / Editó / Eliminó + entity".
 */
final class AuditDescriber {

    record Described(String action, String entity, String entityId, String description) {
    }

    /** What the request body tells about the record: target state, its name, the order it refers to. */
    record Hints(String status, String name, String ref) {
        static final Hints NONE = new Hints(null, null, null);
    }

    private record Rule(String method, Pattern path, String action, String entity, String text) {
    }

    private static Rule r(String method, String regex, String action, String entity, String text) {
        return new Rule(method, Pattern.compile("^/api" + regex + "$"), action, entity, text);
    }

    /**
     * {id} in the text is the first number captured; {status}, {name} and {ref}
     * come from the request body (and vanish when it doesn't say).
     */
    private static final List<Rule> RULES = List.of(
            r("POST", "/orders", "CREAR", "Pedido", "Creó un pedido"),
            r("PUT", "/orders/(\\d+)/lines", "EDITAR", "Pedido", "Editó las líneas del pedido #{id}"),
            r("POST", "/orders/(\\d+)/transition", "ESTADO", "Pedido", "Cambió el estado del pedido #{id}{status}"),
            r("POST", "/portal/orders(/repeat-last)?", "CREAR", "Pedido", "Hizo un pedido desde el catálogo"),
            r("POST", "/portal/orders/(\\d+)/cancel", "ESTADO", "Pedido", "Canceló desde el catálogo el pedido #{id}"),
            r("POST", "/invoices", "CREAR", "Factura", "Generó la factura{ref}"),
            r("POST", "/invoices/(\\d+)/payments", "CREAR", "Pago", "Registró un pago en la factura #{id}"),
            r("POST", "/invoices/(\\d+)/credit-notes", "CREAR", "Nota crédito", "Hizo una nota crédito a la factura #{id}"),
            r("POST", "/products/(\\d+)/stock-movements", "INVENTARIO", "Producto", "Ajustó el stock del producto #{id}"),
            r("POST", "/products/(\\d+)/batches", "INVENTARIO", "Lote", "Ingresó un lote del producto #{id}"),
            r("POST", "/products/(\\d+)/batches/(\\d+)/write-off", "INVENTARIO", "Lote", "Dio de baja un lote del producto #{id}"),
            r("DELETE", "/products/(\\d+)/batches/(\\d+)", "ELIMINAR", "Lote", "Eliminó un lote del producto #{id}"),
            r("POST", "/inventory-counts", "CREAR", "Conteo físico", "Empezó un conteo físico"),
            r("POST", "/inventory-counts/(\\d+)/close", "INVENTARIO", "Conteo físico", "Cerró el conteo #{id} y ajustó el inventario"),
            r("POST", "/inventory-counts/(\\d+)/cancel", "ESTADO", "Conteo físico", "Anuló el conteo #{id}"),
            r("PUT", "/inventory-counts/(\\d+)/lines/(\\d+)", "EDITAR", "Conteo físico", "Registró cantidades en el conteo #{id}"),
            r("POST", "/inventory-counts/(\\d+)/scan", "EDITAR", "Conteo físico", "Escaneó en el conteo #{id}"),
            r("POST", "/purchase-orders/(\\d+)/transition", "ESTADO", "Orden de compra", "Cambió el estado de la orden de compra #{id}{status}"),
            r("POST", "/replenishment/generate", "CREAR", "Orden de compra", "Generó órdenes de compra sugeridas"),
            r("POST", "/customers/(\\d+)/debt-movements", "EDITAR", "Tienda", "Ajustó la cartera de la tienda #{id}"),
            r("POST", "/collections/customers/(\\d+)/email", "ACCION", "Cobranza", "Envió el estado de cuenta por correo a la tienda #{id}"),
            r("POST", "/collections/customers/(\\d+)/whatsapp", "ACCION", "Cobranza", "Preparó un recordatorio por WhatsApp a la tienda #{id}"),
            r("POST", "/cash-closes", "CREAR", "Cierre de caja", "Cerró su caja"),
            r("POST", "/cash-closes/(\\d+)/receive", "ESTADO", "Cierre de caja", "Recibió el cierre de caja #{id}"),
            r("POST", "/users/(\\d+)/reset-password", "SEGURIDAD", "Usuario", "Restableció la contraseña del usuario #{id}"),
            r("POST", "/users/(\\d+)/2fa/reset", "SEGURIDAD", "Usuario", "Desactivó la verificación en dos pasos del usuario #{id}"),
            r("POST", "/backups/run", "ACCION", "Copia de seguridad", "Pidió una copia de seguridad"),
            r("POST", "/analytics/daily-summary/send", "ACCION", "Reporte", "Envió el resumen del día por correo"),
            r("PUT", "/pricing/customers/(\\d+)/prices", "EDITAR", "Precio especial", "Fijó precios especiales a la tienda #{id}"),
            r("DELETE", "/pricing/customers/(\\d+)/prices/(\\d+)", "ELIMINAR", "Precio especial", "Quitó un precio especial a la tienda #{id}"),
            r("PATCH", "/pricing/promotions/(\\d+)/active", "EDITAR", "Promoción", "Activó o pausó la promoción #{id}")
    );

    private static final Map<String, String> ENTITIES = Map.ofEntries(
            Map.entry("orders", "Pedido"), Map.entry("customers", "Tienda"), Map.entry("products", "Producto"),
            Map.entry("categories", "Categoría"), Map.entry("units", "Unidad de medida"),
            Map.entry("invoices", "Factura"), Map.entry("suppliers", "Proveedor"),
            Map.entry("purchase-orders", "Orden de compra"), Map.entry("users", "Usuario"),
            Map.entry("sales-goals", "Meta de ventas"), Map.entry("employees", "Empleado"),
            Map.entry("promotions", "Promoción"), Map.entry("pricing", "Precio"),
            Map.entry("deliveries", "Entrega"), Map.entry("payments", "Pago"), Map.entry("auth", "Sesión"),
            Map.entry("payroll", "Nómina"));

    private static final Pattern GENERIC = Pattern.compile("^/api/([a-z-]+)(?:/([a-z-]+))?(?:/(\\d+))?.*$");

    private AuditDescriber() {
    }

    static Described describe(String method, String path, Hints hints) {
        Hints h = hints == null ? Hints.NONE : hints;
        String suffix = h.status() == null ? "" : " a " + h.status();
        for (Rule rule : RULES) {
            if (!rule.method().equals(method)) continue;
            Matcher m = rule.path().matcher(path);
            if (!m.matches()) continue;
            String id = null;
            for (int g = 1; g <= m.groupCount(); g++) {
                if (m.group(g) != null && m.group(g).chars().allMatch(Character::isDigit)) {
                    id = m.group(g);
                    break;
                }
            }
            String text = rule.text().replace("{id}", id == null ? "" : id).replace("{status}", suffix)
                    .replace("{ref}", h.ref() == null ? "" : " del pedido #" + h.ref());
            return new Described(rule.action(), rule.entity(), id, text);
        }
        Matcher m = GENERIC.matcher(path);
        String segment = m.matches() ? m.group(1) : null;
        String sub = m.matches() ? m.group(2) : null;
        String id = m.matches() ? m.group(3) : null;
        String entity = ENTITIES.getOrDefault(sub != null && ENTITIES.containsKey(sub) ? sub : segment,
                segment == null ? "Sistema" : segment);
        String verb = switch (method) {
            case "POST" -> id == null ? "Creó" : "Hizo una acción sobre";
            case "PUT", "PATCH" -> "Editó";
            case "DELETE" -> "Eliminó";
            default -> method;
        };
        String action = switch (method) {
            case "POST" -> id == null ? "CREAR" : "ACCION";
            case "PUT", "PATCH" -> "EDITAR";
            case "DELETE" -> "ELIMINAR";
            default -> "ACCION";
        };
        String article = entity.endsWith("a") || entity.endsWith("ón") || entity.equals("Unidad de medida") ? "la" : "el";
        String text = verb + " " + article + " " + entity.toLowerCase() + (id != null ? " #" + id : "")
                + (h.name() != null && !"DELETE".equals(method) ? " «" + h.name() + "»" : "");
        return new Described(action, entity, id, text);
    }
}
