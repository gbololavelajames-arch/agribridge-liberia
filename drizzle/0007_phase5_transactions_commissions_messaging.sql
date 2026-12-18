-- Phase 5: Marketplace Transactions, Quotations, Direct Payments, Commission Accounting,
-- AgriBridge Messages, Receipts, Analytics Events, and Mobile Money Provider Readiness.
-- Strictly ADDITIVE migration: preserves all existing 31 tables and all live records.

-- 1. Profiles: separate confirmed Mobile Money payout details (never store PINs)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS momo_provider varchar NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS momo_number varchar NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS momo_account_name varchar NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS momo_instructions text NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS momo_verified boolean NOT NULL DEFAULT false;

-- 2. Offers (Buyer-to-Farmer Quotations & Counter-offers): additive columns
ALTER TABLE offers ADD COLUMN IF NOT EXISTS reference_code varchar NOT NULL DEFAULT '';
ALTER TABLE offers ADD COLUMN IF NOT EXISTS unit varchar NOT NULL DEFAULT 'kg';
ALTER TABLE offers ADD COLUMN IF NOT EXISTS delivery_county_id uuid REFERENCES counties(id);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS delivery_district_id uuid REFERENCES districts(id);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS delivery_locality_id uuid REFERENCES localities(id);
ALTER TABLE offers ADD COLUMN IF NOT EXISTS delivery_address varchar NOT NULL DEFAULT '';
ALTER TABLE offers ADD COLUMN IF NOT EXISTS preferred_delivery_date varchar NOT NULL DEFAULT '';
ALTER TABLE offers ADD COLUMN IF NOT EXISTS converted_order_id uuid;
ALTER TABLE offers ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS offers_converted_order_unique_idx
  ON offers (converted_order_id)
  WHERE converted_order_id IS NOT NULL;

-- 3. Orders: additive lifecycle, quotation link, commission status, and immutable status history
ALTER TABLE orders ADD COLUMN IF NOT EXISTS quotation_id uuid;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS agreed_delivery_date varchar NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS commission_status varchar NOT NULL DEFAULT 'not_yet_due';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS status_history jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_confirmed_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS completed_at timestamptz;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_reason text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS orders_quotation_id_unique_idx
  ON orders (quotation_id)
  WHERE quotation_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_offer_id_unique_idx
  ON orders (offer_id)
  WHERE offer_id IS NOT NULL;

-- 4. Payments: direct buyer-to-farmer payment reporting & confirmation (never auto-verified)
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_type varchar NOT NULL DEFAULT 'direct_produce';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS transaction_reference varchar NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_date varchar NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS recipient_name varchar NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS recipient_number varchar NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS evidence_data text;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS evidence_mime varchar;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS reported_by_id uuid REFERENCES profiles(id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS reported_at timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS confirmed_by_id uuid REFERENCES profiles(id);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS confirmed_at timestamptz;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS disputed_reason text NOT NULL DEFAULT '';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

-- 5. Notifications: deep-linking & duplicate prevention
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link_type varchar NOT NULL DEFAULT '';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link_id varchar NOT NULL DEFAULT '';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link_section varchar NOT NULL DEFAULT '';
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS dedupe_key varchar;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_dedupe_key_unique_idx
  ON notifications (dedupe_key)
  WHERE dedupe_key IS NOT NULL;

-- 6. Commission Policies (Super Admin configurable; never hardcoded arbitrary percentages)
CREATE TABLE IF NOT EXISTS commission_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar NOT NULL,
  rate_percent numeric NOT NULL,
  min_commission_usd numeric NOT NULL DEFAULT '0',
  max_commission_usd numeric,
  applicable_transaction_types jsonb NOT NULL DEFAULT '["produce_sale"]'::jsonb,
  applies_to_new_only boolean NOT NULL DEFAULT true,
  effective_from timestamptz NOT NULL DEFAULT now(),
  notes text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT false,
  is_test boolean NOT NULL DEFAULT false,
  created_by_id uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Commissions Ledger (1 commission record max per order)
CREATE TABLE IF NOT EXISTS commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  commission_code varchar NOT NULL UNIQUE,
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id),
  buyer_id uuid NOT NULL REFERENCES profiles(id),
  farmer_id uuid NOT NULL REFERENCES profiles(id),
  policy_id uuid REFERENCES commission_policies(id),
  gross_order_value numeric NOT NULL,
  rate_percent numeric NOT NULL,
  commission_amount numeric NOT NULL,
  calculation_basis text NOT NULL DEFAULT '',
  currency varchar NOT NULL DEFAULT 'USD',
  status varchar NOT NULL DEFAULT 'not_yet_due',
  merchant_payment_method varchar NOT NULL DEFAULT '',
  merchant_account_ref varchar NOT NULL DEFAULT '',
  transaction_reference varchar NOT NULL DEFAULT '',
  payment_date varchar NOT NULL DEFAULT '',
  evidence_data text,
  evidence_mime varchar,
  reported_at timestamptz,
  confirmed_by_id uuid REFERENCES profiles(id),
  confirmed_at timestamptz,
  notes text NOT NULL DEFAULT '',
  history_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_test boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Official Receipts (Direct Payment, Commission Payment, Completed Order)
CREATE TABLE IF NOT EXISTS receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number varchar NOT NULL UNIQUE,
  receipt_type varchar NOT NULL,
  order_id uuid REFERENCES orders(id),
  payment_id uuid REFERENCES payments(id),
  commission_id uuid REFERENCES commissions(id),
  payer_id uuid NOT NULL REFERENCES profiles(id),
  payee_id uuid NOT NULL REFERENCES profiles(id),
  amount numeric NOT NULL,
  currency varchar NOT NULL DEFAULT 'USD',
  payment_method varchar NOT NULL DEFAULT '',
  transaction_reference varchar NOT NULL DEFAULT '',
  payment_date varchar NOT NULL DEFAULT '',
  verification_status varchar NOT NULL,
  description text NOT NULL DEFAULT '',
  snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  issued_by_id uuid REFERENCES profiles(id),
  is_test boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS receipts_order_type_unique_idx
  ON receipts (order_id, receipt_type)
  WHERE order_id IS NOT NULL;

-- 9. AgriBridge Messages (Transaction-Scoped Conversations & Messages)
CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  context_type varchar NOT NULL,
  context_id uuid NOT NULL,
  participant_a_id uuid NOT NULL REFERENCES profiles(id),
  participant_b_id uuid NOT NULL REFERENCES profiles(id),
  subject varchar NOT NULL DEFAULT '',
  last_message_at timestamptz NOT NULL DEFAULT now(),
  is_test boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT conversations_unique_context_pair UNIQUE (context_type, context_id, participant_a_id, participant_b_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  sender_id uuid NOT NULL REFERENCES profiles(id),
  recipient_id uuid NOT NULL REFERENCES profiles(id),
  body text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  reported_by_id uuid REFERENCES profiles(id),
  report_reason text NOT NULL DEFAULT '',
  moderation_status varchar NOT NULL DEFAULT 'clean',
  moderated_by_id uuid REFERENCES profiles(id),
  moderation_notes text NOT NULL DEFAULT '',
  is_test boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
  ON messages (conversation_id, created_at);

-- 10. Real Marketplace Analytics Events (Listing Views, etc.)
CREATE TABLE IF NOT EXISTS analytics_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type varchar NOT NULL,
  listing_id uuid REFERENCES listings(id),
  actor_id uuid REFERENCES profiles(id),
  county_id uuid REFERENCES counties(id),
  is_test boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS analytics_events_listing_type_idx
  ON analytics_events (event_type, listing_id, created_at);

-- 11. Mobile Money Provider Readiness Config (Non-secret merchant metadata & mode)
CREATE TABLE IF NOT EXISTS payment_provider_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code varchar NOT NULL UNIQUE,
  display_name varchar NOT NULL,
  mode varchar NOT NULL DEFAULT 'disabled',
  is_enabled boolean NOT NULL DEFAULT false,
  merchant_name varchar NOT NULL DEFAULT '',
  merchant_code varchar NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  updated_by_id uuid REFERENCES profiles(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
