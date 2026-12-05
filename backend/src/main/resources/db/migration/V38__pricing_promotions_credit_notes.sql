-- Etapa 4: special prices per store, promotions and returns (credit notes).
--
-- * customer_price: a negotiated unit price for one store and one product.
-- * promotion: VOLUMEN (buy at least N units of a product -> X% off that line)
--   or COMBO (a set of products sold together at a fixed price).
-- * order_line keeps the list price and why the price changed; orders keep the
--   combo discount, so the invoice always shows what the store saw.
-- * credit_note: goods returned against an invoice. It lowers the invoice
--   balance (invoice.credited_amount) and can put the goods back in stock.

CREATE TABLE customer_price (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    customer_id BIGINT         NOT NULL,
    product_id  BIGINT         NOT NULL,
    price       DECIMAL(14, 2) NOT NULL,
    updated_by  BIGINT         NOT NULL,
    updated_at  DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT uk_customer_price UNIQUE (customer_id, product_id),
    CONSTRAINT fk_customer_price_customer FOREIGN KEY (customer_id) REFERENCES customer (id),
    CONSTRAINT fk_customer_price_product FOREIGN KEY (product_id) REFERENCES product (id),
    CONSTRAINT fk_customer_price_user FOREIGN KEY (updated_by) REFERENCES users (id),
    CONSTRAINT chk_customer_price_positive CHECK (price > 0)
);

CREATE TABLE promotion (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    name             VARCHAR(120)   NOT NULL,
    type             VARCHAR(10)    NOT NULL,
    product_id       BIGINT         NULL,
    min_quantity     INT            NULL,
    discount_percent DECIMAL(5, 2)  NULL,
    combo_price      DECIMAL(14, 2) NULL,
    starts_on        DATE           NULL,
    ends_on          DATE           NULL,
    active           BOOLEAN        NOT NULL DEFAULT TRUE,
    created_by       BIGINT         NOT NULL,
    created_at       DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_promotion_product FOREIGN KEY (product_id) REFERENCES product (id),
    CONSTRAINT fk_promotion_user FOREIGN KEY (created_by) REFERENCES users (id),
    CONSTRAINT chk_promotion_type CHECK (type IN ('VOLUMEN', 'COMBO'))
);

CREATE TABLE promotion_item (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    promotion_id BIGINT NOT NULL,
    product_id   BIGINT NOT NULL,
    quantity     INT    NOT NULL,
    CONSTRAINT fk_promotion_item_promotion FOREIGN KEY (promotion_id) REFERENCES promotion (id) ON DELETE CASCADE,
    CONSTRAINT fk_promotion_item_product FOREIGN KEY (product_id) REFERENCES product (id),
    CONSTRAINT chk_promotion_item_qty CHECK (quantity > 0)
);

ALTER TABLE order_line
    ADD COLUMN list_price DECIMAL(14, 2) NULL,
    ADD COLUMN price_note VARCHAR(160) NULL;
UPDATE order_line SET list_price = unit_price;

ALTER TABLE orders
    ADD COLUMN discount_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
    ADD COLUMN discount_note VARCHAR(255) NULL;

ALTER TABLE invoice ADD COLUMN credited_amount DECIMAL(14, 2) NOT NULL DEFAULT 0;

CREATE TABLE credit_note (
    id             BIGINT AUTO_INCREMENT PRIMARY KEY,
    note_number    VARCHAR(30)    NOT NULL,
    invoice_id     BIGINT         NOT NULL,
    customer_id    BIGINT         NOT NULL,
    reason         VARCHAR(255)   NOT NULL,
    total_amount   DECIMAL(14, 2) NOT NULL,
    applied_amount DECIMAL(14, 2) NOT NULL,
    refund_amount  DECIMAL(14, 2) NOT NULL,
    created_by     BIGINT         NOT NULL,
    created_at     DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_credit_note_number UNIQUE (note_number),
    CONSTRAINT fk_credit_note_invoice FOREIGN KEY (invoice_id) REFERENCES invoice (id),
    CONSTRAINT fk_credit_note_customer FOREIGN KEY (customer_id) REFERENCES customer (id),
    CONSTRAINT fk_credit_note_user FOREIGN KEY (created_by) REFERENCES users (id)
);
CREATE INDEX idx_credit_note_invoice ON credit_note (invoice_id);

CREATE TABLE credit_note_line (
    id             BIGINT AUTO_INCREMENT PRIMARY KEY,
    credit_note_id BIGINT         NOT NULL,
    product_id     BIGINT         NOT NULL,
    quantity       INT            NOT NULL,
    unit_price     DECIMAL(14, 2) NOT NULL,
    subtotal       DECIMAL(14, 2) NOT NULL,
    restocked      BOOLEAN        NOT NULL,
    CONSTRAINT fk_credit_note_line_note FOREIGN KEY (credit_note_id) REFERENCES credit_note (id) ON DELETE CASCADE,
    CONSTRAINT fk_credit_note_line_product FOREIGN KEY (product_id) REFERENCES product (id),
    CONSTRAINT chk_credit_note_line_qty CHECK (quantity > 0)
);
