-- Additive, non-destructive migration for Phase 2-9 AgriBridge Liberia operational workflows.
-- Preserves all 27 existing tables, foreign keys, and records.

ALTER TABLE supplier_products ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE supplier_orders ADD COLUMN IF NOT EXISTS buyer_id UUID REFERENCES profiles(id);
ALTER TABLE supplier_orders ADD COLUMN IF NOT EXISTS delivery_location VARCHAR NOT NULL DEFAULT '';
ALTER TABLE supplier_orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE orders ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

ALTER TABLE transport_jobs ADD COLUMN IF NOT EXISTS status_history JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE listings ADD COLUMN IF NOT EXISTS moderation_reason TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_supplier_orders_buyer ON supplier_orders(buyer_id);
CREATE INDEX IF NOT EXISTS idx_supplier_orders_supplier ON supplier_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_coop_members_coop ON cooperative_members(cooperative_id);
CREATE INDEX IF NOT EXISTS idx_farm_crops_farm ON farm_crops(farm_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_transporter ON vehicles(transporter_id);
