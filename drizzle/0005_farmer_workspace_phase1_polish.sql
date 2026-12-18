-- Additive Migration 0005: Phase 1 Farmer Workspace Complete Polish
-- Adds farm photos & activity logs, crop planted qty/acreage/condition, offer negotiation history, and transport quotations.

ALTER TABLE farms
  ADD COLUMN IF NOT EXISTS farm_photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS activity_logs jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE farm_crops
  ADD COLUMN IF NOT EXISTS planted_quantity numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS planted_acreage numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS crop_condition varchar NOT NULL DEFAULT 'Healthy';

ALTER TABLE offers
  ADD COLUMN IF NOT EXISTS negotiation_history jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE transport_jobs
  ADD COLUMN IF NOT EXISTS quotations jsonb NOT NULL DEFAULT '[]'::jsonb;
