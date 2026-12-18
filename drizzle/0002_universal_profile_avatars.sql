-- Additive, non-destructive migration for Universal User Profiles & Profile Pictures
-- Preserves all 27 existing tables, foreign keys, constraints, and seeded county/role records.

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_data TEXT;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_mime VARCHAR(64);
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS organization_name VARCHAR(255) NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT '';
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_profiles_county ON profiles(county_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_approvals_user ON user_approvals(user_id);
CREATE INDEX IF NOT EXISTS idx_listings_county_status ON listings(county_id, status);
