-- Lots each invoiced line was taken from (FEFO), so the warehouse picks those.
ALTER TABLE order_line ADD COLUMN picked_lots VARCHAR(255) NULL;
