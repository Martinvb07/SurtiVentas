-- Etapa 5: bodega — código de barras, lotes FEFO, conteo físico y lotes en OC.

ALTER TABLE product ADD COLUMN barcode VARCHAR(64) NULL AFTER sku;
CREATE UNIQUE INDEX uk_product_barcode ON product (barcode);

-- Cantidad con la que entró el lote (quantity pasa a ser lo que queda).
ALTER TABLE product_batch ADD COLUMN received_quantity INT NOT NULL DEFAULT 0 AFTER quantity;
UPDATE product_batch SET received_quantity = quantity;
CREATE INDEX idx_batch_product_expiry ON product_batch (product_id, expiration_date);

-- Lote y vencimiento que se registran al ingresar la OC a inventario.
ALTER TABLE purchase_order_line
    ADD COLUMN batch_number VARCHAR(60) NULL,
    ADD COLUMN expiration_date DATE NULL;

CREATE TABLE inventory_count (
    id            BIGINT AUTO_INCREMENT PRIMARY KEY,
    count_number  VARCHAR(30)  NOT NULL UNIQUE,
    status        VARCHAR(20)  NOT NULL,
    scope         VARCHAR(120) NOT NULL,
    category_id   BIGINT       NULL,
    note          VARCHAR(255) NULL,
    created_by    BIGINT       NOT NULL,
    closed_by     BIGINT       NULL,
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    closed_at     TIMESTAMP    NULL,
    CONSTRAINT fk_count_category FOREIGN KEY (category_id) REFERENCES category (id),
    CONSTRAINT fk_count_created_by FOREIGN KEY (created_by) REFERENCES users (id),
    CONSTRAINT fk_count_closed_by FOREIGN KEY (closed_by) REFERENCES users (id)
);

CREATE TABLE inventory_count_line (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    count_id    BIGINT        NOT NULL,
    product_id  BIGINT        NOT NULL,
    expected    INT           NOT NULL,
    counted     INT           NULL,
    unit_price  DECIMAL(14,2) NOT NULL,
    counted_at  TIMESTAMP     NULL,
    CONSTRAINT fk_count_line_count FOREIGN KEY (count_id) REFERENCES inventory_count (id) ON DELETE CASCADE,
    CONSTRAINT fk_count_line_product FOREIGN KEY (product_id) REFERENCES product (id),
    CONSTRAINT uk_count_line UNIQUE (count_id, product_id)
);
