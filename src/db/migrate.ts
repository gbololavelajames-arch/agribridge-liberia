import fs from 'fs';
import path from 'path';
import { getPool, getDb, isDatabaseConfigured, redactDatabaseUri, resetPool } from './index.ts';
import {
  commissionPolicies,
  counties,
  districts,
  localities,
  paymentProviderConfigs,
  roles,
  teamMembers,
} from './schema.ts';
import { LIBERIA_COUNTIES } from '../shared/liberiaData.ts';
import { eq, sql } from 'drizzle-orm';

export interface DbStatus {
  configured: boolean;
  connected: boolean;
  tablesCount: number;
  countiesCount: number;
  rolesCount: number;
  profilesCount: number;
  error?: string;
}

export async function runAdditiveMigrationsAndSeed(): Promise<DbStatus> {
  if (!isDatabaseConfigured()) {
    await resetPool();
    return {
      configured: false,
      connected: false,
      tablesCount: 0,
      countiesCount: 0,
      rolesCount: 0,
      profilesCount: 0,
      error: 'DATABASE_URL is not configured.',
    };
  }

  const pool = getPool();
  const db = getDb();
  if (!pool || !db) {
    return {
      configured: true,
      connected: false,
      tablesCount: 0,
      countiesCount: 0,
      rolesCount: 0,
      profilesCount: 0,
      error: 'Database connection is temporarily unavailable. Please retry in a moment.',
    };
  }

  try {
    // 1. Verify live Neon PostgreSQL connectivity
    await pool.query('SELECT 1 AS ok');

    // 2. Apply ONLY additive column/index migrations (preserves all 27 tables & existing rows)
    for (const fileName of [
      '0002_universal_profile_avatars.sql',
      '0003_p1_operational_workflows.sql',
      '0004_farmer_workspace_completion.sql',
      '0005_farmer_workspace_phase1_polish.sql',
      '0006_public_directory_prices_enquiries.sql',
      '0007_phase5_transactions_commissions_messaging.sql',
      '0008_leadership_team_profiles.sql',
    ]) {
      const migrationPath = path.resolve(process.cwd(), 'drizzle', fileName);
      if (fs.existsSync(migrationPath)) {
        const migrationSql = fs.readFileSync(migrationPath, 'utf8');
        await pool.query(migrationSql);
      }
    }

    // 3. Populate districts & localities ONLY if currently empty (never duplicate existing counties/roles)
    const [existingDistCount] = await db.select({ cnt: sql<number>`count(*)::int` }).from(districts);
    if ((existingDistCount?.cnt ?? 0) === 0) {
      const countyRows = await db.select().from(counties);
      const countyBySlug = new Map(countyRows.map((c) => [c.slug.toLowerCase(), c]));
      const countyByName = new Map(countyRows.map((c) => [c.name.toLowerCase(), c]));

      for (const countySeed of LIBERIA_COUNTIES) {
        const countyRow =
          countyBySlug.get(countySeed.slug.toLowerCase()) ??
          countyByName.get(countySeed.name.toLowerCase());
        if (!countyRow) continue;

        const districtMap = new Map<string, string>();
        for (const distName of countySeed.districts) {
          const [insertedDist] = await db
            .insert(districts)
            .values({
              countyId: countyRow.id,
              name: distName,
              isVerified: true,
            })
            .returning();
          if (insertedDist) {
            districtMap.set(distName.toLowerCase(), insertedDist.id);
          }
        }

        for (const loc of countySeed.localities) {
          const distId = districtMap.get(loc.district.toLowerCase());
          if (!distId) continue;
          await db.insert(localities).values({
            countyId: countyRow.id,
            districtId: distId,
            name: loc.name,
            localityType: loc.type,
          });
        }
      }
    }

    // 3b. Seed official leadership team placeholders if empty (never overwrite Admin edits)
    const [existingTeamCount] = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(teamMembers);
    if ((existingTeamCount?.cnt ?? 0) === 0) {
      await db.insert(teamMembers).values([
        {
          slug: 'lavela-james-gbolo',
          fullName: 'Lavela James Gbolo',
          roleTitle: 'Chief Executive Officer',
          department: 'Executive Leadership',
          bio: 'Provides executive leadership and national strategic direction for AgriBridge Liberia, advancing direct farmer-to-market linkages, transparent agricultural trade infrastructure, and digital supply chain coordination starting in Nimba and Bong counties and scaling across all 15 counties of Liberia.',
          displayOrder: 1,
          isActive: true,
        },
        {
          slug: 'sam-g-brown',
          fullName: 'Sam G Brown',
          roleTitle: 'Deputy Director',
          department: 'Operations & County Coordination',
          bio: 'Oversees regional operations, county stakeholder coordination, and farmer cooperative onboarding across Liberia, supporting reliable produce aggregation, storage coordination, and practical market access for smallholder producers and agribusiness partners.',
          displayOrder: 2,
          isActive: true,
        },
        {
          slug: 'vezele-p-wolobah',
          fullName: 'Vezele P. Wolobah',
          roleTitle: 'Adviser',
          department: 'Strategic Advisory',
          bio: "Provides strategic guidance on agricultural sector alignment, institutional partnerships, and transparent governance across Liberia's agricultural value chain, helping strengthen sustainable market opportunities for rural farming communities and buyers.",
          displayOrder: 3,
          isActive: true,
        },
      ]);
    }

    // 3c. Seed disabled Mobile Money provider readiness entries if empty (no secrets or active charges)
    const [existingProvidersCount] = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(paymentProviderConfigs);
    if ((existingProvidersCount?.cnt ?? 0) === 0) {
      await db.insert(paymentProviderConfigs).values([
        {
          providerCode: 'orange_money_liberia',
          displayName: 'Orange Money Liberia',
          mode: 'disabled',
          isEnabled: false,
          merchantName: 'AgriBridge Liberia Merchant Collection',
          merchantCode: '',
          instructions:
            'Direct buyer-to-farmer mobile money transfer is active via confirmed farmer numbers. Automated API collection remains disabled until official merchant onboarding.',
        },
        {
          providerCode: 'mtn_momo_liberia',
          displayName: 'MTN Mobile Money Liberia',
          mode: 'disabled',
          isEnabled: false,
          merchantName: 'AgriBridge Liberia Merchant Collection',
          merchantCode: '',
          instructions:
            'Direct buyer-to-farmer mobile money transfer is active via confirmed farmer numbers. Automated API collection remains disabled until official merchant onboarding.',
        },
      ]);
    }

    // 3d. Seed Official AgriBridge Free-Launch Policy (0% commission) if no non-test policies exist yet
    const [existingPoliciesCount] = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(commissionPolicies)
      .where(eq(commissionPolicies.isTest, false));
    if ((existingPoliciesCount?.cnt ?? 0) === 0) {
      await db.insert(commissionPolicies).values({
        name: 'AgriBridge Free-Launch Policy',
        ratePercent: '0.00',
        minCommissionUsd: '0.00',
        maxCommissionUsd: null,
        applicableTransactionTypes: ['produce_sale'],
        appliesToNewOnly: true,
        effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
        notes:
          'Official Free-Launch Policy: 0% marketplace commission during initial launch. Buyers pay farmers directly with zero platform fees or commission debt.',
        isActive: true,
        isTest: false,
        createdById: null,
      });
    }

    // 4. Verify live schema & record counts
    const tableResult = await pool.query(
      `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`
    );
    const [countiesCnt] = await db.select({ cnt: sql<number>`count(*)::int` }).from(counties);
    const [rolesCnt] = await db.select({ cnt: sql<number>`count(*)::int` }).from(roles);
    const profilesResult = await pool.query(`SELECT COUNT(*)::int AS cnt FROM profiles`);

    return {
      configured: true,
      connected: true,
      tablesCount: tableResult.rows[0]?.cnt ?? 0,
      countiesCount: countiesCnt?.cnt ?? 0,
      rolesCount: rolesCnt?.cnt ?? 0,
      profilesCount: profilesResult.rows[0]?.cnt ?? 0,
    };
  } catch (err: unknown) {
    const rawMessage = err instanceof Error ? err.message : 'Unknown database error';
    console.error(
      '[DB Migrate] Error verifying/migrating Neon PostgreSQL:',
      redactDatabaseUri(rawMessage)
    );
    await resetPool();
    return {
      configured: true,
      connected: false,
      tablesCount: 0,
      countiesCount: 0,
      rolesCount: 0,
      profilesCount: 0,
      error: 'The platform database is temporarily unreachable. Please verify configuration or retry in a moment.',
    };
  }
}
