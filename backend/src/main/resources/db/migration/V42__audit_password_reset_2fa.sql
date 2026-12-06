-- Who did what: every change made through the API, logins and failed logins.
CREATE TABLE audit_log (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    created_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    user_id     BIGINT NULL,
    user_email  VARCHAR(150) NULL,
    user_name   VARCHAR(150) NULL,
    user_role   VARCHAR(30) NULL,
    action      VARCHAR(20) NOT NULL,
    entity      VARCHAR(60) NULL,
    entity_id   VARCHAR(40) NULL,
    description VARCHAR(300) NOT NULL,
    method      VARCHAR(10) NULL,
    path        VARCHAR(255) NULL,
    status      INT NULL,
    ip          VARCHAR(64) NULL,
    details     TEXT NULL,
    INDEX idx_audit_created (created_at),
    INDEX idx_audit_user (user_id, created_at),
    INDEX idx_audit_entity (entity, entity_id)
);

-- "Olvidé mi contraseña": single-use links, only the hash is stored.
CREATE TABLE password_reset_token (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT NOT NULL,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used_at    TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_prt_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Two-step verification with an authenticator app (TOTP).
ALTER TABLE users
    ADD COLUMN two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN two_factor_secret VARCHAR(64) NULL,
    ADD COLUMN two_factor_recovery VARCHAR(1000) NULL;
