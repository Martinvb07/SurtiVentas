-- Etapa 2: cobro en ruta, cierre de caja y prueba de entrega.

-- Wallet methods used in Colombia, collected by the driver at the door.
ALTER TABLE payment DROP CHECK chk_payment_method;
ALTER TABLE payment ADD CONSTRAINT chk_payment_method
    CHECK (method IN ('EFECTIVO', 'NEQUI', 'DAVIPLATA', 'TRANSFERENCIA', 'TARJETA', 'OTRO'));

-- Daily cash close of a driver: what they collected on the road, per method,
-- and what they hand over at the office (declared vs expected cash).
CREATE TABLE cash_close (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    driver_id       BIGINT         NOT NULL,
    close_date      DATE           NOT NULL,
    payments_count  INT            NOT NULL,
    cash_total      DECIMAL(14, 2) NOT NULL,
    digital_total   DECIMAL(14, 2) NOT NULL,
    total           DECIMAL(14, 2) NOT NULL,
    declared_cash   DECIMAL(14, 2) NOT NULL,
    difference      DECIMAL(14, 2) NOT NULL,
    note            VARCHAR(500)   NULL,
    status          VARCHAR(20)    NOT NULL DEFAULT 'PENDIENTE',
    received_by     BIGINT         NULL,
    received_at     DATETIME       NULL,
    received_note   VARCHAR(500)   NULL,
    created_at      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_cash_close_status CHECK (status IN ('PENDIENTE', 'RECIBIDO')),
    CONSTRAINT fk_cash_close_driver FOREIGN KEY (driver_id) REFERENCES users (id),
    CONSTRAINT fk_cash_close_received_by FOREIGN KEY (received_by) REFERENCES users (id),
    INDEX idx_cash_close_date (close_date)
) ENGINE = InnoDB;

-- A payment taken on the road belongs to the driver's close once it is done.
ALTER TABLE payment ADD COLUMN cash_close_id BIGINT NULL;
ALTER TABLE payment ADD CONSTRAINT fk_payment_cash_close FOREIGN KEY (cash_close_id) REFERENCES cash_close (id);

-- Proof of delivery: who received it, a photo, a signature and where it happened.
CREATE TABLE delivery_proof (
    id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
    order_id            BIGINT         NOT NULL,
    received_by_name    VARCHAR(120)   NULL,
    photo               LONGBLOB       NULL,
    photo_content_type  VARCHAR(100)   NULL,
    signature           LONGBLOB       NULL,
    latitude            DECIMAL(10, 7) NULL,
    longitude           DECIMAL(10, 7) NULL,
    accuracy_meters     INT            NULL,
    note                VARCHAR(500)   NULL,
    delivered_by        BIGINT         NOT NULL,
    created_at          DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_delivery_proof_order UNIQUE (order_id),
    CONSTRAINT fk_delivery_proof_order FOREIGN KEY (order_id) REFERENCES orders (id),
    CONSTRAINT fk_delivery_proof_driver FOREIGN KEY (delivered_by) REFERENCES users (id)
) ENGINE = InnoDB;
