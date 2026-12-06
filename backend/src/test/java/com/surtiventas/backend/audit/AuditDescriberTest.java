package com.surtiventas.backend.audit;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class AuditDescriberTest {

    private final AuditService service = new AuditService(null, new ObjectMapper());

    private AuditDescriber.Described d(String method, String path, String body) {
        return AuditDescriber.describe(method, path, service.hintsOf(body));
    }

    @Test
    void transitionSaysTheTargetState() {
        var r = d("POST", "/api/orders/15/transition", "{\"targetStatus\":\"ENTREGADO\"}");
        assertThat(r.description()).isEqualTo("Cambió el estado del pedido #15 a ENTREGADO");
        assertThat(r.action()).isEqualTo("ESTADO");
        assertThat(r.entityId()).isEqualTo("15");
    }

    @Test
    void genericCreateAndEditNameTheRecord() {
        assertThat(d("POST", "/api/customers", "{\"storeName\":\"La Esquina\",\"phone\":\"310\"}").description())
                .isEqualTo("Creó la tienda «La Esquina»");
        assertThat(d("PUT", "/api/products/6", "{\"name\":\"Arroz Diana 500 g\"}").description())
                .isEqualTo("Editó el producto #6 «Arroz Diana 500 g»");
        assertThat(d("DELETE", "/api/suppliers/3", null).description()).isEqualTo("Eliminó el proveedor #3");
    }

    @Test
    void invoiceRefersToItsOrder() {
        assertThat(d("POST", "/api/invoices", "{\"orderId\":151,\"dueDate\":\"2027-01-05\"}").description())
                .isEqualTo("Generó la factura del pedido #151");
    }

    @Test
    void secretsAreMaskedInTheDetails() {
        String clean = service.sanitize("{\"email\":\"a@b.co\",\"password\":\"x\",\"photoBase64\":\"AAAA\"}");
        assertThat(clean).contains("a@b.co").doesNotContain("\"x\"").doesNotContain("AAAA");
    }
}
