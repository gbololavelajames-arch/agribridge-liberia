-- Phase 2 Redesign: Public Business Categories, Market Price Intelligence, Contact Enquiries & Leadership Team
-- Strictly additive migration preserving all existing tables and records.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS business_category varchar NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS market_price_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_name varchar NOT NULL,
  category_slug varchar NOT NULL DEFAULT 'grains-cereals',
  county_id uuid REFERENCES counties(id),
  market_location varchar NOT NULL DEFAULT '',
  price_per_unit numeric NOT NULL,
  unit varchar NOT NULL DEFAULT 'kg',
  currency varchar NOT NULL DEFAULT 'USD',
  observation_date varchar NOT NULL,
  source_name varchar NOT NULL DEFAULT '',
  verification_status varchar NOT NULL DEFAULT 'submitted',
  notes text NOT NULL DEFAULT '',
  submitted_by_id uuid REFERENCES profiles(id),
  verified_by_id uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_market_prices_county ON market_price_observations(county_id);
CREATE INDEX IF NOT EXISTS idx_market_prices_category ON market_price_observations(category_slug);
CREATE INDEX IF NOT EXISTS idx_market_prices_date ON market_price_observations(observation_date);

CREATE TABLE IF NOT EXISTS contact_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name varchar NOT NULL,
  email varchar NOT NULL,
  phone varchar NOT NULL DEFAULT '',
  category varchar NOT NULL DEFAULT 'Platform Coordination',
  subject varchar NOT NULL,
  message text NOT NULL,
  status varchar NOT NULL DEFAULT 'open',
  reviewed_by_id uuid REFERENCES profiles(id),
  admin_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_enquiries_status ON contact_enquiries(status);

CREATE TABLE IF NOT EXISTS team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug varchar NOT NULL UNIQUE,
  full_name varchar NOT NULL,
  role_title varchar NOT NULL,
  bio text NOT NULL DEFAULT '',
  photo_data text,
  photo_mime varchar(64),
  photo_updated_at timestamptz,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_team_members_order ON team_members(display_order);
