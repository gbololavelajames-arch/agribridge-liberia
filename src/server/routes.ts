import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getDb, isDatabaseConfigured, pingDatabase } from '../db/index.ts';
import type { DbStatus } from '../db/migrate.ts';
import {
  auditLogs,
  cooperatives,
  counties,
  districts,
  extensionRecords,
  farmCrops,
  farms,
  listings,
  localities,
  notifications,
  orders,
  payments,
  profiles,
  roles,
  supplierProducts,
  transportJobs,
  userApprovals,
  userRoles,
  warehouseMovements,
  warehouses,
} from '../db/schema.ts';
import { LIBERIA_COUNTIES, PLATFORM_ROLES, type RoleCode } from '../shared/liberiaData.ts';
import { and, desc, eq, sql } from 'drizzle-orm';
import {
  attachAuthUser,
  clearSessionCookie,
  csrfProtection,
  isJwtSecretConfigured,
  requireApprovedUser,
  requireAuth,
  requireRoles,
  resolveUserRoleAndApproval,
  setSessionCookie,
  signSessionToken,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import { buildAvatarUrl, validateAndExtractAvatar } from './avatarUtils.ts';
import { isValidUuid as isUuid, validateGeographicHierarchy } from './geoValidation.ts';
import { registerExtendedWorkspaceRoutes } from './extendedRoutes.ts';
import {
  registerFarmerWorkspaceRoutes,
  serializeFarmImages,
  serializeListingImages,
  type StoredListingImage,
} from './farmerRoutes.ts';
import { registerPublicWebsiteRoutes } from './publicRoutes.ts';
import { registerPhase5TransactionRoutes } from './transactionRoutes.ts';
import { appendOrderHistory, createLinkedNotification } from './transactionHelpers.ts';
import { commissions, receipts } from '../db/schema.ts';
import { inArray } from 'drizzle-orm';

function sanitizeProfileRow(
  row: typeof profiles.$inferSelect,
  roleCode: RoleCode,
  approvalStatus: string
) {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    roleCode,
    countyId: row.countyId,
    districtId: row.districtId,
    localityId: row.localityId,
    districtName: row.districtName,
    communityName: row.communityName,
    organizationName: row.organizationName,
    businessCategory: row.businessCategory,
    bio: row.bio,
    momoProvider: row.momoProvider ?? '',
    momoNumber: row.momoNumber ?? '',
    momoAccountName: row.momoAccountName ?? '',
    momoInstructions: row.momoInstructions ?? '',
    momoVerified: Boolean(row.momoVerified),
    avatarUrl: buildAvatarUrl(row.id, row.avatarUpdatedAt, Boolean(row.avatarData)),
    hasAvatar: Boolean(row.avatarData),
    approvalStatus,
    isActive: row.isActive,
    roleMetadata:
      row.roleMetadata && typeof row.roleMetadata === 'object'
        ? (row.roleMetadata as Record<string, unknown>)
        : {},
    createdAt: row.createdAt,
  };
}

async function logAudit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown>
) {
  const db = getDb();
  if (!db) return;
  try {
    await db.insert(auditLogs).values({
      actorId,
      action,
      targetType,
      targetId,
      metadata,
    });
  } catch (err) {
    console.error('[AuditLog] Write failed:', err instanceof Error ? err.message : err);
  }
}

export function createApiRouter(
  getDbStatus: () => DbStatus,
  refreshDbStatus?: () => Promise<DbStatus>
): Router {
  const router = Router();
  router.use(csrfProtection);
  router.use(attachAuthUser);

  async function buildHealthPayload(status: DbStatus) {
    const configured = isDatabaseConfigured();
    const liveConnected = configured ? await pingDatabase() : false;
    const db = getDb();
    let hasSuperAdmin = false;
    const adminSetupCodeRequired = Boolean(process.env.ADMIN_SETUP_CODE?.trim());

    if (db && liveConnected) {
      try {
        const [adminRow] = await db
          .select({ userId: userRoles.userId })
          .from(userRoles)
          .innerJoin(roles, eq(userRoles.roleId, roles.id))
          .where(and(eq(roles.code, 'super_admin'), eq(userRoles.isActive, true)))
          .limit(1);
        hasSuperAdmin = Boolean(adminRow);
      } catch {
        // ignore
      }
    }

    const jwtSecretConfigured = isJwtSecretConfigured();
    const safeError = !configured
      ? 'DATABASE_URL is not configured.'
      : !liveConnected
        ? 'The platform database is temporarily unreachable. Please retry in a moment.'
        : undefined;

    return {
      ok: true,
      databaseConfigured: configured,
      databaseConnected: liveConnected && status.connected,
      tablesCount: liveConnected ? status.tablesCount : 0,
      countiesCount: liveConnected ? status.countiesCount : 0,
      rolesCount: liveConnected ? status.rolesCount : 0,
      profilesCount: liveConnected ? status.profilesCount : 0,
      hasSuperAdmin,
      adminSetupCodeRequired,
      jwtSecretConfigured,
      error: safeError,
    };
  }

  router.get('/health', async (_req, res) => {
    let status = getDbStatus();
    if (isDatabaseConfigured() && !status.connected && refreshDbStatus) {
      status = await refreshDbStatus();
    }
    res.json(await buildHealthPayload(status));
  });

  router.post('/health/recheck', async (_req, res) => {
    const nextStatus = refreshDbStatus ? await refreshDbStatus() : getDbStatus();
    res.json(await buildHealthPayload(nextStatus));
  });

  router.get('/reference', async (_req, res) => {
    const db = getDb();
    if (!db || !getDbStatus().connected) {
      res.json({
        source: 'reference',
        counties: LIBERIA_COUNTIES.map((c, idx) => ({
          id: `ref-county-${idx}`,
          slug: c.slug,
          name: c.name,
          capital: c.capital,
          region: c.region,
          isInitialFocus: c.isInitialFocus,
        })),
        districts: [],
        localities: [],
        roles: PLATFORM_ROLES,
      });
      return;
    }

    const [countyRows, districtRows, localityRows, roleRows] = await Promise.all([
      db.select().from(counties).orderBy(counties.name),
      db.select().from(districts).orderBy(districts.name),
      db.select().from(localities).orderBy(localities.name),
      db.select().from(roles).orderBy(roles.name),
    ]);

    res.json({
      source: 'postgresql',
      counties: countyRows,
      districts: districtRows,
      localities: localityRows,
      roles: roleRows.map((r) => {
        const meta = PLATFORM_ROLES.find((m) => m.code === r.code);
        return {
          ...r,
          shortLabel: meta?.shortLabel ?? r.name,
          publicRegistrationAllowed:
            meta?.publicRegistrationAllowed ?? (r.code !== 'super_admin' && r.code !== 'county_admin'),
        };
      }),
    });
  });

  router.get('/marketplace', async (_req, res) => {
    const db = getDb();
    if (!db || !getDbStatus().connected) {
      res.json({ listings: [], supplies: [], advisories: [], cooperatives: [] });
      return;
    }

    const [
      listingRows,
      supplyRows,
      advisoryRows,
      coopRows,
      allProfiles,
      allUserRoles,
      allRoles,
      allApprovals,
      allCounties,
    ] = await Promise.all([
      db
        .select()
        .from(listings)
        .where(eq(listings.status, 'active'))
        .orderBy(desc(listings.createdAt)),
      db
        .select()
        .from(supplierProducts)
        .where(eq(supplierProducts.isActive, true))
        .orderBy(desc(supplierProducts.createdAt)),
      db
        .select()
        .from(extensionRecords)
        .where(eq(extensionRecords.status, 'published'))
        .orderBy(desc(extensionRecords.createdAt)),
      db.select().from(cooperatives).orderBy(desc(cooperatives.createdAt)),
      db.select().from(profiles).where(eq(profiles.isActive, true)),
      db.select().from(userRoles).where(eq(userRoles.isActive, true)),
      db.select().from(roles),
      db.select().from(userApprovals).orderBy(desc(userApprovals.submittedAt)),
      db.select().from(counties),
    ]);

    const roleById = new Map(allRoles.map((r) => [r.id, r.code]));
    const roleByUser = new Map(allUserRoles.map((ur) => [ur.userId, roleById.get(ur.roleId) ?? 'farmer']));

    const latestApprovalByUser = new Map<string, string>();
    for (const ap of allApprovals) {
      if (!latestApprovalByUser.has(ap.userId)) {
        latestApprovalByUser.set(ap.userId, ap.status);
      }
    }

    const approvedProfiles = allProfiles.filter(
      (p) => p.isActive && latestApprovalByUser.get(p.id) === 'approved'
    );
    const profileMap = new Map(approvedProfiles.map((p) => [p.id, p]));
    const approvedUserIds = new Set(approvedProfiles.map((p) => p.id));
    const countyMap = new Map(allCounties.map((c) => [c.id, c]));

    res.json({
      listings: listingRows
        .filter((l) => approvedUserIds.has(l.sellerId))
        .map((l) => {
          const seller = profileMap.get(l.sellerId);
          const county = countyMap.get(l.countyId);
          const { productImages: _rawImgs, ...rest } = l;
          const { images, primaryImageUrl } = serializeListingImages(l.id, l.productImages);
          return {
            ...rest,
            pickupLocation: [l.communityName, l.districtName].filter(Boolean).join(', '),
            images,
            primaryImageUrl,
            sellerName: seller?.fullName ?? 'Verified Grower',
            sellerOrg: seller?.organizationName ?? '',
            sellerRole: roleByUser.get(l.sellerId) ?? 'farmer',
            sellerAvatarUrl: seller
              ? buildAvatarUrl(seller.id, seller.avatarUpdatedAt, Boolean(seller.avatarData))
              : null,
            countyName: county?.name ?? 'Liberia',
          };
        }),
      supplies: supplyRows
        .filter((s) => approvedUserIds.has(s.supplierId))
        .map((s) => {
          const supplier = profileMap.get(s.supplierId);
          const county = supplier?.countyId ? countyMap.get(supplier.countyId) : null;
          return {
            ...s,
            supplierName: supplier?.fullName ?? 'Agri Supplier',
            supplierOrg: supplier?.organizationName ?? '',
            supplierAvatarUrl: supplier
              ? buildAvatarUrl(supplier.id, supplier.avatarUpdatedAt, Boolean(supplier.avatarData))
              : null,
            countyName: county?.name ?? 'Liberia',
          };
        }),
      advisories: advisoryRows
        .filter((a) => approvedUserIds.has(a.officerId))
        .map((a) => {
          const author = profileMap.get(a.officerId);
          const county = a.countyId ? countyMap.get(a.countyId) : null;
          return {
            ...a,
            authorName: author?.fullName ?? 'Extension Officer',
            authorOrg: author?.organizationName ?? '',
            authorAvatarUrl: author
              ? buildAvatarUrl(author.id, author.avatarUpdatedAt, Boolean(author.avatarData))
              : null,
            countyName: county?.name ?? 'All Counties',
          };
        }),
      cooperatives: coopRows
        .filter((c) => approvedUserIds.has(c.adminUserId))
        .map((c) => {
          const manager = profileMap.get(c.adminUserId);
          const county = c.countyId ? countyMap.get(c.countyId) : null;
          return {
            ...c,
            managerName: manager?.fullName ?? 'Cooperative Lead',
            managerAvatarUrl: manager
              ? buildAvatarUrl(manager.id, manager.avatarUpdatedAt, Boolean(manager.avatarData))
              : null,
            countyName: county?.name ?? 'Liberia',
          };
        }),
    });
  });

  // Universal Profile Picture Binary Route
  router.get('/profiles/:id/avatar', async (req, res) => {
    const db = getDb();
    if (!db) {
      res.status(404).end();
      return;
    }
    const id = req.params.id;
    if (!isUuid(id)) {
      res.status(400).end();
      return;
    }

    const [profile] = await db
      .select({ avatarData: profiles.avatarData, avatarMime: profiles.avatarMime })
      .from(profiles)
      .where(eq(profiles.id, id))
      .limit(1);

    if (!profile?.avatarData || !profile.avatarMime) {
      res.status(404).end();
      return;
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(profile.avatarMime)) {
      res.status(404).end();
      return;
    }

    const buffer = Buffer.from(profile.avatarData, 'base64');
    res.setHeader('Content-Type', profile.avatarMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buffer);
  });

  // Register (with optional Universal Profile Picture)
  router.post('/auth/register', async (req, res) => {
    const db = getDb();
    if (!db || !getDbStatus().connected) {
      res.status(503).json({ error: 'Neon PostgreSQL is not connected.' });
      return;
    }
    if (!isJwtSecretConfigured()) {
      res.status(503).json({
        error: 'JWT_SECRET (16+ characters) must be configured in environment secrets before creating sessions.',
      });
      return;
    }

    const {
      fullName,
      email,
      password,
      phone,
      roleCode,
      countyId,
      districtId,
      localityId,
      organizationName,
      businessCategory,
      bio,
      avatarDataUrl,
      farmName,
      mainCrops,
      farmSizeAcres,
      vehicleType,
      operatingCorridor,
      focusCommodities,
      supplyCategory,
    } = req.body ?? {};

    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    const PUBLIC_REGISTRATION_ROLES = new Set<RoleCode>([
      'farmer',
      'buyer',
      'transporter',
      'cooperative',
      'supplier',
    ]);
    const chosenRoleMeta = PLATFORM_ROLES.find((r) => r.code === roleCode);
    if (
      !chosenRoleMeta ||
      !chosenRoleMeta.publicRegistrationAllowed ||
      !PUBLIC_REGISTRATION_ROLES.has(chosenRoleMeta.code)
    ) {
      res.status(403).json({
        error:
          'This role cannot be registered publicly. Only Farmer, Buyer, Transport Provider, Cooperative, and Agricultural Supplier accounts are open for public signup.',
      });
      return;
    }

    let validatedAvatar: { base64Data: string; mimeType: string } | null = null;
    if (avatarDataUrl) {
      validatedAvatar = validateAndExtractAvatar(avatarDataUrl);
      if (!validatedAvatar) {
        res.status(400).json({
          error: 'Profile picture must be a valid JPG, PNG, or WebP image under 1.5 MB.',
        });
        return;
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [existing] = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const [roleRow] = await db
      .select()
      .from(roles)
      .where(eq(roles.code, chosenRoleMeta.code))
      .limit(1);

    if (!roleRow) {
      res.status(400).json({ error: 'Role definition not found in database.' });
      return;
    }

    const geo = await validateGeographicHierarchy(db, {
      countyId,
      districtId,
      localityId,
    });
    if (!geo.valid) {
      res.status(400).json({ error: geo.error || 'Invalid geographic hierarchy.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const resolvedOrgName =
      typeof organizationName === 'string' && organizationName.trim()
        ? organizationName.trim()
        : typeof farmName === 'string' && farmName.trim()
          ? farmName.trim()
          : '';
    const resolvedCategory =
      typeof businessCategory === 'string' && businessCategory.trim()
        ? businessCategory.trim()
        : typeof supplyCategory === 'string' && supplyCategory.trim()
          ? supplyCategory.trim()
          : '';
    const roleMetadata: Record<string, unknown> = {
      primaryRoleCode: roleRow.code,
      ...(typeof farmName === 'string' && farmName.trim() ? { farmName: farmName.trim() } : {}),
      ...(typeof mainCrops === 'string' && mainCrops.trim() ? { mainCrops: mainCrops.trim() } : {}),
      ...(farmSizeAcres !== undefined && String(farmSizeAcres).trim()
        ? { farmSizeAcres: String(farmSizeAcres).trim() }
        : {}),
      ...(typeof vehicleType === 'string' && vehicleType.trim()
        ? { vehicleType: vehicleType.trim() }
        : {}),
      ...(typeof operatingCorridor === 'string' && operatingCorridor.trim()
        ? { operatingCorridor: operatingCorridor.trim() }
        : {}),
      ...(typeof focusCommodities === 'string' && focusCommodities.trim()
        ? { focusCommodities: focusCommodities.trim() }
        : {}),
    };

    const approvalStatus = roleRow.requiresApproval ? 'pending' : 'approved';

    const created = await db.transaction(async (tx) => {
      const [insertedProfile] = await tx
        .insert(profiles)
        .values({
          fullName: fullName.trim(),
          email: normalizedEmail,
          phone: typeof phone === 'string' ? phone.trim() : '',
          passwordHash,
          countyId: geo.countyId,
          districtId: geo.districtId,
          localityId: geo.localityId,
          districtName: geo.districtName,
          communityName: geo.communityName,
          organizationName: resolvedOrgName,
          businessCategory: resolvedCategory,
          bio: typeof bio === 'string' ? bio.trim() : '',
          avatarData: validatedAvatar?.base64Data ?? null,
          avatarMime: validatedAvatar?.mimeType ?? null,
          avatarUpdatedAt: validatedAvatar ? new Date() : null,
          roleMetadata,
          isActive: true,
        })
        .returning();

      await tx.insert(userRoles).values({
        userId: insertedProfile.id,
        roleId: roleRow.id,
        isActive: true,
      });

      await tx.insert(userApprovals).values({
        userId: insertedProfile.id,
        status: approvalStatus,
        reviewNotes: '',
      });

      await tx.insert(notifications).values({
        userId: insertedProfile.id,
        title: 'Welcome to AgriBridge Liberia',
        body:
          approvalStatus === 'pending'
            ? `Your ${roleRow.name} registration has been submitted and is awaiting administrator verification before dashboard access.`
            : `Your ${roleRow.name} account is active.`,
        category: 'account',
      });

      await tx.insert(auditLogs).values({
        actorId: insertedProfile.id,
        action: 'USER_REGISTERED',
        targetType: 'profile',
        targetId: insertedProfile.id,
        metadata: {
          roleCode: roleRow.code,
          approvalStatus,
          countyId: geo.countyId,
          hasAvatar: Boolean(validatedAvatar),
        },
      });

      return insertedProfile;
    });

    const token = signSessionToken({ userId: created.id, roleCode: roleRow.code as RoleCode });
    setSessionCookie(req, res, token);

    res.status(201).json({
      token,
      requiresApproval: approvalStatus === 'pending',
      user: sanitizeProfileRow(created, roleRow.code as RoleCode, approvalStatus),
    });
  });

  // One-time Super Admin Claim / Bootstrap (strictly single-use & race-safe)
  router.post('/auth/bootstrap-admin', async (req, res) => {
    const db = getDb();
    if (!db || !getDbStatus().connected) {
      res.status(503).json({ error: 'Database not connected.' });
      return;
    }
    if (!isJwtSecretConfigured()) {
      res.status(503).json({
        error: 'JWT_SECRET (16+ characters) must be configured in environment secrets before claiming Super Admin.',
      });
      return;
    }

    const { fullName, email, password, setupCode, countyId, avatarDataUrl } = req.body ?? {};
    const configuredCode = process.env.ADMIN_SETUP_CODE?.trim();

    if (process.env.NODE_ENV === 'production' && !configuredCode) {
      res.status(503).json({
        error:
          'Super Admin bootstrap requires ADMIN_SETUP_CODE to be configured in shared/production environments.',
      });
      return;
    }

    if (configuredCode) {
      const provided = typeof setupCode === 'string' ? setupCode.trim() : '';
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(configuredCode, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid ADMIN_SETUP_CODE.' });
        return;
      }
    }

    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Full name is required.' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Valid email is required.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    let validatedAvatar: { base64Data: string; mimeType: string } | null = null;
    if (avatarDataUrl) {
      validatedAvatar = validateAndExtractAvatar(avatarDataUrl);
      if (!validatedAvatar) {
        res.status(400).json({ error: 'Invalid profile image.' });
        return;
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const passwordHash = await bcrypt.hash(password, 12);

    const outcome = await db.transaction(async (tx) => {
      // Advisory lock prevents concurrent race claims on initial bootstrap
      await tx.execute(sql`SELECT pg_advisory_xact_lock(90421001)`);

      const [existingAdmin] = await tx
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(and(eq(roles.code, 'super_admin'), eq(userRoles.isActive, true)))
        .limit(1);

      if (existingAdmin) {
        return {
          status: 403 as const,
          error:
            'Initial Super Administrator has already been initialized and cannot be reclaimed.',
        };
      }

      const [existingUser] = await tx
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.email, normalizedEmail))
        .limit(1);

      if (existingUser) {
        return { status: 409 as const, error: 'Email is already registered.' };
      }

      const [adminRole] = await tx
        .select()
        .from(roles)
        .where(eq(roles.code, 'super_admin'))
        .limit(1);

      if (!adminRole) {
        return { status: 500 as const, error: 'Super Administrator role missing in database.' };
      }

      const [created] = await tx
        .insert(profiles)
        .values({
          fullName: fullName.trim(),
          email: normalizedEmail,
          phone: '',
          passwordHash,
          countyId: isUuid(countyId) ? countyId : null,
          organizationName: 'AgriBridge Liberia National Operations',
          bio: 'National Super Administrator',
          avatarData: validatedAvatar?.base64Data ?? null,
          avatarMime: validatedAvatar?.mimeType ?? null,
          avatarUpdatedAt: validatedAvatar ? new Date() : null,
          roleMetadata: { primaryRoleCode: 'super_admin' },
          isActive: true,
        })
        .returning();

      await tx.insert(userRoles).values({
        userId: created.id,
        roleId: adminRole.id,
        isActive: true,
      });

      await tx.insert(userApprovals).values({
        userId: created.id,
        status: 'approved',
        reviewedBy: created.id,
        reviewedAt: new Date(),
        reviewNotes: 'One-time initial Super Administrator bootstrap',
      });

      await tx.insert(auditLogs).values({
        actorId: created.id,
        action: 'SUPER_ADMIN_BOOTSTRAPPED',
        targetType: 'profile',
        targetId: created.id,
        metadata: { email: normalizedEmail },
      });

      return { status: 201 as const, created };
    });

    if (outcome.status !== 201) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    const token = signSessionToken({ userId: outcome.created.id, roleCode: 'super_admin' });
    setSessionCookie(req, res, token);

    res.status(201).json({
      token,
      user: sanitizeProfileRow(outcome.created, 'super_admin', 'approved'),
    });
  });

  router.post('/auth/login', async (req, res) => {
    const db = getDb();
    if (!isDatabaseConfigured()) {
      res.status(503).json({
        error: 'Database configuration is missing on the server. Configure DATABASE_URL in Secrets and retry.',
      });
      return;
    }
    if (!db || !getDbStatus().connected || !(await pingDatabase())) {
      res.status(503).json({ error: 'The platform database is temporarily unavailable. Please retry in a moment.' });
      return;
    }
    if (!isJwtSecretConfigured()) {
      res.status(503).json({
        error: 'Session signing secret (JWT_SECRET, 16+ characters) must be configured in environment secrets before signing in.',
      });
      return;
    }

    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [user] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    if (!user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const matches = await bcrypt.compare(password, user.passwordHash);
    if (!matches) {
      await logAudit(user.id, 'USER_LOGIN_FAILED', 'profile', user.id, {
        reason: 'invalid_password',
      });
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!user.isActive) {
      await logAudit(user.id, 'USER_LOGIN_BLOCKED', 'profile', user.id, {
        reason: 'account_deactivated',
      });
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    const { roleCode, approvalStatus } = await resolveUserRoleAndApproval(user.id);

    await logAudit(user.id, 'USER_LOGIN', 'profile', user.id, {
      roleCode,
      approvalStatus,
    });

    const token = signSessionToken({ userId: user.id, roleCode });
    setSessionCookie(req, res, token);

    res.json({
      token,
      user: sanitizeProfileRow(user, roleCode, approvalStatus),
    });
  });

  router.post('/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Password recovery request (generates time-limited reset token hash without disclosing account existence)
  router.post('/auth/forgot-password', async (req, res) => {
    const db = getDb();
    if (!db || !getDbStatus().connected) {
      res.status(503).json({ error: 'Database is currently unavailable.' });
      return;
    }

    const { email } = req.body ?? {};
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [user] = await db
      .select({ id: profiles.id, isActive: profiles.isActive })
      .from(profiles)
      .where(eq(profiles.email, normalizedEmail))
      .limit(1);

    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await db
        .update(profiles)
        .set({
          resetTokenHash: tokenHash,
          resetTokenExpiresAt: expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(profiles.id, user.id));

      await logAudit(user.id, 'PASSWORD_RESET_REQUESTED', 'profile', user.id, {
        expiresAt: expiresAt.toISOString(),
      });
    }

    res.json({
      ok: true,
      message:
        'If an active AgriBridge Liberia account matches that email, a password reset request has been logged for verification and administrator support.',
    });
  });

  router.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const [user] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, req.authUser!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: 'Profile not found.' });
      return;
    }

    const [unreadRow] = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));

    res.json({
      user: sanitizeProfileRow(user, req.authUser!.roleCode, req.authUser!.approvalStatus),
      unreadNotifications: unreadRow?.cnt ?? 0,
    });
  });

  // Universal Profile & Profile Picture Routes (ALL 9 Roles)
  router.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const {
      fullName,
      phone,
      countyId,
      districtId,
      localityId,
      organizationName,
      businessCategory,
      bio,
    } = req.body ?? {};

    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }

    const geo = await validateGeographicHierarchy(db, {
      countyId,
      districtId,
      localityId,
    });
    if (!geo.valid) {
      res.status(400).json({ error: geo.error || 'Invalid geographic location selection.' });
      return;
    }

    const [updated] = await db
      .update(profiles)
      .set({
        fullName: fullName.trim(),
        phone: typeof phone === 'string' ? phone.trim() : '',
        countyId: geo.countyId,
        districtId: geo.districtId,
        localityId: geo.localityId,
        districtName: geo.districtName,
        communityName: geo.communityName,
        organizationName: typeof organizationName === 'string' ? organizationName.trim() : '',
        businessCategory: typeof businessCategory === 'string' ? businessCategory.trim() : '',
        bio: typeof bio === 'string' ? bio.trim() : '',
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.authUser!.id))
      .returning();

    await logAudit(req.authUser!.id, 'PROFILE_UPDATED', 'profile', req.authUser!.id, {
      countyId: updated.countyId,
      districtId: updated.districtId,
      localityId: updated.localityId,
    });

    res.json({
      user: sanitizeProfileRow(updated, req.authUser!.roleCode, req.authUser!.approvalStatus),
    });
  });

  router.put('/profile/avatar', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const { avatarDataUrl } = req.body ?? {};
    const validated = validateAndExtractAvatar(avatarDataUrl);
    if (!validated) {
      res.status(400).json({
        error: 'Invalid image. Upload a JPG, PNG, or WebP picture under 1.5 MB.',
      });
      return;
    }

    const [updated] = await db
      .update(profiles)
      .set({
        avatarData: validated.base64Data,
        avatarMime: validated.mimeType,
        avatarUpdatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.authUser!.id))
      .returning();

    await logAudit(req.authUser!.id, 'AVATAR_UPDATED', 'profile', req.authUser!.id, {
      mimeType: validated.mimeType,
    });

    res.json({
      user: sanitizeProfileRow(updated, req.authUser!.roleCode, req.authUser!.approvalStatus),
    });
  });

  router.delete('/profile/avatar', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const [updated] = await db
      .update(profiles)
      .set({
        avatarData: null,
        avatarMime: null,
        avatarUpdatedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.authUser!.id))
      .returning();

    await logAudit(req.authUser!.id, 'AVATAR_REMOVED', 'profile', req.authUser!.id, {});

    res.json({
      user: sanitizeProfileRow(updated, req.authUser!.roleCode, req.authUser!.approvalStatus),
    });
  });

  // Change Password (Authenticated users across all roles)
  router.post('/profile/change-password', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const { currentPassword, newPassword } = req.body ?? {};

    if (typeof currentPassword !== 'string' || !currentPassword) {
      res.status(400).json({ error: 'Current password is required.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    if (currentPassword === newPassword) {
      res.status(400).json({ error: 'New password must be different from your current password.' });
      return;
    }

    const [user] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.id, req.authUser!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const nextHash = await bcrypt.hash(newPassword, 12);
    await db
      .update(profiles)
      .set({
        passwordHash: nextHash,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, user.id));

    await logAudit(user.id, 'PASSWORD_CHANGED', 'profile', user.id, {});
    res.json({ ok: true, message: 'Password updated successfully.' });
  });

  // Notifications
  router.get('/notifications', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);
    res.json({ notifications: rows });
  });

  router.post('/notifications/mark-read', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    res.json({ ok: true });
  });

  // Farms (Protected workspace: approved users only)
  router.get('/farms', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const rows = await db
      .select()
      .from(farms)
      .where(eq(farms.ownerId, req.authUser!.id))
      .orderBy(desc(farms.createdAt));
    res.json({
      farms: rows.map((f) => {
        const { farmPhotos: _fp, ...restFarm } = f;
        return {
          ...restFarm,
          ...serializeFarmImages(f.id, f.farmPhotos),
          activityLogs: Array.isArray(f.activityLogs) ? f.activityLogs : [],
        };
      }),
    });
  });

  router.post(
    '/farms',
    requireRoles(['farmer', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        name,
        countyId,
        districtId,
        localityId,
        sizeAcres,
        primaryCrops,
        ownershipType,
        initialImages,
      } = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'Farm name (at least 2 characters) is required.' });
        return;
      }

      const geo = await validateGeographicHierarchy(
        db,
        { countyId, districtId, localityId },
        { requireCounty: true }
      );
      if (!geo.valid || !geo.countyId) {
        res.status(400).json({ error: geo.error || 'Valid farm county and location are required.' });
        return;
      }

      const storedFarmPhotos: StoredListingImage[] = [];
      if (Array.isArray(initialImages)) {
        for (const item of initialImages.slice(0, 4)) {
          const dataUrl = typeof item === 'string' ? item : item?.imageDataUrl;
          const caption =
            typeof item === 'object' && typeof item?.caption === 'string' ? item.caption : '';
          if (!dataUrl) continue;
          const validated = validateAndExtractAvatar(dataUrl);
          if (!validated) {
            res.status(400).json({
              error: 'One or more farm photographs is invalid or exceeds 1.5 MB.',
            });
            return;
          }
          storedFarmPhotos.push({
            id: crypto.randomUUID(),
            data: validated.base64Data,
            mime: validated.mimeType,
            caption: caption.trim().slice(0, 120),
            uploadedAt: new Date().toISOString(),
          });
        }
      }

      const [created] = await db
        .insert(farms)
        .values({
          ownerId: req.authUser!.id,
          name: name.trim(),
          countyId: geo.countyId,
          districtId: geo.districtId,
          localityId: geo.localityId,
          districtName: geo.districtName,
          communityName: geo.communityName,
          sizeAcres: String(Math.max(0.1, Number(sizeAcres) || 1)),
          primaryCrops:
            typeof primaryCrops === 'string' && primaryCrops.trim()
              ? primaryCrops.trim()
              : 'Rice, Cassava',
          ownershipType:
            typeof ownershipType === 'string' && ownershipType.trim()
              ? ownershipType.trim()
              : 'Family / Customary',
          farmPhotos: storedFarmPhotos,
          activityLogs: [],
        })
        .returning();

      await logAudit(req.authUser!.id, 'FARM_CREATED', 'farm', created.id, {
        name: created.name,
        countyId: created.countyId,
        photosCount: storedFarmPhotos.length,
      });

      const { farmPhotos: _fp, ...restCreated } = created;
      res.status(201).json({
        farm: {
          ...restCreated,
          ...serializeFarmImages(created.id, created.farmPhotos),
          activityLogs: [],
        },
      });
    }
  );

  // Produce Listings
  router.post(
    '/listings',
    requireRoles(['farmer', 'cooperative', 'warehouse_operator']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        countyId,
        farmId,
        farmCropId,
        cropName,
        categorySlug,
        quantity,
        unit,
        pricePerUnit,
        negotiable,
        qualityGrade,
        harvestDate,
        pickupLocation,
        districtName,
        communityName,
        description,
        initialImages,
      } = req.body ?? {};

      if (
        typeof cropName !== 'string' ||
        cropName.trim().length < 2 ||
        !isUuid(countyId) ||
        !(Number(quantity) > 0) ||
        !(Number(pricePerUnit) > 0)
      ) {
        res.status(400).json({
          error: 'Crop name, valid county, positive quantity, and unit price are required.',
        });
        return;
      }

      if (farmId) {
        if (!isUuid(farmId)) {
          res.status(400).json({ error: 'Invalid farm ID.' });
          return;
        }
        const [farmRow] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
        if (!farmRow || (farmRow.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin')) {
          res.status(403).json({ error: 'You can only link listings to your own farm plots.' });
          return;
        }
      }

      if (farmCropId) {
        if (!isUuid(farmCropId)) {
          res.status(400).json({ error: 'Invalid crop record ID.' });
          return;
        }
        const [cropRow] = await db
          .select()
          .from(farmCrops)
          .where(eq(farmCrops.id, farmCropId))
          .limit(1);
        if (!cropRow || (cropRow.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin')) {
          res.status(403).json({ error: 'You can only link listings to your own crop records.' });
          return;
        }
      }

      const storedImages: StoredListingImage[] = [];
      if (Array.isArray(initialImages)) {
        for (const item of initialImages.slice(0, 4)) {
          const dataUrl = typeof item === 'string' ? item : item?.imageDataUrl;
          const caption = typeof item === 'object' && typeof item?.caption === 'string' ? item.caption : '';
          if (!dataUrl) continue;
          const validated = validateAndExtractAvatar(dataUrl);
          if (!validated) {
            res.status(400).json({
              error: 'One or more uploaded product photographs is invalid or exceeds 1.5 MB.',
            });
            return;
          }
          storedImages.push({
            id: crypto.randomUUID(),
            data: validated.base64Data,
            mime: validated.mimeType,
            caption: caption.trim().slice(0, 120),
            uploadedAt: new Date().toISOString(),
          });
        }
      }

      const resolvedCommunity =
        typeof pickupLocation === 'string' && pickupLocation.trim()
          ? pickupLocation.trim()
          : typeof communityName === 'string'
            ? communityName.trim()
            : '';

      const [created] = await db
        .insert(listings)
        .values({
          sellerId: req.authUser!.id,
          farmId: isUuid(farmId) ? farmId : null,
          farmCropId: isUuid(farmCropId) ? farmCropId : null,
          countyId,
          districtName: typeof districtName === 'string' ? districtName.trim() : '',
          communityName: resolvedCommunity,
          cropName: cropName.trim(),
          categorySlug:
            typeof categorySlug === 'string' && categorySlug.trim()
              ? categorySlug.trim()
              : 'grains-cereals',
          quantity: String(Number(quantity)),
          unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'kg',
          pricePerUnit: String(Number(pricePerUnit).toFixed(2)),
          currency: 'USD',
          negotiable: Boolean(negotiable),
          qualityGrade:
            typeof qualityGrade === 'string' && qualityGrade.trim()
              ? qualityGrade.trim()
              : 'Grade A',
          harvestDate: typeof harvestDate === 'string' ? harvestDate.trim() : '',
          description: typeof description === 'string' ? description.trim() : '',
          productImages: storedImages,
          status: 'active',
        })
        .returning();

      await logAudit(req.authUser!.id, 'LISTING_CREATED', 'listing', created.id, {
        cropName: created.cropName,
        countyId: created.countyId,
        pickupLocation: resolvedCommunity,
        imagesCount: storedImages.length,
      });

      const { productImages: _raw, ...restCreated } = created;
      res.status(201).json({
        listing: {
          ...restCreated,
          pickupLocation: [created.communityName, created.districtName].filter(Boolean).join(', '),
          ...serializeListingImages(created.id, created.productImages),
        },
      });
    }
  );

  // Orders (Protected workspace: approved users only, county-isolated for county_admin)
  router.get('/orders', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const userId = req.authUser!.id;
    const isSuperAdmin = req.authUser!.roleCode === 'super_admin';
    const isCountyAdmin = req.authUser!.roleCode === 'county_admin';
    const adminCountyId = req.authUser!.countyId;

    const [orderRows, allProfiles] = await Promise.all([
      isSuperAdmin || isCountyAdmin
        ? db.select().from(orders).orderBy(desc(orders.createdAt)).limit(120)
        : db
            .select()
            .from(orders)
            .where(sql`${orders.buyerId} = ${userId} OR ${orders.sellerId} = ${userId}`)
            .orderBy(desc(orders.createdAt))
            .limit(80),
      db.select().from(profiles),
    ]);

    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
    const visibleOrders = isCountyAdmin
      ? adminCountyId
        ? orderRows.filter((o) => {
            const buyer = profileMap.get(o.buyerId);
            const seller = profileMap.get(o.sellerId);
            return buyer?.countyId === adminCountyId || seller?.countyId === adminCountyId;
          })
        : []
      : orderRows;

    const orderIds = visibleOrders.map((o) => o.id);
    const [orderPayments, orderCommissions, orderReceipts] =
      orderIds.length > 0
        ? await Promise.all([
            db.select().from(payments).where(inArray(payments.orderId, orderIds)),
            db.select().from(commissions).where(inArray(commissions.orderId, orderIds)),
            db.select().from(receipts).where(inArray(receipts.orderId, orderIds)),
          ])
        : [[], [], []];

    const paymentByOrder = new Map(orderPayments.map((p) => [p.orderId, p]));
    const commissionByOrder = new Map(orderCommissions.map((c) => [c.orderId, c]));

    res.json({
      orders: visibleOrders.map((o) => {
        const buyer = profileMap.get(o.buyerId);
        const seller = profileMap.get(o.sellerId);
        const pay = paymentByOrder.get(o.id);
        const comm = commissionByOrder.get(o.id);
        const relReceipts = orderReceipts
          .filter((r) => r.orderId === o.id)
          .map((r) => ({
            id: r.id,
            receiptNumber: r.receiptNumber,
            receiptType: r.receiptType,
            amount: r.amount,
            verificationStatus: r.verificationStatus,
            createdAt: r.createdAt,
          }));
        const canSeeSellerMomo =
          o.buyerId === userId || o.sellerId === userId || isSuperAdmin;

        return {
          ...o,
          statusHistory: Array.isArray(o.statusHistory) ? o.statusHistory : [],
          buyerName: buyer?.fullName ?? 'Buyer',
          buyerOrganization: buyer?.organizationName ?? '',
          buyerAvatarUrl: buyer
            ? buildAvatarUrl(buyer.id, buyer.avatarUpdatedAt, Boolean(buyer.avatarData))
            : null,
          sellerName: seller?.fullName ?? 'Seller',
          sellerOrganization: seller?.organizationName ?? '',
          sellerAvatarUrl: seller
            ? buildAvatarUrl(seller.id, seller.avatarUpdatedAt, Boolean(seller.avatarData))
            : null,
          sellerMomo: canSeeSellerMomo
            ? {
                provider: seller?.momoProvider ?? '',
                number: seller?.momoNumber ?? '',
                accountName: seller?.momoAccountName ?? '',
                instructions: seller?.momoInstructions ?? '',
                verified: Boolean(seller?.momoVerified),
              }
            : null,
          paymentDetail: pay
            ? {
                id: pay.id,
                reference: pay.reference,
                amount: pay.amount,
                method: pay.method,
                transactionReference: pay.transactionReference,
                paymentDate: pay.paymentDate,
                status: pay.status,
                disputedReason: pay.disputedReason,
                reportedAt: pay.reportedAt,
                confirmedAt: pay.confirmedAt,
                notes: pay.notes,
                hasEvidence: Boolean(pay.evidenceData),
              }
            : null,
          commissionDetail:
            comm && Number(comm.commissionAmount) > 0
              ? {
                  id: comm.id,
                  commissionCode: comm.commissionCode,
                  ratePercent: comm.ratePercent,
                  commissionAmount: comm.commissionAmount,
                  status: comm.status,
                  calculationBasis: comm.calculationBasis,
                }
              : null,
          receipts: relReceipts,
        };
      }),
    });
  });

  // Payments & Settlements Ledger for Current User (Buyer, Seller, Transporter, Admin)
  router.get('/payments/mine', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const userId = req.authUser!.id;
    const isSuperAdmin = req.authUser!.roleCode === 'super_admin';

    const [paymentRows, orderRows, allProfiles] = await Promise.all([
      isSuperAdmin
        ? db.select().from(payments).orderBy(desc(payments.createdAt)).limit(100)
        : db
            .select()
            .from(payments)
            .where(sql`${payments.payerId} = ${userId} OR ${payments.payeeId} = ${userId}`)
            .orderBy(desc(payments.createdAt))
            .limit(80),
      db.select().from(orders),
      db.select().from(profiles),
    ]);

    const orderMap = new Map(orderRows.map((o) => [o.id, o]));
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    res.json({
      payments: paymentRows.map((p) => {
        const ord = orderMap.get(p.orderId);
        const payer = profileMap.get(p.payerId);
        const payee = profileMap.get(p.payeeId);
        return {
          ...p,
          orderCode: ord?.orderCode ?? 'ORD',
          productName: ord?.productName ?? 'Produce Order',
          orderStatus: ord?.orderStatus ?? 'confirmed',
          payerName: payer?.fullName ?? 'Buyer',
          payerAvatarUrl: payer
            ? buildAvatarUrl(payer.id, payer.avatarUpdatedAt, Boolean(payer.avatarData))
            : null,
          payeeName: payee?.fullName ?? 'Seller',
          payeeAvatarUrl: payee
            ? buildAvatarUrl(payee.id, payee.avatarUpdatedAt, Boolean(payee.avatarData))
            : null,
        };
      }),
    });
  });

  // County Farmers & Cooperatives Directory for Extension Officers & County Admins
  router.get(
    '/extension/county-directory',
    requireRoles(['extension_officer', 'county_admin', 'super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const isSuperAdmin = req.authUser!.roleCode === 'super_admin';
      const scopedCountyId =
        isSuperAdmin && isUuid(req.query.countyId)
          ? String(req.query.countyId)
          : req.authUser!.countyId;

      const [allProfiles, allUserRoles, allRoles, allApprovals, allFarms, allCoops, allCounties] =
        await Promise.all([
          db.select().from(profiles).where(eq(profiles.isActive, true)).orderBy(profiles.fullName),
          db.select().from(userRoles).where(eq(userRoles.isActive, true)),
          db.select().from(roles),
          db.select().from(userApprovals).orderBy(desc(userApprovals.submittedAt)),
          db.select().from(farms),
          db.select().from(cooperatives),
          db.select().from(counties),
        ]);

      const roleById = new Map(allRoles.map((r) => [r.id, r.code as RoleCode]));
      const roleByUser = new Map<string, RoleCode>();
      for (const ur of allUserRoles) {
        if (!roleByUser.has(ur.userId)) {
          roleByUser.set(ur.userId, roleById.get(ur.roleId) ?? 'farmer');
        }
      }
      const approvalByUser = new Map<string, string>();
      for (const a of allApprovals) {
        if (!approvalByUser.has(a.userId)) approvalByUser.set(a.userId, a.status);
      }
      const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));
      const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

      const farmers = allProfiles
        .filter((p) => {
          if (roleByUser.get(p.id) !== 'farmer') return false;
          if (approvalByUser.get(p.id) !== 'approved') return false;
          if (!isSuperAdmin) {
            if (!scopedCountyId) return false;
            return p.countyId === scopedCountyId;
          }
          return scopedCountyId ? p.countyId === scopedCountyId : true;
        })
        .map((p) => {
          const ownedFarms = allFarms.filter((f) => f.ownerId === p.id);
          const cropsText =
            ownedFarms
              .map((f) => f.primaryCrops)
              .filter(Boolean)
              .join(', ') ||
            (typeof (p.roleMetadata as Record<string, unknown>)?.mainCrops === 'string'
              ? String((p.roleMetadata as Record<string, unknown>).mainCrops)
              : '');
          return {
            id: p.id,
            fullName: p.fullName,
            phone: p.phone,
            email: p.email,
            organizationName: p.organizationName,
            countyName: p.countyId ? countyMap.get(p.countyId) ?? 'Liberia' : 'Unassigned',
            districtName: p.districtName,
            communityName: p.communityName,
            avatarUrl: buildAvatarUrl(p.id, p.avatarUpdatedAt, Boolean(p.avatarData)),
            farmsCount: ownedFarms.length,
            primaryCrops: cropsText,
          };
        });

      const scopedCoops = allCoops
        .filter((c) => {
          if (!isSuperAdmin) {
            if (!scopedCountyId) return false;
            return c.countyId === scopedCountyId;
          }
          return scopedCountyId ? c.countyId === scopedCountyId : true;
        })
        .map((c) => {
          const mgr = profileMap.get(c.adminUserId);
          return {
            id: c.id,
            name: c.name,
            focusCommodities: c.focusCommodities,
            countyName: c.countyId ? countyMap.get(c.countyId) ?? 'Liberia' : 'Liberia',
            managerName: mgr?.fullName ?? 'Cooperative Lead',
            managerAvatarUrl: mgr
              ? buildAvatarUrl(mgr.id, mgr.avatarUpdatedAt, Boolean(mgr.avatarData))
              : null,
          };
        });

      res.json({
        countyName: scopedCountyId ? countyMap.get(scopedCountyId) ?? 'Assigned County' : 'All Counties',
        farmers,
        cooperatives: scopedCoops,
      });
    }
  );

  router.post('/orders', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const { listingId, quantity, deliveryLocation } = req.body ?? {};
    const qty = Number(quantity);

    if (
      !isUuid(listingId) ||
      !(qty > 0) ||
      typeof deliveryLocation !== 'string' ||
      !deliveryLocation.trim()
    ) {
      res.status(400).json({ error: 'Valid listing, positive quantity, and delivery location are required.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [listing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, listingId))
        .limit(1);

      if (!listing || listing.status !== 'active') {
        return { status: 404 as const, error: 'Produce listing is not available.' };
      }

      const available = Number(listing.quantity);
      if (qty > available) {
        return {
          status: 400 as const,
          error: `Only ${available} ${listing.unit} remaining in this lot.`,
        };
      }

      const unitPrice = Number(listing.pricePerUnit);
      const totalValue = Number((qty * unitPrice).toFixed(2));
      const remaining = available - qty;
      const orderCode = `AB-${Date.now().toString(36).toUpperCase()}`;

      const [decremented] = await tx
        .update(listings)
        .set({
          quantity: String(remaining),
          status: remaining <= 0 ? 'sold_out' : 'active',
          updatedAt: new Date(),
        })
        .where(and(eq(listings.id, listing.id), sql`${listings.quantity} >= ${qty}`))
        .returning();

      if (!decremented) {
        return { status: 409 as const, error: 'Listing stock changed concurrently. Please retry.' };
      }

      if (listing.farmCropId) {
        await tx
          .update(farmCrops)
          .set({
            availableQuantity: sql`GREATEST(0, ${farmCrops.availableQuantity} - ${qty})`,
            soldQuantity: sql`${farmCrops.soldQuantity} + ${qty}`,
            updatedAt: new Date(),
          })
          .where(eq(farmCrops.id, listing.farmCropId));
      }

      const initialHistory = appendOrderHistory([], {
        status: 'awaiting_payment',
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        note: 'Direct marketplace order placed — awaiting direct buyer-to-farmer payment',
      });

      const [created] = await tx
        .insert(orders)
        .values({
          orderCode,
          buyerId: req.authUser!.id,
          sellerId: listing.sellerId,
          listingId: listing.id,
          productName: listing.cropName,
          quantity: String(qty),
          unit: listing.unit,
          agreedPricePerUnit: String(unitPrice.toFixed(2)),
          totalValue: String(totalValue.toFixed(2)),
          currency: 'USD',
          deliveryLocation: deliveryLocation.trim(),
          paymentStatus: 'not_reported',
          orderStatus: 'awaiting_payment',
          commissionStatus: 'not_yet_due',
          statusHistory: initialHistory,
        })
        .returning();

      await tx.insert(payments).values({
        reference: `PAY-${orderCode}`,
        orderId: created.id,
        payerId: req.authUser!.id,
        payeeId: listing.sellerId,
        paymentType: 'direct_produce_payment',
        amount: String(totalValue.toFixed(2)),
        currency: 'USD',
        method: 'Direct Farmer Payment (Pending)',
        status: 'not_reported',
        notes: 'Buyer pays farmer directly via Mobile Money or approved direct channel',
      });

      return { status: 201 as const, created, listing, orderCode, totalValue };
    });

    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    await createLinkedNotification(
      {
        userId: result.listing.sellerId,
        title: `New Order ${result.orderCode}`,
        body: `${req.authUser!.fullName} ordered ${qty} ${result.listing.unit} of ${result.listing.cropName} ($${result.totalValue.toFixed(2)}). Awaiting direct payment.`,
        category: 'order',
        linkType: 'order',
        linkId: result.created.id,
        linkSection: 'orders',
        dedupeKey: `order_created:${result.created.id}`,
      },
      db
    );

    await logAudit(req.authUser!.id, 'ORDER_PLACED', 'order', result.created.id, {
      orderCode: result.orderCode,
      totalValue: result.totalValue,
    });

    res.status(201).json({ order: result.created });
  });

  // Transport Jobs (Protected workspace: approved users only)
  router.get('/transport-jobs', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const isCountyAdmin = req.authUser!.roleCode === 'county_admin';
    const adminCountyId = req.authUser!.countyId;

    const [jobs, allProfiles] = await Promise.all([
      db.select().from(transportJobs).orderBy(desc(transportJobs.createdAt)).limit(80),
      db.select().from(profiles),
    ]);
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const visibleJobs = isCountyAdmin
      ? adminCountyId
        ? jobs.filter((j) => {
            const reqUser = profileMap.get(j.requesterId);
            const transUser = j.transporterId ? profileMap.get(j.transporterId) : null;
            return reqUser?.countyId === adminCountyId || transUser?.countyId === adminCountyId;
          })
        : []
      : jobs;

    res.json({
      jobs: visibleJobs.map((j) => {
        const requester = profileMap.get(j.requesterId);
        const transporter = j.transporterId ? profileMap.get(j.transporterId) : null;
        return {
          ...j,
          statusHistory: Array.isArray(j.statusHistory) ? j.statusHistory : [],
          quotations: Array.isArray(j.quotations) ? j.quotations : [],
          requesterName: requester?.fullName ?? 'Shipper',
          requesterAvatarUrl: requester
            ? buildAvatarUrl(requester.id, requester.avatarUpdatedAt, Boolean(requester.avatarData))
            : null,
          transporterName: transporter?.fullName ?? null,
          transporterAvatarUrl: transporter
            ? buildAvatarUrl(transporter.id, transporter.avatarUpdatedAt, Boolean(transporter.avatarData))
            : null,
        };
      }),
    });
  });

  router.post('/transport-jobs', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const {
      orderId,
      pickupLocation,
      destination,
      produceType,
      quantityLabel,
      weightKg,
      quotedFee,
      handlingNotes,
    } = req.body ?? {};

    if (
      typeof pickupLocation !== 'string' ||
      !pickupLocation.trim() ||
      typeof destination !== 'string' ||
      !destination.trim() ||
      typeof produceType !== 'string' ||
      !produceType.trim()
    ) {
      res.status(400).json({ error: 'Pickup location, destination, and produce type are required.' });
      return;
    }

    let linkedOrderId: string | null = null;
    if (orderId) {
      if (!isUuid(orderId)) {
        res.status(400).json({ error: 'Invalid linked order ID.' });
        return;
      }
      const [ord] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (
        !ord ||
        (ord.buyerId !== req.authUser!.id &&
          ord.sellerId !== req.authUser!.id &&
          req.authUser!.roleCode !== 'super_admin')
      ) {
        res.status(403).json({ error: 'You can only request transport for your own orders.' });
        return;
      }
      linkedOrderId = ord.id;
    }

    const initialHistory = [
      {
        status: 'requested',
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        note: 'Freight request posted to dispatch board',
        at: new Date().toISOString(),
      },
    ];

    const [created] = await db
      .insert(transportJobs)
      .values({
        orderId: linkedOrderId,
        requesterId: req.authUser!.id,
        pickupLocation: pickupLocation.trim(),
        destination: destination.trim(),
        produceType: produceType.trim(),
        quantityLabel: typeof quantityLabel === 'string' ? quantityLabel.trim() : `${weightKg || 500} kg`,
        weightKg: String(Math.max(10, Number(weightKg) || 500)),
        quotedFee: String(Math.max(5, Number(quotedFee) || 50).toFixed(2)),
        currency: 'USD',
        handlingNotes: typeof handlingNotes === 'string' ? handlingNotes.trim() : '',
        status: 'requested',
        statusHistory: initialHistory,
      })
      .returning();

    await logAudit(req.authUser!.id, 'TRANSPORT_JOB_CREATED', 'transport_job', created.id, {
      orderId: linkedOrderId,
      pickupLocation: created.pickupLocation,
      destination: created.destination,
      quotedFee: created.quotedFee,
    });

    res.status(201).json({ job: created });
  });

  router.patch(
    '/transport-jobs/:id/status',
    requireRoles(['transporter', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isUuid(id)) {
        res.status(400).json({ error: 'Invalid job ID.' });
        return;
      }
      const { status, note, vehicleId } = req.body ?? {};
      if (!['claimed', 'in_transit', 'delivered'].includes(status)) {
        res.status(400).json({ error: 'Invalid transport status.' });
        return;
      }

      const [job] = await db
        .select()
        .from(transportJobs)
        .where(eq(transportJobs.id, id))
        .limit(1);
      if (!job) {
        res.status(404).json({ error: 'Transport job not found.' });
        return;
      }

      const existingHistory = Array.isArray(job.statusHistory) ? job.statusHistory : [];
      const historyEntry = {
        status,
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        note:
          typeof note === 'string' && note.trim()
            ? note.trim()
            : status === 'claimed'
              ? 'Run claimed by transporter'
              : status === 'in_transit'
                ? 'Cargo picked up and in transit'
                : 'Delivery confirmed',
        at: new Date().toISOString(),
      };

      if (status === 'claimed') {
        // Atomic claim prevents race conditions, duplicate claiming, or hijacking an already-claimed run
        const [claimed] = await db
          .update(transportJobs)
          .set({
            transporterId: req.authUser!.id,
            vehicleId: isUuid(vehicleId) ? vehicleId : job.vehicleId,
            status: 'claimed',
            statusHistory: [...existingHistory, historyEntry],
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(transportJobs.id, id),
              eq(transportJobs.status, 'requested'),
              sql`${transportJobs.transporterId} IS NULL`
            )
          )
          .returning();

        if (!claimed) {
          res.status(409).json({
            error: 'This transport job has already been claimed by another transporter or is no longer open.',
          });
          return;
        }

        await db.insert(notifications).values({
          userId: claimed.requesterId,
          title: 'Transport Run Claimed',
          body: `${req.authUser!.fullName} claimed freight run ${claimed.pickupLocation} -> ${claimed.destination}.`,
          category: 'transport',
        });

        await logAudit(req.authUser!.id, 'TRANSPORT_JOB_CLAIMED', 'transport_job', id, {
          status: 'claimed',
        });

        res.json({ job: claimed });
        return;
      }

      // Only the assigned transporter (or Super Admin) can advance a claimed / in-transit run
      if (job.transporterId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({
          error: 'Only the assigned transporter who claimed this job can update its delivery progress.',
        });
        return;
      }

      const allowedNext: Record<string, string[]> = {
        claimed: ['in_transit'],
        in_transit: ['delivered'],
      };
      if (!allowedNext[job.status]?.includes(status)) {
        res.status(400).json({
          error: `Cannot transition transport job from '${job.status}' to '${status}'.`,
        });
        return;
      }

      const [updated] = await db
        .update(transportJobs)
        .set({
          status,
          statusHistory: [...existingHistory, historyEntry],
          updatedAt: new Date(),
        })
        .where(and(eq(transportJobs.id, id), eq(transportJobs.status, job.status)))
        .returning();

      if (!updated) {
        res.status(409).json({ error: 'Transport job state changed concurrently. Refresh and retry.' });
        return;
      }

      await db.insert(notifications).values({
        userId: updated.requesterId,
        title: `Freight Run ${status === 'in_transit' ? 'In Transit' : 'Delivered'}`,
        body: `${req.authUser!.fullName} marked ${updated.pickupLocation} -> ${updated.destination} as ${status.replace('_', ' ')}.`,
        category: 'transport',
      });

      await logAudit(req.authUser!.id, 'TRANSPORT_JOB_UPDATED', 'transport_job', id, { status });

      res.json({ job: updated });
    }
  );

  // Warehouses & Movements (Phase 6: Real Intake / Dispatch / Adjustment & Stock Balances)
  router.get('/warehouse-inventory', requireApprovedUser, async (_req, res) => {
    const db = getDb()!;
    const [whRows, movRows, allCounties] = await Promise.all([
      db.select().from(warehouses),
      db.select().from(warehouseMovements).orderBy(desc(warehouseMovements.recordedAt)).limit(200),
      db.select().from(counties),
    ]);
    const whMap = new Map(whRows.map((w) => [w.id, w]));
    const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));

    const balanceMap = new Map<
      string,
      {
        warehouseId: string;
        facilityName: string;
        countyName: string;
        cropName: string;
        grade: string;
        balanceKg: number;
        intakeKg: number;
        dispatchKg: number;
        adjustmentKg: number;
        lastRecordedAt: Date;
      }
    >();

    for (const m of movRows) {
      const wh = whMap.get(m.warehouseId);
      const facilityName = wh?.name ?? 'Warehouse Depot';
      const countyName = wh?.countyId ? countyMap.get(wh.countyId) ?? 'Liberia' : 'Liberia';
      const key = `${m.warehouseId}::${m.cropName.toLowerCase()}::${m.grade.toLowerCase()}`;
      const qty = Number(m.quantityKg) || 0;
      const existing = balanceMap.get(key) ?? {
        warehouseId: m.warehouseId,
        facilityName,
        countyName,
        cropName: m.cropName,
        grade: m.grade,
        balanceKg: 0,
        intakeKg: 0,
        dispatchKg: 0,
        adjustmentKg: 0,
        lastRecordedAt: m.recordedAt,
      };

      if (m.movementType === 'intake') {
        existing.intakeKg += qty;
        existing.balanceKg += qty;
      } else if (m.movementType === 'dispatch') {
        existing.dispatchKg += qty;
        existing.balanceKg -= qty;
      } else {
        existing.adjustmentKg += qty;
        existing.balanceKg += qty;
      }
      if (m.recordedAt > existing.lastRecordedAt) {
        existing.lastRecordedAt = m.recordedAt;
      }
      balanceMap.set(key, existing);
    }

    const balances = Array.from(balanceMap.values()).sort((a, b) =>
      a.facilityName.localeCompare(b.facilityName)
    );
    const totalStockKg = balances.reduce((s, b) => s + b.balanceKg, 0);
    const totalIntakeKg = balances.reduce((s, b) => s + b.intakeKg, 0);
    const totalDispatchKg = balances.reduce((s, b) => s + b.dispatchKg, 0);

    res.json({
      inventory: movRows.slice(0, 60).map((m) => {
        const wh = whMap.get(m.warehouseId);
        return {
          ...m,
          facilityName: wh?.name ?? 'Warehouse Depot',
          countyName: wh?.countyId ? countyMap.get(wh.countyId) ?? 'Liberia' : 'Liberia',
        };
      }),
      balances,
      facilities: whRows.map((w) => ({
        ...w,
        countyName: w.countyId ? countyMap.get(w.countyId) ?? 'Liberia' : 'Liberia',
      })),
      summary: {
        totalStockKg,
        totalIntakeKg,
        totalDispatchKg,
        totalFacilities: whRows.length,
      },
    });
  });

  router.post(
    '/warehouse-inventory',
    requireRoles(['warehouse_operator', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        facilityName,
        cropName,
        grade,
        quantityKg,
        movementType,
        adjustmentDirection,
        sourceOrDestination,
        allowNegativeCorrection,
        countyId,
        notes,
      } = req.body ?? {};

      const type =
        movementType === 'dispatch' || movementType === 'adjustment' ? movementType : 'intake';
      const rawQty = Number(quantityKg);

      if (
        typeof facilityName !== 'string' ||
        !facilityName.trim() ||
        typeof cropName !== 'string' ||
        !cropName.trim() ||
        Number.isNaN(rawQty) ||
        rawQty === 0
      ) {
        res.status(400).json({ error: 'Facility name, crop, and non-zero quantity are required.' });
        return;
      }

      if ((type === 'intake' || type === 'dispatch') && rawQty <= 0) {
        res.status(400).json({ error: `${type} quantity must be positive.` });
        return;
      }

      const resolvedGrade = typeof grade === 'string' && grade.trim() ? grade.trim() : 'Grade A';
      const resolvedCountyId = countyId ?? req.authUser!.countyId;
      if (resolvedCountyId) {
        const geo = await validateGeographicHierarchy(db, { countyId: resolvedCountyId });
        if (!geo.valid) {
          res.status(400).json({ error: geo.error || 'Invalid warehouse county.' });
          return;
        }
      }

      let [wh] = await db
        .select()
        .from(warehouses)
        .where(
          and(
            eq(warehouses.operatorId, req.authUser!.id),
            eq(warehouses.name, facilityName.trim())
          )
        )
        .limit(1);

      if (!wh) {
        [wh] = await db
          .insert(warehouses)
          .values({
            operatorId: req.authUser!.id,
            name: facilityName.trim(),
            countyId: isUuid(resolvedCountyId) ? resolvedCountyId : req.authUser!.countyId,
          })
          .returning();
      }

      // Compute signed storage impact for balance verification
      const signedAdjustmentQty =
        type === 'adjustment'
          ? adjustmentDirection === 'deduct'
            ? -Math.abs(rawQty)
            : rawQty
          : rawQty;
      const balanceDelta =
        type === 'intake' ? rawQty : type === 'dispatch' ? -rawQty : signedAdjustmentQty;

      // Compute current stock balance for this facility + commodity + grade
      const existingMovements = await db
        .select()
        .from(warehouseMovements)
        .where(eq(warehouseMovements.warehouseId, wh.id));

      let currentBalance = 0;
      for (const m of existingMovements) {
        if (
          m.cropName.toLowerCase() === cropName.trim().toLowerCase() &&
          m.grade.toLowerCase() === resolvedGrade.toLowerCase()
        ) {
          const q = Number(m.quantityKg) || 0;
          if (m.movementType === 'intake') currentBalance += q;
          else if (m.movementType === 'dispatch') currentBalance -= q;
          else currentBalance += q;
        }
      }

      const nextBalance = currentBalance + balanceDelta;
      if (nextBalance < 0) {
        const hasAuthorizedOverride =
          allowNegativeCorrection === true &&
          typeof notes === 'string' &&
          notes.trim().length >= 5 &&
          (req.authUser!.roleCode === 'warehouse_operator' ||
            req.authUser!.roleCode === 'super_admin' ||
            req.authUser!.roleCode === 'county_admin');
        if (!hasAuthorizedOverride) {
          res.status(400).json({
            error: `Insufficient warehouse stock for ${cropName.trim()} (${resolvedGrade}): available ${currentBalance} kg, cannot apply ${balanceDelta} kg.`,
          });
          return;
        }
      }

      const storedQty = type === 'adjustment' ? signedAdjustmentQty : Math.abs(rawQty);

      const [movement] = await db
        .insert(warehouseMovements)
        .values({
          warehouseId: wh.id,
          operatorId: req.authUser!.id,
          movementType: type,
          cropName: cropName.trim(),
          grade: resolvedGrade,
          quantityKg: String(storedQty),
          sourceOrDestination:
            typeof sourceOrDestination === 'string' ? sourceOrDestination.trim() : '',
          notes: typeof notes === 'string' ? notes.trim() : '',
        })
        .returning();

      await logAudit(req.authUser!.id, `WAREHOUSE_${type.toUpperCase()}_LOGGED`, 'warehouse_movement', movement.id, {
        warehouseId: wh.id,
        cropName: movement.cropName,
        movementType: type,
        quantityKg: movement.quantityKg,
        resultingBalanceKg: nextBalance,
      });

      res.status(201).json({ lot: movement, resultingBalanceKg: nextBalance });
    }
  );

  // Supplier Products
  router.post(
    '/supplies',
    requireRoles(['supplier', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const { name, category, unit, pricePerUnit, stockQuantity, lowStockThreshold, description } =
        req.body ?? {};
      if (typeof name !== 'string' || !(Number(pricePerUnit) > 0)) {
        res.status(400).json({ error: 'Product name and valid price are required.' });
        return;
      }

      const [created] = await db
        .insert(supplierProducts)
        .values({
          supplierId: req.authUser!.id,
          name: name.trim(),
          category: typeof category === 'string' && category.trim() ? category.trim() : 'Certified Seeds',
          unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'bag',
          pricePerUnit: String(Number(pricePerUnit).toFixed(2)),
          currency: 'USD',
          stockQuantity: Math.max(0, Number(stockQuantity) || 0),
          lowStockThreshold: Math.max(1, Number(lowStockThreshold) || 5),
          description: typeof description === 'string' ? description.trim() : '',
          isActive: true,
        })
        .returning();

      await logAudit(req.authUser!.id, 'SUPPLY_ITEM_CREATED', 'supplier_product', created.id, {
        name: created.name,
        category: created.category,
      });

      res.status(201).json({ supply: created });
    }
  );

  // Extension Officer Advisories, Farm Visits & Pest Inspections
  router.post(
    '/advisories',
    requireRoles(['extension_officer', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        recordType,
        countyId,
        districtName,
        subjectName,
        cropOrTopic,
        attendeesCount,
        severity,
        notes,
        recordedDate,
      } = req.body ?? {};

      const validTypes = ['advisory', 'farm_visit', 'pest_inspection'];
      const resolvedType =
        typeof recordType === 'string' && validTypes.includes(recordType) ? recordType : 'advisory';

      if (typeof subjectName !== 'string' || typeof notes !== 'string' || notes.trim().length < 10) {
        res.status(400).json({ error: 'Subject/headline and field notes (10+ characters) are required.' });
        return;
      }

      let targetCountyId: string | null = isUuid(countyId) ? countyId : req.authUser!.countyId;
      if (
        req.authUser!.roleCode === 'extension_officer' &&
        req.authUser!.countyId &&
        countyId &&
        countyId !== req.authUser!.countyId
      ) {
        res.status(403).json({
          error: 'Extension Officers can only publish field records for their assigned county.',
        });
        return;
      }
      if (targetCountyId) {
        const geo = await validateGeographicHierarchy(db, { countyId: targetCountyId });
        if (!geo.valid) {
          res.status(400).json({ error: geo.error || 'Invalid county selection.' });
          return;
        }
        targetCountyId = geo.countyId;
      }

      const [created] = await db
        .insert(extensionRecords)
        .values({
          officerId: req.authUser!.id,
          recordType: resolvedType,
          countyId: targetCountyId,
          districtName: typeof districtName === 'string' ? districtName.trim() : '',
          subjectName: subjectName.trim(),
          cropOrTopic:
            typeof cropOrTopic === 'string' && cropOrTopic.trim() ? cropOrTopic.trim() : 'All Crops',
          attendeesCount: Math.max(0, Math.trunc(Number(attendeesCount) || 0)),
          severity: typeof severity === 'string' && severity.trim() ? severity.trim() : 'Advisory',
          status: 'published',
          notes: notes.trim(),
          recordedDate:
            typeof recordedDate === 'string' && recordedDate.trim()
              ? recordedDate.trim()
              : new Date().toISOString().slice(0, 10),
        })
        .returning();

      await logAudit(req.authUser!.id, `EXTENSION_${resolvedType.toUpperCase()}_PUBLISHED`, 'extension_record', created.id, {
        subjectName: created.subjectName,
        recordType: resolvedType,
        countyId: created.countyId,
      });

      res.status(201).json({ advisory: created });
    }
  );

  // Cooperatives
  router.post(
    '/cooperatives',
    requireRoles(['cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const { countyId, name, focusCommodities, description } = req.body ?? {};
      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'Cooperative name is required.' });
        return;
      }

      const [created] = await db
        .insert(cooperatives)
        .values({
          adminUserId: req.authUser!.id,
          name: name.trim(),
          countyId: isUuid(countyId) ? countyId : req.authUser!.countyId,
          focusCommodities:
            typeof focusCommodities === 'string' && focusCommodities.trim()
              ? focusCommodities.trim()
              : 'Cocoa, Rice, Cassava',
          description: typeof description === 'string' ? description.trim() : '',
        })
        .returning();

      await logAudit(req.authUser!.id, 'COOPERATIVE_REGISTERED', 'cooperative', created.id, {
        name: created.name,
        countyId: created.countyId,
      });

      res.status(201).json({ cooperative: created });
    }
  );

  // County Admin & Super Admin Command Center & Governance Routes
  router.get(
    '/admin/governance',
    requireRoles(['county_admin', 'super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const isSuperAdmin = req.authUser!.roleCode === 'super_admin';
      const adminCountyId = req.authUser!.countyId;

      const [
        allUsers,
        allUserRoles,
        allRoles,
        approvalRows,
        auditRows,
        allCounties,
        allDistricts,
        allLocalities,
        allListings,
        allOrders,
        allJobs,
        allFarms,
        allCoops,
        allWarehouses,
        allMovements,
        allSupplies,
        allAdvisories,
        auditCountRow,
      ] = await Promise.all([
        db.select().from(profiles).orderBy(desc(profiles.createdAt)),
        db.select().from(userRoles).where(eq(userRoles.isActive, true)),
        db.select().from(roles).orderBy(roles.name),
        db.select().from(userApprovals).orderBy(desc(userApprovals.submittedAt)),
        db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(120),
        db.select().from(counties).orderBy(counties.name),
        db.select().from(districts),
        db.select().from(localities),
        db.select().from(listings).orderBy(desc(listings.createdAt)),
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(transportJobs).orderBy(desc(transportJobs.createdAt)),
        db.select().from(farms).orderBy(desc(farms.createdAt)),
        db.select().from(cooperatives).orderBy(desc(cooperatives.createdAt)),
        db.select().from(warehouses),
        db.select().from(warehouseMovements).orderBy(desc(warehouseMovements.recordedAt)),
        db.select().from(supplierProducts).orderBy(desc(supplierProducts.createdAt)),
        db.select().from(extensionRecords).orderBy(desc(extensionRecords.createdAt)),
        db.select({ cnt: sql<number>`count(*)::int` }).from(auditLogs),
      ]);

      const roleById = new Map(allRoles.map((r) => [r.id, r.code as RoleCode]));
      const roleByUser = new Map<string, RoleCode>();
      for (const ur of allUserRoles) {
        if (!roleByUser.has(ur.userId)) {
          roleByUser.set(ur.userId, roleById.get(ur.roleId) ?? 'farmer');
        }
      }

      const approvalRecordByUser = new Map<string, typeof userApprovals.$inferSelect>();
      for (const a of approvalRows) {
        if (!approvalRecordByUser.has(a.userId)) {
          approvalRecordByUser.set(a.userId, a);
        }
      }

      const countyMap = new Map(allCounties.map((c) => [c.id, c]));
      const districtMap = new Map(allDistricts.map((d) => [d.id, d.name]));
      const userMap = new Map(allUsers.map((u) => [u.id, u]));
      const warehouseMap = new Map(allWarehouses.map((w) => [w.id, w]));

      // County Admins must have an explicit county assignment; without one they cannot view national data
      const visibleUsers = isSuperAdmin
        ? allUsers
        : adminCountyId
          ? allUsers.filter((u) => u.countyId === adminCountyId)
          : [];

      const visibleApprovals = approvalRows.filter((a) => {
        const applicant = userMap.get(a.userId);
        const reqRole = roleByUser.get(a.userId) ?? 'farmer';
        if (isSuperAdmin) return true;
        if (!adminCountyId) return false;
        if (reqRole === 'county_admin' || reqRole === 'super_admin') return false;
        return applicant?.countyId === adminCountyId;
      });

      const enrichedUsers = visibleUsers.map((u) => {
        const roleCode = roleByUser.get(u.id) ?? 'farmer';
        const approvalRec = approvalRecordByUser.get(u.id);
        const approvalStatus =
          roleCode === 'super_admin' ? 'approved' : approvalRec?.status ?? 'pending';
        const countyObj = u.countyId ? countyMap.get(u.countyId) : null;
        const resolvedDistrictName =
          u.districtName || (u.districtId ? districtMap.get(u.districtId) ?? '' : '');

        return {
          ...sanitizeProfileRow(u, roleCode, approvalStatus),
          districtName: resolvedDistrictName,
          countyName: countyObj?.name ?? 'Unassigned',
          approvalId: approvalRec?.id ?? null,
          reviewNotes: approvalRec?.reviewNotes ?? '',
          reviewedAt: approvalRec?.reviewedAt ?? null,
        };
      });

      const pendingApprovalsCount = enrichedUsers.filter(
        (u) => u.isActive && u.approvalStatus === 'pending'
      ).length;
      const approvedUsersCount = enrichedUsers.filter(
        (u) => u.isActive && u.approvalStatus === 'approved'
      ).length;
      const rejectedUsersCount = enrichedUsers.filter(
        (u) => u.isActive && u.approvalStatus === 'rejected'
      ).length;
      const suspendedUsersCount = enrichedUsers.filter((u) => !u.isActive).length;

      // All 9 roles breakdown from live Neon data
      const roleBreakdown = allRoles.map((r) => {
        const members = enrichedUsers.filter((u) => u.roleCode === r.code);
        return {
          code: r.code as RoleCode,
          name: r.name,
          requiresApproval: r.requiresApproval,
          totalCount: members.length,
          approvedCount: members.filter((m) => m.isActive && m.approvalStatus === 'approved').length,
          pendingCount: members.filter((m) => m.isActive && m.approvalStatus === 'pending').length,
          suspendedCount: members.filter((m) => !m.isActive).length,
        };
      });

      // Live County distribution across all 15 counties
      const countyBreakdown = allCounties.map((c) => {
        const userCount = enrichedUsers.filter((u) => u.countyId === c.id).length;
        const listingCount = allListings.filter(
          (l) => l.countyId === c.id && l.status === 'active'
        ).length;
        const districtCount = allDistricts.filter((d) => d.countyId === c.id).length;
        const localityCount = allLocalities.filter((l) => l.countyId === c.id).length;
        return {
          id: c.id,
          name: c.name,
          region: c.region,
          isInitialFocus: c.isInitialFocus,
          userCount,
          listingCount,
          districtCount,
          localityCount,
        };
      });

      const scopedListings = isSuperAdmin
        ? allListings
        : adminCountyId
          ? allListings.filter((l) => l.countyId === adminCountyId)
          : [];
      const scopedFarms = isSuperAdmin
        ? allFarms
        : adminCountyId
          ? allFarms.filter((f) => f.countyId === adminCountyId)
          : [];
      const scopedCoops = isSuperAdmin
        ? allCoops
        : adminCountyId
          ? allCoops.filter((c) => c.countyId === adminCountyId)
          : [];
      const scopedOrders = isSuperAdmin
        ? allOrders
        : adminCountyId
          ? allOrders.filter((o) => {
              const seller = userMap.get(o.sellerId);
              const buyer = userMap.get(o.buyerId);
              return seller?.countyId === adminCountyId || buyer?.countyId === adminCountyId;
            })
          : [];
      const scopedJobs = isSuperAdmin
        ? allJobs
        : adminCountyId
          ? allJobs.filter((j) => userMap.get(j.requesterId)?.countyId === adminCountyId)
          : [];
      const scopedMovements = isSuperAdmin
        ? allMovements
        : adminCountyId
          ? allMovements.filter((m) => warehouseMap.get(m.warehouseId)?.countyId === adminCountyId)
          : [];
      const scopedSupplies = isSuperAdmin
        ? allSupplies
        : adminCountyId
          ? allSupplies.filter((s) => userMap.get(s.supplierId)?.countyId === adminCountyId)
          : [];
      const scopedAdvisories = isSuperAdmin
        ? allAdvisories
        : adminCountyId
          ? allAdvisories.filter((a) => a.countyId === adminCountyId)
          : [];

      const avatarFor = (u?: typeof profiles.$inferSelect | null) =>
        u ? buildAvatarUrl(u.id, u.avatarUpdatedAt, Boolean(u.avatarData)) : null;

      res.json({
        summary: {
          totalUsers: enrichedUsers.length,
          pendingApprovals: pendingApprovalsCount,
          approvedUsers: approvedUsersCount,
          rejectedUsers: rejectedUsersCount,
          suspendedUsers: suspendedUsersCount,
          activeListings: scopedListings.filter((l) => l.status === 'active').length,
          totalOrders: scopedOrders.length,
          openTransportJobs: scopedJobs.filter((j) => j.status === 'requested').length,
          totalFarms: scopedFarms.length,
          totalCooperatives: scopedCoops.length,
          totalAuditEvents: auditCountRow[0]?.cnt ?? auditRows.length,
        },
        roleBreakdown,
        countyBreakdown,
        operationalRecords: {
          listings: scopedListings.slice(0, 30).map((l) => {
            const seller = userMap.get(l.sellerId);
            return {
              id: l.id,
              cropName: l.cropName,
              quantity: l.quantity,
              unit: l.unit,
              pricePerUnit: l.pricePerUnit,
              status: l.status,
              moderationReason: l.moderationReason,
              countyName: countyMap.get(l.countyId)?.name ?? 'Liberia',
              sellerName: seller?.fullName ?? 'Seller',
              sellerAvatarUrl: avatarFor(seller),
              createdAt: l.createdAt,
            };
          }),
          orders: scopedOrders.slice(0, 30).map((o) => {
            const buyer = userMap.get(o.buyerId);
            const seller = userMap.get(o.sellerId);
            return {
              id: o.id,
              orderCode: o.orderCode,
              productName: o.productName,
              totalValue: o.totalValue,
              orderStatus: o.orderStatus,
              notes: o.notes,
              buyerName: buyer?.fullName ?? 'Buyer',
              buyerAvatarUrl: avatarFor(buyer),
              sellerName: seller?.fullName ?? 'Seller',
              sellerAvatarUrl: avatarFor(seller),
              createdAt: o.createdAt,
            };
          }),
          transportJobs: scopedJobs.slice(0, 30).map((j) => {
            const reqUser = userMap.get(j.requesterId);
            const transUser = j.transporterId ? userMap.get(j.transporterId) : null;
            return {
              id: j.id,
              pickupLocation: j.pickupLocation,
              destination: j.destination,
              produceType: j.produceType,
              quotedFee: j.quotedFee,
              status: j.status,
              handlingNotes: j.handlingNotes,
              requesterName: reqUser?.fullName ?? 'Shipper',
              requesterAvatarUrl: avatarFor(reqUser),
              transporterName: transUser?.fullName ?? null,
              transporterAvatarUrl: avatarFor(transUser),
              createdAt: j.createdAt,
            };
          }),
          farms: scopedFarms.slice(0, 30).map((f) => {
            const owner = userMap.get(f.ownerId);
            return {
              id: f.id,
              name: f.name,
              sizeAcres: f.sizeAcres,
              primaryCrops: f.primaryCrops,
              countyName: countyMap.get(f.countyId)?.name ?? 'Liberia',
              ownerName: owner?.fullName ?? 'Farmer',
              ownerAvatarUrl: avatarFor(owner),
            };
          }),
          warehouseMovements: scopedMovements.slice(0, 30).map((m) => {
            const wh = warehouseMap.get(m.warehouseId);
            const op = userMap.get(m.operatorId);
            return {
              id: m.id,
              facilityName: wh?.name ?? 'Depot',
              cropName: m.cropName,
              quantityKg: m.quantityKg,
              movementType: m.movementType,
              countyName: wh?.countyId ? countyMap.get(wh.countyId)?.name ?? 'Liberia' : 'Liberia',
              operatorName: op?.fullName ?? 'Operator',
              operatorAvatarUrl: avatarFor(op),
              recordedAt: m.recordedAt,
            };
          }),
          cooperatives: scopedCoops.slice(0, 30).map((c) => {
            const mgr = userMap.get(c.adminUserId);
            return {
              id: c.id,
              name: c.name,
              focusCommodities: c.focusCommodities,
              countyName: c.countyId ? countyMap.get(c.countyId)?.name ?? 'Liberia' : 'Liberia',
              managerName: mgr?.fullName ?? 'Cooperative Lead',
              managerAvatarUrl: avatarFor(mgr),
            };
          }),
          supplies: scopedSupplies.slice(0, 30).map((s) => {
            const sup = userMap.get(s.supplierId);
            return {
              id: s.id,
              name: s.name,
              category: s.category,
              pricePerUnit: s.pricePerUnit,
              stockQuantity: s.stockQuantity,
              supplierName: sup?.fullName ?? 'Supplier',
              supplierAvatarUrl: avatarFor(sup),
            };
          }),
          advisories: scopedAdvisories.slice(0, 30).map((a) => {
            const officer = userMap.get(a.officerId);
            return {
              id: a.id,
              subjectName: a.subjectName,
              severity: a.severity,
              countyName: a.countyId ? countyMap.get(a.countyId)?.name ?? 'National' : 'National',
              authorName: officer?.fullName ?? 'Extension Officer',
              authorAvatarUrl: avatarFor(officer),
              recordedDate: a.recordedDate,
            };
          }),
        },
        users: enrichedUsers,
        approvals: visibleApprovals.map((a) => {
          const applicant = userMap.get(a.userId);
          const requestedRoleCode = roleByUser.get(a.userId) ?? 'farmer';
          const countyObj = applicant?.countyId ? countyMap.get(applicant.countyId) : null;
          const resolvedDistrict =
            applicant?.districtName ||
            (applicant?.districtId ? districtMap.get(applicant.districtId) ?? '' : '');
          const reviewer = a.reviewedBy ? userMap.get(a.reviewedBy) : null;
          return {
            ...a,
            requestedRoleCode,
            applicantName: applicant?.fullName ?? 'Applicant',
            applicantEmail: applicant?.email ?? '',
            applicantPhone: applicant?.phone ?? '',
            applicantOrg: applicant?.organizationName ?? '',
            applicantDistrictName: resolvedDistrict,
            applicantCommunityName: applicant?.communityName ?? '',
            applicantBio: applicant?.bio ?? '',
            applicantRoleMetadata:
              applicant?.roleMetadata && typeof applicant.roleMetadata === 'object'
                ? (applicant.roleMetadata as Record<string, unknown>)
                : {},
            applicantIsActive: applicant?.isActive ?? true,
            applicantAvatarUrl: avatarFor(applicant),
            countyName: countyObj?.name ?? 'Unassigned',
            reviewerName: reviewer?.fullName ?? null,
          };
        }),
        auditLogs: (isSuperAdmin
          ? auditRows
          : adminCountyId
            ? auditRows.filter((log) => {
                const actor = log.actorId ? userMap.get(log.actorId) : null;
                if (actor?.countyId === adminCountyId) return true;
                const meta =
                  log.metadata && typeof log.metadata === 'object'
                    ? (log.metadata as Record<string, unknown>)
                    : {};
                if (meta.countyId === adminCountyId) return true;
                const targetUser = userMap.get(log.targetId);
                return targetUser?.countyId === adminCountyId;
              })
            : []
        )
          .slice(0, 60)
          .map((log) => {
            const actor = log.actorId ? userMap.get(log.actorId) : null;
            return {
              ...log,
              actorName: actor?.fullName ?? 'System',
              actorAvatarUrl: avatarFor(actor),
            };
          }),
      });
    }
  );

  router.post(
    '/admin/approvals/:id/decision',
    requireRoles(['county_admin', 'super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const approvalId = req.params.id;
      if (!isUuid(approvalId)) {
        res.status(400).json({ error: 'Invalid approval ID.' });
        return;
      }
      const { decision, reviewNotes } = req.body ?? {};
      if (!['approved', 'rejected'].includes(decision)) {
        res.status(400).json({ error: 'Decision must be approved or rejected.' });
        return;
      }

      const [approval] = await db
        .select()
        .from(userApprovals)
        .where(eq(userApprovals.id, approvalId))
        .limit(1);

      if (!approval) {
        res.status(404).json({ error: 'Approval request not found.' });
        return;
      }

      if (approval.userId === req.authUser!.id) {
        res.status(403).json({ error: 'Administrators cannot approve or reject their own account.' });
        return;
      }

      const [applicant] = await db
        .select({ countyId: profiles.countyId })
        .from(profiles)
        .where(eq(profiles.id, approval.userId))
        .limit(1);

      const targetInfo = await resolveUserRoleAndApproval(approval.userId);
      if (req.authUser!.roleCode === 'county_admin') {
        if (targetInfo.roleCode === 'county_admin' || targetInfo.roleCode === 'super_admin') {
          res.status(403).json({ error: 'Only Super Administrator can approve admin accounts.' });
          return;
        }
        if (!req.authUser!.countyId || applicant?.countyId !== req.authUser!.countyId) {
          res.status(403).json({
            error: 'County Administrators can only approve or reject applicants registered in their assigned county.',
          });
          return;
        }
      }

      const trimmedNotes = typeof reviewNotes === 'string' ? reviewNotes.trim() : '';

      await db.transaction(async (tx) => {
        await tx
          .update(userApprovals)
          .set({
            status: decision,
            reviewedBy: req.authUser!.id,
            reviewNotes: trimmedNotes,
            reviewedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(userApprovals.id, approvalId));

        await tx.insert(notifications).values({
          userId: approval.userId,
          title:
            decision === 'approved'
              ? 'Role Verification Approved'
              : 'Role Verification Declined',
          body:
            decision === 'approved'
              ? `Your ${targetInfo.roleCode.replace('_', ' ')} workspace is now verified and active.`
              : `Your verification request was declined. Notes: ${trimmedNotes || 'Contact county admin.'}`,
          category: 'approval',
        });

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: `APPROVAL_${decision.toUpperCase()}`,
          targetType: 'user_approval',
          targetId: approvalId,
          metadata: {
            targetUserId: approval.userId,
            roleCode: targetInfo.roleCode,
            countyId: applicant?.countyId ?? null,
            reviewNotes: trimmedNotes,
          },
        });
      });

      res.json({ ok: true });
    }
  );

  router.patch(
    '/admin/users/:id/status',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const userId = req.params.id;
      if (!isUuid(userId)) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }

      const { isActive, roleCode, countyId, approvalDecision, reviewNotes } = req.body ?? {};

      if (userId === req.authUser!.id) {
        if (isActive === false) {
          res.status(400).json({ error: 'Super Administrator cannot suspend their own account.' });
          return;
        }
        if (typeof roleCode === 'string') {
          res.status(403).json({ error: 'Administrators cannot modify their own role assignment.' });
          return;
        }
        if (approvalDecision !== undefined) {
          res.status(403).json({ error: 'Administrators cannot approve or reject their own account.' });
          return;
        }
      }

      const [targetUser] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, userId))
        .limit(1);
      if (!targetUser) {
        res.status(404).json({ error: 'User profile not found.' });
        return;
      }

      if (typeof isActive === 'boolean') {
        await db
          .update(profiles)
          .set({ isActive, updatedAt: new Date() })
          .where(eq(profiles.id, userId));

        await db.insert(notifications).values({
          userId,
          title: isActive ? 'Account Reinstated' : 'Account Suspended',
          body: isActive
            ? 'Your AgriBridge Liberia account has been reinstated by Super Admin.'
            : `Your AgriBridge Liberia account has been suspended. ${typeof reviewNotes === 'string' && reviewNotes.trim() ? reviewNotes.trim() : ''}`,
          category: 'account',
        });

        await logAudit(
          req.authUser!.id,
          isActive ? 'USER_REINSTATED' : 'USER_SUSPENDED',
          'profile',
          userId,
          { email: targetUser.email, reviewNotes: reviewNotes ?? '' }
        );
      }

      if (typeof countyId === 'string') {
        if (!isUuid(countyId)) {
          res.status(400).json({ error: 'Valid countyId is required.' });
          return;
        }
        const [countyRow] = await db
          .select()
          .from(counties)
          .where(eq(counties.id, countyId))
          .limit(1);
        if (!countyRow) {
          res.status(404).json({ error: 'Selected county not found.' });
          return;
        }
        const countyChanged = targetUser.countyId !== countyRow.id;
        await db
          .update(profiles)
          .set({
            countyId: countyRow.id,
            ...(countyChanged
              ? { districtId: null, localityId: null, districtName: '', communityName: '' }
              : {}),
            updatedAt: new Date(),
          })
          .where(eq(profiles.id, userId));

        await logAudit(req.authUser!.id, 'USER_COUNTY_UPDATED', 'profile', userId, {
          countyId: countyRow.id,
          countyName: countyRow.name,
        });
      }

      if (approvalDecision === 'approved' || approvalDecision === 'rejected') {
        const [existingApproval] = await db
          .select()
          .from(userApprovals)
          .where(eq(userApprovals.userId, userId))
          .orderBy(desc(userApprovals.submittedAt))
          .limit(1);

        if (existingApproval) {
          await db
            .update(userApprovals)
            .set({
              status: approvalDecision,
              reviewedBy: req.authUser!.id,
              reviewNotes: typeof reviewNotes === 'string' ? reviewNotes.trim() : '',
              reviewedAt: new Date(),
              updatedAt: new Date(),
            })
            .where(eq(userApprovals.id, existingApproval.id));
        } else {
          await db.insert(userApprovals).values({
            userId,
            status: approvalDecision,
            reviewedBy: req.authUser!.id,
            reviewNotes: typeof reviewNotes === 'string' ? reviewNotes.trim() : '',
            reviewedAt: new Date(),
          });
        }

        await logAudit(
          req.authUser!.id,
          `APPROVAL_${approvalDecision.toUpperCase()}`,
          'user_approval',
          existingApproval?.id ?? userId,
          { targetUserId: userId, reviewNotes: reviewNotes ?? '' }
        );
      }

      if (typeof roleCode === 'string' && PLATFORM_ROLES.some((r) => r.code === roleCode)) {
        const [roleRow] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
        if (roleRow) {
          await db
            .update(userRoles)
            .set({ isActive: false })
            .where(eq(userRoles.userId, userId));
          await db.insert(userRoles).values({
            userId,
            roleId: roleRow.id,
            assignedBy: req.authUser!.id,
            isActive: true,
          });
          await logAudit(req.authUser!.id, 'USER_ROLE_UPDATED', 'profile', userId, {
            roleCode,
          });
        }
      }

      res.json({ ok: true });
    }
  );

  // Super Admin Provisioning of County Administrators with Explicit County Assignment
  router.post(
    '/admin/county-admins',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const { fullName, email, phone, password, countyId, districtId, organizationName } =
        req.body ?? {};

      if (typeof fullName !== 'string' || fullName.trim().length < 2) {
        res.status(400).json({ error: 'Full name is required.' });
        return;
      }
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ error: 'Valid email address is required.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 8) {
        res.status(400).json({ error: 'Initial password must be at least 8 characters.' });
        return;
      }
      const geo = await validateGeographicHierarchy(
        db,
        { countyId, districtId },
        { requireCounty: true }
      );
      if (!geo.valid || !geo.countyId) {
        res.status(400).json({ error: geo.error || 'Explicit County assignment is required for County Admin.' });
        return;
      }

      const [assignedCounty] = await db
        .select()
        .from(counties)
        .where(eq(counties.id, geo.countyId))
        .limit(1);
      if (!assignedCounty) {
        res.status(404).json({ error: 'Assigned county not found.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const [existingUser] = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.email, normalizedEmail))
        .limit(1);
      if (existingUser) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const [countyAdminRole] = await db
        .select()
        .from(roles)
        .where(eq(roles.code, 'county_admin'))
        .limit(1);
      if (!countyAdminRole) {
        res.status(500).json({ error: 'County Administrator role missing in database.' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const [created] = await db
        .insert(profiles)
        .values({
          fullName: fullName.trim(),
          email: normalizedEmail,
          phone: typeof phone === 'string' ? phone.trim() : '',
          passwordHash,
          countyId: assignedCounty.id,
          districtId: geo.districtId,
          districtName: geo.districtName,
          organizationName:
            typeof organizationName === 'string' && organizationName.trim()
              ? organizationName.trim()
              : `${assignedCounty.name} County Agricultural Office`,
          bio: `County Administrator for ${assignedCounty.name} County`,
          roleMetadata: { primaryRoleCode: 'county_admin', assignedCountyId: assignedCounty.id },
          isActive: true,
        })
        .returning();

      await db.insert(userRoles).values({
        userId: created.id,
        roleId: countyAdminRole.id,
        assignedBy: req.authUser!.id,
        isActive: true,
      });

      await db.insert(userApprovals).values({
        userId: created.id,
        status: 'approved',
        reviewedBy: req.authUser!.id,
        reviewedAt: new Date(),
        reviewNotes: `Provisioned by Super Administrator for ${assignedCounty.name} County`,
      });

      await db.insert(notifications).values({
        userId: created.id,
        title: `County Admin Assignment: ${assignedCounty.name}`,
        body: `Your County Administrator account for ${assignedCounty.name} County is active.`,
        category: 'account',
      });

      await logAudit(req.authUser!.id, 'COUNTY_ADMIN_PROVISIONED', 'profile', created.id, {
        email: normalizedEmail,
        countyId: assignedCounty.id,
        countyName: assignedCounty.name,
      });

      res.status(201).json({
        user: {
          ...sanitizeProfileRow(created, 'county_admin', 'approved'),
          countyName: assignedCounty.name,
        },
      });
    }
  );

  // Super Admin Provisioning for Non-Public Operational Accounts (County Admin, Extension Officer, Warehouse Operator)
  router.post(
    '/admin/staff',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        fullName,
        email,
        phone,
        password,
        roleCode,
        countyId,
        districtId,
        organizationName,
      } = req.body ?? {};

      const PROVISIONED_ROLES = new Set<RoleCode>([
        'county_admin',
        'extension_officer',
        'warehouse_operator',
      ]);
      if (typeof roleCode !== 'string' || !PROVISIONED_ROLES.has(roleCode as RoleCode)) {
        res.status(400).json({
          error: 'Provisioned staff role must be county_admin, extension_officer, or warehouse_operator.',
        });
        return;
      }
      if (typeof fullName !== 'string' || fullName.trim().length < 2) {
        res.status(400).json({ error: 'Full name is required.' });
        return;
      }
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ error: 'Valid email address is required.' });
        return;
      }
      if (typeof password !== 'string' || password.length < 8) {
        res.status(400).json({ error: 'Initial password must be at least 8 characters.' });
        return;
      }

      const geo = await validateGeographicHierarchy(
        db,
        { countyId, districtId },
        { requireCounty: true }
      );
      if (!geo.valid || !geo.countyId) {
        res.status(400).json({ error: geo.error || 'Explicit county assignment is required.' });
        return;
      }

      const [assignedCounty] = await db
        .select()
        .from(counties)
        .where(eq(counties.id, geo.countyId))
        .limit(1);
      if (!assignedCounty) {
        res.status(404).json({ error: 'Assigned county not found.' });
        return;
      }

      const normalizedEmail = email.trim().toLowerCase();
      const [existingUser] = await db
        .select({ id: profiles.id })
        .from(profiles)
        .where(eq(profiles.email, normalizedEmail))
        .limit(1);
      if (existingUser) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const [staffRole] = await db.select().from(roles).where(eq(roles.code, roleCode)).limit(1);
      if (!staffRole) {
        res.status(500).json({ error: 'Selected role missing in database.' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const created = await db.transaction(async (tx) => {
        const [profileRow] = await tx
          .insert(profiles)
          .values({
            fullName: fullName.trim(),
            email: normalizedEmail,
            phone: typeof phone === 'string' ? phone.trim() : '',
            passwordHash,
            countyId: assignedCounty.id,
            districtId: geo.districtId,
            districtName: geo.districtName,
            organizationName:
              typeof organizationName === 'string' && organizationName.trim()
                ? organizationName.trim()
                : `${assignedCounty.name} ${staffRole.name}`,
            bio: `${staffRole.name} assigned to ${assignedCounty.name} County`,
            roleMetadata: { primaryRoleCode: roleCode, assignedCountyId: assignedCounty.id },
            isActive: true,
          })
          .returning();

        await tx.insert(userRoles).values({
          userId: profileRow.id,
          roleId: staffRole.id,
          assignedBy: req.authUser!.id,
          isActive: true,
        });

        await tx.insert(userApprovals).values({
          userId: profileRow.id,
          status: 'approved',
          reviewedBy: req.authUser!.id,
          reviewedAt: new Date(),
          reviewNotes: `Provisioned by Super Administrator for ${assignedCounty.name} County`,
        });

        await tx.insert(notifications).values({
          userId: profileRow.id,
          title: `${staffRole.name} Account Provisioned`,
          body: `Your ${staffRole.name} workspace for ${assignedCounty.name} County is active.`,
          category: 'account',
        });

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: 'STAFF_ACCOUNT_PROVISIONED',
          targetType: 'profile',
          targetId: profileRow.id,
          metadata: {
            email: normalizedEmail,
            roleCode,
            countyId: assignedCounty.id,
            countyName: assignedCounty.name,
          },
        });

        return profileRow;
      });

      res.status(201).json({
        user: {
          ...sanitizeProfileRow(created, roleCode as RoleCode, 'approved'),
          countyName: assignedCounty.name,
        },
      });
    }
  );

  registerExtendedWorkspaceRoutes(router);
  registerFarmerWorkspaceRoutes(router);
  registerPhase5TransactionRoutes(router);
  registerPublicWebsiteRoutes(router);

  return router;
}
