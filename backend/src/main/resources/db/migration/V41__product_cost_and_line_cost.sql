-- Average unit cost of each product (weighted on every goods entry) and the
-- cost snapshot of each sold line, so margins don't move when costs change later.
ALTER TABLE product ADD COLUMN cost DECIMAL(14, 2) NULL AFTER price;
ALTER TABLE order_line ADD COLUMN unit_cost DECIMAL(14, 2) NULL;

-- Start from the cheapest known supplier cost.
UPDATE product p
JOIN (SELECT product_id, MIN(cost) AS cost FROM supplier_product GROUP BY product_id) sp
  ON sp.product_id = p.id
SET p.cost = sp.cost;

-- Lines already sold take the product's current cost.
UPDATE order_line l
JOIN product p ON p.id = l.product_id
SET l.unit_cost = p.cost
WHERE p.cost IS NOT NULL;
