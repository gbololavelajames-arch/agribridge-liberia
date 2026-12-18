import { eq } from 'drizzle-orm';
import { counties, districts, localities } from '../db/schema.ts';
import type { getDb } from '../db/index.ts';

type DbClient = NonNullable<ReturnType<typeof getDb>>;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_REGEX.test(v);
}

export interface GeoValidationResult {
  valid: boolean;
  error?: string;
  countyId: string | null;
  districtId: string | null;
  localityId: string | null;
  countyName: string;
  districtName: string;
  communityName: string;
}

/**
 * Strict server-side geographic hierarchy verification (Phase 10):
 * - If countyId is supplied, it must exist in `counties`.
 * - If districtId is supplied, countyId must be present and district.countyId === countyId.
 * - If localityId is supplied, countyId & districtId must match locality.countyId & locality.districtId.
 */
export async function validateGeographicHierarchy(
  db: DbClient,
  input: { countyId?: unknown; districtId?: unknown; localityId?: unknown },
  options?: { requireCounty?: boolean }
): Promise<GeoValidationResult> {
  const rawCounty = input.countyId;
  const rawDistrict = input.districtId;
  const rawLocality = input.localityId;

  const hasCounty = rawCounty !== undefined && rawCounty !== null && rawCounty !== '';
  const hasDistrict = rawDistrict !== undefined && rawDistrict !== null && rawDistrict !== '';
  const hasLocality = rawLocality !== undefined && rawLocality !== null && rawLocality !== '';

  if (options?.requireCounty && !hasCounty) {
    return {
      valid: false,
      error: 'A valid Liberian county selection is required.',
      countyId: null,
      districtId: null,
      localityId: null,
      countyName: '',
      districtName: '',
      communityName: '',
    };
  }

  let validCountyId: string | null = null;
  let countyName = '';
  if (hasCounty) {
    if (!isValidUuid(rawCounty)) {
      return {
        valid: false,
        error: 'Invalid county ID format.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    const [countyRow] = await db
      .select()
      .from(counties)
      .where(eq(counties.id, rawCounty))
      .limit(1);
    if (!countyRow) {
      return {
        valid: false,
        error: 'Selected county does not exist.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    validCountyId = countyRow.id;
    countyName = countyRow.name;
  }

  let validDistrictId: string | null = null;
  let districtName = '';
  if (hasDistrict) {
    if (!validCountyId) {
      return {
        valid: false,
        error: 'Select a county before selecting a district.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    if (!isValidUuid(rawDistrict)) {
      return {
        valid: false,
        error: 'Invalid district ID format.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    const [districtRow] = await db
      .select()
      .from(districts)
      .where(eq(districts.id, rawDistrict))
      .limit(1);
    if (!districtRow || districtRow.countyId !== validCountyId) {
      return {
        valid: false,
        error: 'Selected district does not belong to the selected county.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    validDistrictId = districtRow.id;
    districtName = districtRow.name;
  }

  let validLocalityId: string | null = null;
  let communityName = '';
  if (hasLocality) {
    if (!validCountyId) {
      return {
        valid: false,
        error: 'Select a county and district before selecting a locality.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    if (!isValidUuid(rawLocality)) {
      return {
        valid: false,
        error: 'Invalid locality ID format.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    const [localityRow] = await db
      .select()
      .from(localities)
      .where(eq(localities.id, rawLocality))
      .limit(1);
    if (!localityRow || localityRow.countyId !== validCountyId) {
      return {
        valid: false,
        error: 'Selected locality does not belong to the selected county.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    if (!validDistrictId || localityRow.districtId !== validDistrictId) {
      return {
        valid: false,
        error: 'Selected locality does not belong to the selected district.',
        countyId: null,
        districtId: null,
        localityId: null,
        countyName: '',
        districtName: '',
        communityName: '',
      };
    }
    validLocalityId = localityRow.id;
    communityName = localityRow.name;
  }

  return {
    valid: true,
    countyId: validCountyId,
    districtId: validDistrictId,
    localityId: validLocalityId,
    countyName,
    districtName,
    communityName,
  };
}
