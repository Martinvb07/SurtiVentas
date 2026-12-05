-- Etapa 3: cartera — every reminder sent to a store (WhatsApp or email), so the
-- office can see who was already contacted and when.
CREATE TABLE collection_reminder (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    customer_id  BIGINT         NOT NULL,
    channel      VARCHAR(20)    NOT NULL,
    amount_due   DECIMAL(14, 2) NOT NULL,
    invoices     INT            NOT NULL,
    recipient    VARCHAR(150)   NULL,
    sent_by      BIGINT         NOT NULL,
    created_at   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_collection_reminder_channel CHECK (channel IN ('WHATSAPP', 'EMAIL')),
    CONSTRAINT fk_collection_reminder_customer FOREIGN KEY (customer_id) REFERENCES customer (id),
    CONSTRAINT fk_collection_reminder_user FOREIGN KEY (sent_by) REFERENCES users (id),
    INDEX idx_collection_reminder_customer (customer_id, created_at)
) ENGINE = InnoDB;
