-- Store catalog (portal) with the salesperson kept in the loop.
--
-- * customer.seller_id: the salesperson who owns the relationship with a store.
-- * orders.origin: VISITA (taken by the seller) or PORTAL (placed by the store
--   itself from the catalog). Commissions use a different rate per origin.
-- * orders.seller_id: the salesperson credited with the sale. For VISITA orders
--   it is the creator; for PORTAL orders it is the store's assigned seller.
-- * POR_CONFIRMAR: a portal order waiting for its seller to review/confirm it
--   before it enters the normal flow (CREADO -> FACTURADO -> ...).
-- * sales_goal.portal_commission_rate: % paid on PORTAL sales.

ALTER TABLE customer ADD COLUMN seller_id BIGINT NULL;
ALTER TABLE customer ADD CONSTRAINT fk_customer_seller FOREIGN KEY (seller_id) REFERENCES users (id);
CREATE INDEX idx_customer_seller ON customer (seller_id);

ALTER TABLE orders ADD COLUMN origin VARCHAR(10) NOT NULL DEFAULT 'VISITA';
ALTER TABLE orders ADD COLUMN seller_id BIGINT NULL;
ALTER TABLE orders ADD CONSTRAINT fk_orders_seller FOREIGN KEY (seller_id) REFERENCES users (id);
ALTER TABLE orders ADD CONSTRAINT chk_orders_origin CHECK (origin IN ('VISITA', 'PORTAL'));
CREATE INDEX idx_orders_seller_created ON orders (seller_id, created_at);

-- Existing orders: those created by a store account are portal orders; every
-- other order is credited to whoever took it (as commissions did until now).
UPDATE orders o JOIN users u ON u.id = o.created_by
SET o.origin = CASE WHEN u.role = 'COMPRADOR' THEN 'PORTAL' ELSE 'VISITA' END,
    o.seller_id = CASE WHEN u.role = 'COMPRADOR' THEN NULL ELSE o.created_by END;

-- Pre-assign each store to the seller who sold to it the most so far.
UPDATE customer c
JOIN (
    SELECT customer_id, seller_id
    FROM (
        SELECT o.customer_id, o.seller_id,
               ROW_NUMBER() OVER (PARTITION BY o.customer_id ORDER BY COUNT(*) DESC, MAX(o.created_at) DESC) AS rn
        FROM orders o JOIN users u ON u.id = o.seller_id
        WHERE u.role = 'VENDEDOR'
        GROUP BY o.customer_id, o.seller_id
    ) ranked
    WHERE rn = 1
) best ON best.customer_id = c.id
SET c.seller_id = best.seller_id;

ALTER TABLE orders DROP CHECK chk_orders_status;
ALTER TABLE orders ADD CONSTRAINT chk_orders_status CHECK (status IN (
    'POR_CONFIRMAR', 'CREADO', 'PENDIENTE_APROBACION', 'APROBADO', 'EN_ALISTAMIENTO', 'ALISTADO',
    'ASIGNADO_RUTA', 'ENTREGADO', 'NOVEDAD', 'FACTURADO', 'PAGADO',
    'CARTERA_PENDIENTE', 'CANCELADO'
));

ALTER TABLE sales_goal ADD COLUMN portal_commission_rate DECIMAL(5, 2) NOT NULL DEFAULT 0;
