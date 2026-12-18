import type { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import {
  auditLogs,
  contactEnquiries,
  cooperatives,
  counties,
  farms,
  listings,
  marketPriceObservations,
  notifications,
  profiles,
  roles,
  teamMembers,
  userApprovals,
  userRoles,
  vehicles,
} from '../db/schema.ts';
import {
  requireApprovedUser,
  requireRoles,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import { buildAvatarUrl, validateAndExtractAvatar } from './avatarUtils.ts';
import { isValidUuid } from './geoValidation.ts';

function inferDefaultBusinessCategory(roleCode: string, currentCategory: string): string {
  if (currentCategory && currentCategory.trim()) return currentCategory.trim();
  switch (roleCode) {
    case 'buyer':
      return 'Agricultural buyers';
    case 'supplier':
      return 'Agricultural service companies';
    case 'warehouse_operator':
      return 'Produce aggregators';
    case 'cooperative':
      return 'Produce aggregators';
    default:
      return 'Other relevant agribusiness organizations';
  }
}

export function buildTeamPhotoUrl(
  memberId: string,
  photoUpdatedAt: Date | null,
  hasPhoto: boolean
): string | null {
  if (!hasPhoto) return null;
  const ver = photoUpdatedAt ? photoUpdatedAt.getTime() : 1;
  return `/api/team/${memberId}/photo?v=${ver}`;
}

export function registerPublicWebsiteRoutes(router: Router): void {
  // ============================================================================
  // PUBLIC NATIONAL AGRICULTURAL DIRECTORIES (Approved Accounts Only — Safe Fields)
  // ============================================================================
  router.get('/directories', async (_req, res) => {
    const db = getDb();
    if (!db) {
      res.json({
        farmers: [],
        cooperatives: [],
        businesses: [],
        transporters: [],
      });
      return;
    }

    const [
      allProfiles,
      allUserRoles,
      allRoles,
      allApprovals,
      allCounties,
      allFarms,
      allListings,
      allCoops,
      allVehicles,
    ] = await Promise.all([
      db.select().from(profiles).where(eq(profiles.isActive, true)).orderBy(asc(profiles.fullName)),
      db.select().from(userRoles).where(eq(userRoles.isActive, true)),
      db.select().from(roles),
      db.select().from(userApprovals).orderBy(desc(userApprovals.submittedAt)),
      db.select().from(counties),
      db.select().from(farms).where(eq(farms.status, 'active')),
      db.select().from(listings).where(eq(listings.status, 'active')),
      db.select().from(cooperatives).orderBy(asc(cooperatives.name)),
      db.select().from(vehicles),
    ]);

    const roleById = new Map(allRoles.map((r) => [r.id, r.code]));
    const roleByUser = new Map<string, string>();
    for (const ur of allUserRoles) {
      const code = roleById.get(ur.roleId);
      if (code) roleByUser.set(ur.userId, code);
    }

    const approvalByUser = new Map<string, string>();
    for (const ap of allApprovals) {
      if (!approvalByUser.has(ap.userId)) {
        approvalByUser.set(ap.userId, ap.status);
      }
    }

    const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));

    const approvedProfiles = allProfiles.filter(
      (p) => approvalByUser.get(p.id) === 'approved'
    );

    const farmers = approvedProfiles
      .filter((p) => roleByUser.get(p.id) === 'farmer')
      .map((p) => {
        const userFarms = allFarms.filter((f) => f.ownerId === p.id);
        const userListings = allListings.filter((l) => l.sellerId === p.id);
        const cropsSet = new Set<string>();
        for (const f of userFarms) {
          f.primaryCrops
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean)
            .forEach((c) => cropsSet.add(c));
        }
        for (const l of userListings) {
          cropsSet.add(l.cropName);
        }
        return {
          id: p.id,
          fullName: p.fullName,
          organizationName: p.organizationName,
          countyId: p.countyId,
          countyName: p.countyId ? countyMap.get(p.countyId) ?? 'Liberia' : 'Liberia',
          districtName: p.districtName,
          communityName: p.communityName,
          bio: p.bio,
          avatarUrl: buildAvatarUrl(p.id, p.avatarUpdatedAt, Boolean(p.avatarData)),
          farmsCount: userFarms.length,
          activeListingsCount: userListings.length,
          crops: Array.from(cropsSet),
        };
      });

    const approvedCoopUsers = new Set(
      approvedProfiles.filter((p) => roleByUser.get(p.id) === 'cooperative').map((p) => p.id)
    );
    const profileMap = new Map(approvedProfiles.map((p) => [p.id, p]));

    const publicCooperatives = allCoops
      .filter((c) => approvedCoopUsers.has(c.adminUserId) || profileMap.has(c.adminUserId))
      .map((c) => {
        const mgr = profileMap.get(c.adminUserId);
        return {
          id: c.id,
          name: c.name,
          countyId: c.countyId ?? mgr?.countyId ?? null,
          countyName: c.countyId
            ? countyMap.get(c.countyId) ?? 'Liberia'
            : mgr?.countyId
              ? countyMap.get(mgr.countyId) ?? 'Liberia'
              : 'Liberia',
          districtName: c.districtName || mgr?.districtName || '',
          communityName: c.communityName || mgr?.communityName || '',
          focusCommodities: c.focusCommodities,
          description: c.description,
          managerName: mgr?.fullName ?? 'Cooperative Lead',
          managerAvatarUrl: mgr
            ? buildAvatarUrl(mgr.id, mgr.avatarUpdatedAt, Boolean(mgr.avatarData))
            : null,
        };
      });

    const businessRoles = new Set(['buyer', 'supplier', 'warehouse_operator', 'cooperative']);
    const businesses = approvedProfiles
      .filter((p) => {
        const r = roleByUser.get(p.id) ?? '';
        return businessRoles.has(r) || Boolean(p.businessCategory && p.businessCategory.trim());
      })
      .map((p) => {
        const rCode = roleByUser.get(p.id) ?? 'buyer';
        return {
          id: p.id,
          displayName: p.organizationName?.trim() || p.fullName,
          contactName: p.fullName,
          roleCode: rCode,
          businessCategory: inferDefaultBusinessCategory(rCode, p.businessCategory),
          countyId: p.countyId,
          countyName: p.countyId ? countyMap.get(p.countyId) ?? 'Liberia' : 'Liberia',
          districtName: p.districtName,
          communityName: p.communityName,
          bio: p.bio,
          avatarUrl: buildAvatarUrl(p.id, p.avatarUpdatedAt, Boolean(p.avatarData)),
        };
      });

    const transporters = approvedProfiles
      .filter((p) => roleByUser.get(p.id) === 'transporter')
      .map((p) => {
        const fleet = allVehicles.filter((v) => v.transporterId === p.id);
        return {
          id: p.id,
          fullName: p.fullName,
          organizationName: p.organizationName,
          countyId: p.countyId,
          countyName: p.countyId ? countyMap.get(p.countyId) ?? 'Liberia' : 'Liberia',
          districtName: p.districtName,
          communityName: p.communityName,
          bio: p.bio,
          avatarUrl: buildAvatarUrl(p.id, p.avatarUpdatedAt, Boolean(p.avatarData)),
          vehicleCount: fleet.length,
          vehicles: fleet.map((v) => ({
            id: v.id,
            vehicleName: v.vehicleName,
            vehicleType: v.vehicleType,
            carryingCapacity: v.carryingCapacity,
            capacityUnit: v.capacityUnit,
            operatingArea: v.operatingArea,
            availabilityStatus: v.availabilityStatus,
          })),
        };
      });

    res.json({
      farmers,
      cooperatives: publicCooperatives,
      businesses,
      transporters,
    });
  });

  // ============================================================================
  // MARKET PRICE INTELLIGENCE (Live Neon Observations Only)
  // ============================================================================
  router.get('/market-prices', async (_req, res) => {
    const db = getDb();
    if (!db) {
      res.json({ observations: [] });
      return;
    }

    const [rows, allCounties, allProfiles] = await Promise.all([
      db
        .select()
        .from(marketPriceObservations)
        .orderBy(desc(marketPriceObservations.observationDate), desc(marketPriceObservations.createdAt))
        .limit(200),
      db.select().from(counties),
      db.select().from(profiles),
    ]);

    const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    res.json({
      observations: rows.map((r) => {
        const submitter = r.submittedById ? profileMap.get(r.submittedById) : null;
        return {
          ...r,
          countyName: r.countyId ? countyMap.get(r.countyId) ?? 'Liberia' : 'National',
          submitterName: submitter?.fullName ?? 'Field Observer',
        };
      }),
    });
  });

  router.post('/market-prices', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const {
      productName,
      categorySlug,
      countyId,
      marketLocation,
      pricePerUnit,
      unit,
      currency,
      observationDate,
      sourceName,
      notes,
    } = req.body ?? {};

    const numPrice = Number(pricePerUnit);
    if (
      typeof productName !== 'string' ||
      productName.trim().length < 2 ||
      !(numPrice > 0) ||
      typeof marketLocation !== 'string' ||
      !marketLocation.trim()
    ) {
      res.status(400).json({
        error: 'Product name, market location, and positive price are required.',
      });
      return;
    }

    const resolvedCountyId = countyId && isValidUuid(countyId) ? countyId : null;
    const isAuthority = ['super_admin', 'county_admin', 'extension_officer'].includes(
      req.authUser!.roleCode
    );
    const todayIso = new Date().toISOString().slice(0, 10);

    const [created] = await db
      .insert(marketPriceObservations)
      .values({
        productName: productName.trim(),
        categorySlug:
          typeof categorySlug === 'string' && categorySlug.trim()
            ? categorySlug.trim()
            : 'grains-cereals',
        countyId: resolvedCountyId,
        marketLocation: marketLocation.trim(),
        pricePerUnit: numPrice.toFixed(2),
        unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'kg',
        currency: currency === 'LRD' ? 'LRD' : 'USD',
        observationDate:
          typeof observationDate === 'string' && observationDate.trim()
            ? observationDate.trim()
            : todayIso,
        sourceName:
          typeof sourceName === 'string' && sourceName.trim()
            ? sourceName.trim()
            : req.authUser!.fullName,
        verificationStatus: isAuthority ? 'verified' : 'submitted',
        notes: typeof notes === 'string' ? notes.trim() : '',
        submittedById: req.authUser!.id,
        verifiedById: isAuthority ? req.authUser!.id : null,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: req.authUser!.id,
      action: 'MARKET_PRICE_OBSERVATION_CREATED',
      targetType: 'market_price_observation',
      targetId: created.id,
      metadata: {
        productName: created.productName,
        pricePerUnit: created.pricePerUnit,
        currency: created.currency,
        verificationStatus: created.verificationStatus,
      },
    });

    res.status(201).json({ observation: created });
  });

  router.patch(
    '/market-prices/:id/verify',
    requireRoles(['county_admin', 'super_admin', 'extension_officer']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid price observation ID.' });
        return;
      }
      const { verificationStatus } = req.body ?? {};
      if (!['verified', 'submitted'].includes(verificationStatus)) {
        res.status(400).json({ error: 'Verification status must be verified or submitted.' });
        return;
      }

      const [updated] = await db
        .update(marketPriceObservations)
        .set({
          verificationStatus,
          verifiedById: verificationStatus === 'verified' ? req.authUser!.id : null,
          updatedAt: new Date(),
        })
        .where(eq(marketPriceObservations.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Price observation not found.' });
        return;
      }

      res.json({ observation: updated });
    }
  );

  router.delete(
    '/market-prices/:id',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid price observation ID.' });
        return;
      }

      const [deleted] = await db
        .delete(marketPriceObservations)
        .where(eq(marketPriceObservations.id, id))
        .returning();

      if (!deleted) {
        res.status(404).json({ error: 'Price observation not found.' });
        return;
      }

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        action: 'MARKET_PRICE_DELETED',
        targetType: 'market_price_observation',
        targetId: id,
        metadata: { productName: deleted.productName },
      });

      res.json({ ok: true });
    }
  );

  // ============================================================================
  // PUBLIC CONTACT COORDINATION & ADMIN ENQUIRY REVIEW
  // ============================================================================
  router.post('/contact', async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (!db) {
      res.status(503).json({ error: 'Database is currently unavailable.' });
      return;
    }

    const { fullName, email, phone, category, subject, message } = req.body ?? {};
    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Please provide your full name.' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof subject !== 'string' || subject.trim().length < 3) {
      res.status(400).json({ error: 'Please include a clear subject line.' });
      return;
    }
    if (typeof message !== 'string' || message.trim().length < 10) {
      res.status(400).json({ error: 'Please write a message of at least 10 characters.' });
      return;
    }

    const [created] = await db
      .insert(contactEnquiries)
      .values({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: typeof phone === 'string' ? phone.trim() : '',
        category:
          typeof category === 'string' && category.trim()
            ? category.trim()
            : 'Platform Coordination',
        subject: subject.trim(),
        message: message.trim(),
        status: 'open',
      })
      .returning();

    const adminRows = await db
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(roles.code, 'super_admin'), eq(userRoles.isActive, true)));

    for (const adm of adminRows) {
      await db.insert(notifications).values({
        userId: adm.userId,
        title: `New Contact Enquiry: ${created.subject}`,
        body: `From ${created.fullName} (${created.email}) — ${created.category}`,
        category: 'enquiry',
      });
    }

    await db.insert(auditLogs).values({
      actorId: req.authUser?.id ?? null,
      action: 'CONTACT_ENQUIRY_SUBMITTED',
      targetType: 'contact_enquiry',
      targetId: created.id,
      metadata: { category: created.category, email: created.email },
    });

    res.status(201).json({ enquiry: created });
  });

  router.get(
    '/admin/enquiries',
    requireRoles(['super_admin', 'county_admin']),
    async (_req, res) => {
      const db = getDb()!;
      const rows = await db
        .select()
        .from(contactEnquiries)
        .orderBy(desc(contactEnquiries.createdAt))
        .limit(100);
      res.json({ enquiries: rows });
    }
  );

  router.patch(
    '/admin/enquiries/:id',
    requireRoles(['super_admin', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid enquiry ID.' });
        return;
      }
      const { status, adminNotes } = req.body ?? {};
      if (status !== undefined && !['open', 'reviewed', 'resolved'].includes(status)) {
        res.status(400).json({ error: 'Status must be open, reviewed, or resolved.' });
        return;
      }

      const [updated] = await db
        .update(contactEnquiries)
        .set({
          ...(status ? { status } : {}),
          ...(typeof adminNotes === 'string' ? { adminNotes: adminNotes.trim() } : {}),
          reviewedById: req.authUser!.id,
          updatedAt: new Date(),
        })
        .where(eq(contactEnquiries.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Enquiry not found.' });
        return;
      }

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        action: 'CONTACT_ENQUIRY_UPDATED',
        targetType: 'contact_enquiry',
        targetId: id,
        metadata: { status: updated.status },
      });

      res.json({ enquiry: updated });
    }
  );

  // ============================================================================
  // OFFICIAL LEADERSHIP TEAM (Public View + Super Admin Profile Management)
  // ============================================================================
  function serializePublicTeamMember(m: typeof teamMembers.$inferSelect) {
    return {
      id: m.id,
      slug: m.slug,
      fullName: m.fullName,
      roleTitle: m.roleTitle,
      department: m.department ?? '',
      bio: m.bio ?? '',
      displayOrder: m.displayOrder,
      hasPhoto: Boolean(m.photoData),
      photoUrl: buildTeamPhotoUrl(m.id, m.photoUpdatedAt, Boolean(m.photoData)),
      publicEmail: m.showEmail && m.publicEmail ? m.publicEmail : '',
      publicPhone: m.showPhone && m.publicPhone ? m.publicPhone : '',
      contactUrl: m.showContactUrl && m.contactUrl ? m.contactUrl : '',
    };
  }

  function serializeAdminTeamMember(m: typeof teamMembers.$inferSelect) {
    return {
      id: m.id,
      slug: m.slug,
      fullName: m.fullName,
      roleTitle: m.roleTitle,
      department: m.department ?? '',
      bio: m.bio ?? '',
      displayOrder: m.displayOrder,
      hasPhoto: Boolean(m.photoData),
      photoUrl: buildTeamPhotoUrl(m.id, m.photoUpdatedAt, Boolean(m.photoData)),
      publicEmail: m.publicEmail ?? '',
      publicPhone: m.publicPhone ?? '',
      contactUrl: m.contactUrl ?? '',
      showEmail: Boolean(m.showEmail),
      showPhone: Boolean(m.showPhone),
      showContactUrl: Boolean(m.showContactUrl),
      isActive: Boolean(m.isActive),
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    };
  }

  function normalizePublicEmailInput(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
    if (typeof raw !== 'string') return { ok: true, value: '' };
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: '' };
    if (trimmed.length > 180 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return { ok: false, error: 'Enter a valid public contact email address or leave blank.' };
    }
    return { ok: true, value: trimmed };
  }

  function normalizeContactUrlInput(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
    if (typeof raw !== 'string') return { ok: true, value: '' };
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: '' };
    if (trimmed.length > 300) {
      return { ok: false, error: 'Contact URL must be 300 characters or fewer.' };
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, error: 'Contact link must start with https:// or http://.' };
      }
      return { ok: true, value: parsed.toString() };
    } catch {
      return { ok: false, error: 'Enter a valid contact URL starting with https:// or http://.' };
    }
  }

  function buildMemberSlug(fullName: string): string {
    const base = fullName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return base || 'team-member';
  }

  router.get('/team', async (_req, res) => {
    const db = getDb();
    if (!db) {
      res.json({ members: [] });
      return;
    }

    const rows = await db
      .select()
      .from(teamMembers)
      .where(eq(teamMembers.isActive, true))
      .orderBy(asc(teamMembers.displayOrder), asc(teamMembers.createdAt));

    res.json({
      members: rows.map(serializePublicTeamMember),
    });
  });

  router.get('/team/:id/photo', async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (!db || !isValidUuid(req.params.id)) {
      res.status(404).end();
      return;
    }

    const [member] = await db
      .select({
        isActive: teamMembers.isActive,
        photoData: teamMembers.photoData,
        photoMime: teamMembers.photoMime,
      })
      .from(teamMembers)
      .where(eq(teamMembers.id, req.params.id))
      .limit(1);

    if (!member) {
      res.status(404).end();
      return;
    }
    if (!member.isActive && req.authUser?.roleCode !== 'super_admin') {
      res.status(404).end();
      return;
    }
    if (!member.photoData || !member.photoMime) {
      res.status(404).end();
      return;
    }
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(member.photoMime)) {
      res.status(404).end();
      return;
    }

    res.setHeader('Content-Type', member.photoMime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Cache-Control',
      member.isActive ? 'public, max-age=300' : 'private, no-store'
    );
    res.send(Buffer.from(member.photoData, 'base64'));
  });

  router.get(
    '/admin/team',
    requireRoles(['super_admin']),
    async (_req, res) => {
      const db = getDb()!;
      const rows = await db
        .select()
        .from(teamMembers)
        .orderBy(asc(teamMembers.displayOrder), asc(teamMembers.createdAt));

      res.json({
        members: rows.map(serializeAdminTeamMember),
      });
    }
  );

  router.post(
    '/admin/team',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        fullName,
        roleTitle,
        department,
        bio,
        publicEmail,
        publicPhone,
        contactUrl,
        showEmail,
        showPhone,
        showContactUrl,
        displayOrder,
        isActive,
        photoDataUrl,
      } = req.body ?? {};

      const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
      const cleanRole = typeof roleTitle === 'string' ? roleTitle.trim() : '';
      if (cleanName.length < 2 || cleanName.length > 120) {
        res.status(400).json({ error: 'Full name must be between 2 and 120 characters.' });
        return;
      }
      if (cleanRole.length < 2 || cleanRole.length > 120) {
        res.status(400).json({ error: 'Official position must be between 2 and 120 characters.' });
        return;
      }

      const emailCheck = normalizePublicEmailInput(publicEmail);
      if (!emailCheck.ok) {
        res.status(400).json({ error: emailCheck.error });
        return;
      }
      const urlCheck = normalizeContactUrlInput(contactUrl);
      if (!urlCheck.ok) {
        res.status(400).json({ error: urlCheck.error });
        return;
      }

      let photoData: string | null = null;
      let photoMime: string | null = null;
      let photoUpdatedAt: Date | null = null;
      if (typeof photoDataUrl === 'string' && photoDataUrl.trim()) {
        const validated = validateAndExtractAvatar(photoDataUrl);
        if (!validated) {
          res.status(400).json({ error: 'Upload a valid JPG, PNG, or WebP photo under 1.5 MB.' });
          return;
        }
        photoData = validated.base64Data;
        photoMime = validated.mimeType;
        photoUpdatedAt = new Date();
      }

      const baseSlug = buildMemberSlug(cleanName);
      const existingSlugRows = await db
        .select({ slug: teamMembers.slug })
        .from(teamMembers);
      const usedSlugs = new Set(existingSlugRows.map((r) => r.slug));
      let uniqueSlug = baseSlug;
      let counter = 2;
      while (usedSlugs.has(uniqueSlug)) {
        uniqueSlug = `${baseSlug}-${counter}`;
        counter += 1;
      }

      const cleanOrder =
        typeof displayOrder === 'number' && Number.isFinite(displayOrder)
          ? Math.max(0, Math.min(999, Math.round(displayOrder)))
          : existingSlugRows.length + 1;

      const [created] = await db
        .insert(teamMembers)
        .values({
          slug: uniqueSlug,
          fullName: cleanName,
          roleTitle: cleanRole,
          department: typeof department === 'string' ? department.trim().slice(0, 120) : '',
          bio: typeof bio === 'string' ? bio.trim().slice(0, 2000) : '',
          publicEmail: emailCheck.value,
          publicPhone: typeof publicPhone === 'string' ? publicPhone.trim().slice(0, 60) : '',
          contactUrl: urlCheck.value,
          showEmail: Boolean(showEmail),
          showPhone: Boolean(showPhone),
          showContactUrl: Boolean(showContactUrl),
          displayOrder: cleanOrder,
          isActive: typeof isActive === 'boolean' ? isActive : true,
          photoData,
          photoMime,
          photoUpdatedAt,
        })
        .returning();

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        action: 'TEAM_MEMBER_CREATED',
        targetType: 'team_member',
        targetId: created.id,
        metadata: {
          fullName: created.fullName,
          roleTitle: created.roleTitle,
          isActive: created.isActive,
        },
      });

      res.status(201).json({
        member: serializeAdminTeamMember(created),
      });
    }
  );

  router.patch(
    '/admin/team/:id',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }

      const {
        fullName,
        roleTitle,
        department,
        bio,
        publicEmail,
        publicPhone,
        contactUrl,
        showEmail,
        showPhone,
        showContactUrl,
        displayOrder,
        isActive,
      } = req.body ?? {};

      const [existing] = await db
        .select()
        .from(teamMembers)
        .where(eq(teamMembers.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }

      let nextName = existing.fullName;
      if (fullName !== undefined) {
        const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
        if (cleanName.length < 2 || cleanName.length > 120) {
          res.status(400).json({ error: 'Full name must be between 2 and 120 characters.' });
          return;
        }
        nextName = cleanName;
      }

      let nextRole = existing.roleTitle;
      if (roleTitle !== undefined) {
        const cleanRole = typeof roleTitle === 'string' ? roleTitle.trim() : '';
        if (cleanRole.length < 2 || cleanRole.length > 120) {
          res.status(400).json({ error: 'Official position must be between 2 and 120 characters.' });
          return;
        }
        nextRole = cleanRole;
      }

      let nextEmail = existing.publicEmail;
      if (publicEmail !== undefined) {
        const emailCheck = normalizePublicEmailInput(publicEmail);
        if (!emailCheck.ok) {
          res.status(400).json({ error: emailCheck.error });
          return;
        }
        nextEmail = emailCheck.value;
      }

      let nextContactUrl = existing.contactUrl;
      if (contactUrl !== undefined) {
        const urlCheck = normalizeContactUrlInput(contactUrl);
        if (!urlCheck.ok) {
          res.status(400).json({ error: urlCheck.error });
          return;
        }
        nextContactUrl = urlCheck.value;
      }

      const parsedOrder =
        typeof displayOrder === 'number' && Number.isFinite(displayOrder)
          ? Math.max(0, Math.min(999, Math.round(displayOrder)))
          : typeof displayOrder === 'string' && displayOrder.trim() !== '' && Number.isFinite(Number(displayOrder))
            ? Math.max(0, Math.min(999, Math.round(Number(displayOrder))))
            : existing.displayOrder;

      const [updated] = await db
        .update(teamMembers)
        .set({
          fullName: nextName,
          roleTitle: nextRole,
          department:
            typeof department === 'string'
              ? department.trim().slice(0, 120)
              : existing.department,
          bio:
            typeof bio === 'string'
              ? bio.trim().slice(0, 2000)
              : existing.bio,
          publicEmail: nextEmail,
          publicPhone:
            typeof publicPhone === 'string'
              ? publicPhone.trim().slice(0, 60)
              : existing.publicPhone,
          contactUrl: nextContactUrl,
          showEmail: typeof showEmail === 'boolean' ? showEmail : existing.showEmail,
          showPhone: typeof showPhone === 'boolean' ? showPhone : existing.showPhone,
          showContactUrl:
            typeof showContactUrl === 'boolean' ? showContactUrl : existing.showContactUrl,
          displayOrder: parsedOrder,
          isActive: typeof isActive === 'boolean' ? isActive : existing.isActive,
          updatedAt: new Date(),
        })
        .where(eq(teamMembers.id, id))
        .returning();

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        action: 'TEAM_MEMBER_UPDATED',
        targetType: 'team_member',
        targetId: id,
        metadata: {
          fullName: updated.fullName,
          roleTitle: updated.roleTitle,
          isActive: updated.isActive,
          showEmail: updated.showEmail,
          showPhone: updated.showPhone,
          showContactUrl: updated.showContactUrl,
        },
      });

      res.json({
        member: serializeAdminTeamMember(updated),
      });
    }
  );

  router.put(
    '/admin/team/:id/photo',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }
      const { photoDataUrl } = req.body ?? {};
      const validated = validateAndExtractAvatar(photoDataUrl);
      if (!validated) {
        res.status(400).json({ error: 'Upload a valid JPG, PNG, or WebP photo under 1.5 MB.' });
        return;
      }

      const [updated] = await db
        .update(teamMembers)
        .set({
          photoData: validated.base64Data,
          photoMime: validated.mimeType,
          photoUpdatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(teamMembers.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        action: 'TEAM_MEMBER_PHOTO_UPDATED',
        targetType: 'team_member',
        targetId: id,
        metadata: { fullName: updated.fullName },
      });

      res.json({
        member: serializeAdminTeamMember(updated),
      });
    }
  );

  router.delete(
    '/admin/team/:id/photo',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }

      const [updated] = await db
        .update(teamMembers)
        .set({
          photoData: null,
          photoMime: null,
          photoUpdatedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(teamMembers.id, id))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        action: 'TEAM_MEMBER_PHOTO_REMOVED',
        targetType: 'team_member',
        targetId: id,
        metadata: { fullName: updated.fullName },
      });

      res.json({
        member: serializeAdminTeamMember(updated),
      });
    }
  );

  router.delete(
    '/admin/team/:id',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid team member ID.' });
        return;
      }

      const [deleted] = await db
        .delete(teamMembers)
        .where(eq(teamMembers.id, id))
        .returning({ id: teamMembers.id, fullName: teamMembers.fullName, roleTitle: teamMembers.roleTitle });

      if (!deleted) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }

      await db.insert(auditLogs).values({
        actorId: req.authUser!.id,
        action: 'TEAM_MEMBER_DELETED',
        targetType: 'team_member',
        targetId: id,
        metadata: { fullName: deleted.fullName, roleTitle: deleted.roleTitle },
      });

      res.json({ ok: true, id: deleted.id });
    }
  );
}
