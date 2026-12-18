-- Official Leadership Team enhancements (strictly additive — preserves all existing rows & portraits)
ALTER TABLE team_members
  ADD COLUMN IF NOT EXISTS department varchar NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS public_email varchar NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS public_phone varchar NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS contact_url varchar NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS show_email boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_phone boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_contact_url boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE UNIQUE INDEX IF NOT EXISTS team_members_slug_idx ON team_members (slug);

-- Upgrade initial placeholder seed bios once (never overwrites custom Super Admin edits or portraits)
UPDATE team_members
SET
  department = CASE WHEN department = '' THEN 'Executive Leadership' ELSE department END,
  bio = 'Provides executive leadership and national strategic direction for AgriBridge Liberia, advancing direct farmer-to-market linkages, transparent agricultural trade infrastructure, and digital supply chain coordination starting in Nimba and Bong counties and scaling across all 15 counties of Liberia.',
  updated_at = now()
WHERE slug = 'lavela-james-gbolo'
  AND bio = 'Leads AgriBridge Liberia’s national agricultural supply chain strategy, county network expansion, and digital trade infrastructure.';

UPDATE team_members
SET
  department = CASE WHEN department = '' THEN 'Operations & County Coordination' ELSE department END,
  bio = 'Oversees regional operations, county stakeholder coordination, and farmer cooperative onboarding across Liberia, supporting reliable produce aggregation, storage coordination, and practical market access for smallholder producers and agribusiness partners.',
  updated_at = now()
WHERE slug = 'sam-g-brown'
  AND bio = 'Coordinates regional county operations, farmer cooperative engagement, and agricultural market linkages across Liberia.';

UPDATE team_members
SET
  department = CASE WHEN department = '' THEN 'Strategic Advisory' ELSE department END,
  bio = 'Provides strategic guidance on agricultural sector alignment, institutional partnerships, and transparent governance across Liberia''s agricultural value chain, helping strengthen sustainable market opportunities for rural farming communities and buyers.',
  updated_at = now()
WHERE slug = 'vezele-p-wolobah'
  AND bio = 'Provides strategic advisory on agricultural development, institutional partnerships, and supply chain governance.';
