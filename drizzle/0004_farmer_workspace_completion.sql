-- Additive migration 0004: Complete Farmer Workspace (Production, Harvest, Product Images, Offer Negotiation & Payment Links)
-- Preserves all 27 existing Neon PostgreSQL tables and existing data.

ALTER TABLE farm_crops
  ADD COLUMN IF NOT EXISTS production_date varchar NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS produced_quantity numeric NOT NULL DEFAULT '0',
  ADD COLUMN IF NOT EXISTS available_quantity numeric NOT NULL DEFAULT '0',
  ADD COLUMN IF NOT EXISTS sold_quantity numeric NOT NULL DEFAULT '0',
  ADD COLUMN IF NOT EXISTS harvest_date varchar NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS farm_location varchar NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS production_logs jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE listings
  ADD COLUMN IF NOT EXISTS farm_id uuid REFERENCES farms(id),
  ADD COLUMN IF NOT EXISTS farm_crop_id uuid REFERENCES farm_crops(id),
  ADD COLUMN IF NOT EXISTS product_images jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE offers
  ADD COLUMN IF NOT EXISTS counter_quantity numeric,
  ADD COLUMN IF NOT EXISTS counter_price_per_unit numeric,
  ADD COLUMN IF NOT EXISTS seller_response text NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_farm_crops_owner_id ON farm_crops(owner_id);
CREATE INDEX IF NOT EXISTS idx_farm_crops_farm_id ON farm_crops(farm_id);
CREATE INDEX IF NOT EXISTS idx_listings_farm_id ON listings(farm_id);
CREATE INDEX IF NOT EXISTS idx_offers_seller_id ON offers(seller_id);
CREATE INDEX IF NOT EXISTS idx_offers_buyer_id ON offers(buyer_id);
CREATE INDEX IF NOT EXISTS idx_offers_listing_id ON offers(listing_id);
CREATE INDEX IF NOT EXISTS idx_payments_payee_id ON payments(payee_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON payments(order_id);
