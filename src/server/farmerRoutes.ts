import crypto from 'crypto';
import type { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import {
  auditLogs,
  counties,
  farmCrops,
  farms,
  listings,
  notifications,
  offers,
  orders,
  payments,
  profiles,
  roles,
  transportJobs,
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

export interface StoredListingImage {
  id: string;
  data: string;
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  caption: string;
  uploadedAt: string;
}

export function serializeListingImages(listingId: string, rawImages: unknown) {
  const list = Array.isArray(rawImages) ? (rawImages as StoredListingImage[]) : [];
  const images = list
    .filter((img) => img && typeof img.id === 'string' && typeof img.data === 'string')
    .map((img) => {
      const version = img.uploadedAt ? new Date(img.uploadedAt).getTime() : 1;
      return {
        id: img.id,
        url: `/api/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(img.id)}?v=${version}`,
        caption: typeof img.caption === 'string' ? img.caption : '',
        uploadedAt: img.uploadedAt ?? '',
      };
    });
  return {
    images,
    primaryImageUrl: images[0]?.url ?? null,
  };
}

export function serializeFarmImages(farmId: string, rawImages: unknown) {
  const list = Array.isArray(rawImages) ? (rawImages as StoredListingImage[]) : [];
  const images = list
    .filter((img) => img && typeof img.id === 'string' && typeof img.data === 'string')
    .map((img) => {
      const version = img.uploadedAt ? new Date(img.uploadedAt).getTime() : 1;
      return {
        id: img.id,
        url: `/api/farms/${encodeURIComponent(farmId)}/images/${encodeURIComponent(img.id)}?v=${version}`,
        caption: typeof img.caption === 'string' ? img.caption : '',
        uploadedAt: img.uploadedAt ?? '',
      };
    });
  return {
    images,
    primaryImageUrl: images[0]?.url ?? null,
  };
}

async function writeAudit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown>
) {
  const db = getDb();
  if (!db) return;
  try {
    await db.insert(auditLogs).values({ actorId, action, targetType, targetId, metadata });
  } catch (err) {
    console.error('[AuditLog] Write failed:', err instanceof Error ? err.message : err);
  }
}

export function registerFarmerWorkspaceRoutes(router: Router): void {
  // ============================================================================
  // FARM PHOTOGRAPHS & FARM ACTIVITY LOGS
  // ============================================================================
  router.get('/farms/:id/images/:imageId', async (req, res) => {
    const db = getDb();
    if (!db) {
      res.status(404).end();
      return;
    }
    const farmId = req.params.id;
    const imageId = req.params.imageId;
    if (!isValidUuid(farmId) || !imageId || imageId.length > 64) {
      res.status(400).end();
      return;
    }

    const [row] = await db
      .select({ farmPhotos: farms.farmPhotos })
      .from(farms)
      .where(eq(farms.id, farmId))
      .limit(1);

    if (!row || !Array.isArray(row.farmPhotos)) {
      res.status(404).end();
      return;
    }

    const img = (row.farmPhotos as StoredListingImage[]).find((i) => i.id === imageId);
    if (!img?.data || !img?.mime) {
      res.status(404).end();
      return;
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(img.mime)) {
      res.status(404).end();
      return;
    }

    const buffer = Buffer.from(img.data, 'base64');
    res.setHeader('Content-Type', img.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buffer);
  });

  router.post(
    '/farms/:id/images',
    requireRoles(['farmer', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const farmId = req.params.id;
      if (!isValidUuid(farmId)) {
        res.status(400).json({ error: 'Invalid farm ID.' });
        return;
      }

      const [existing] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Farm not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only upload photographs to your own farms.' });
        return;
      }

      const { imageDataUrl, caption } = req.body ?? {};
      const validated = validateAndExtractAvatar(imageDataUrl);
      if (!validated) {
        res.status(400).json({
          error: 'Farm photograph must be a valid JPG, PNG, or WebP image under 1.5 MB.',
        });
        return;
      }

      const currentImages = Array.isArray(existing.farmPhotos)
        ? (existing.farmPhotos as StoredListingImage[])
        : [];
      if (currentImages.length >= 4) {
        res.status(400).json({ error: 'Each farm plot supports up to 4 photographs.' });
        return;
      }

      const newImage: StoredListingImage = {
        id: crypto.randomUUID(),
        data: validated.base64Data,
        mime: validated.mimeType,
        caption: typeof caption === 'string' ? caption.trim().slice(0, 120) : '',
        uploadedAt: new Date().toISOString(),
      };

      const nextImages = [...currentImages, newImage];
      await db
        .update(farms)
        .set({ farmPhotos: nextImages, updatedAt: new Date() })
        .where(eq(farms.id, farmId));

      await writeAudit(req.authUser!.id, 'FARM_IMAGE_ADDED', 'farm', farmId, {
        imageId: newImage.id,
        totalImages: nextImages.length,
      });

      res.status(201).json(serializeFarmImages(farmId, nextImages));
    }
  );

  router.delete(
    '/farms/:id/images/:imageId',
    requireRoles(['farmer', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const farmId = req.params.id;
      const imageId = req.params.imageId;
      if (!isValidUuid(farmId) || !imageId) {
        res.status(400).json({ error: 'Invalid farm or image ID.' });
        return;
      }

      const [existing] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Farm not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only remove photographs from your own farms.' });
        return;
      }

      const currentImages = Array.isArray(existing.farmPhotos)
        ? (existing.farmPhotos as StoredListingImage[])
        : [];
      const nextImages = currentImages.filter((img) => img.id !== imageId);

      await db
        .update(farms)
        .set({ farmPhotos: nextImages, updatedAt: new Date() })
        .where(eq(farms.id, farmId));

      await writeAudit(req.authUser!.id, 'FARM_IMAGE_REMOVED', 'farm', farmId, {
        imageId,
        totalImages: nextImages.length,
      });

      res.json(serializeFarmImages(farmId, nextImages));
    }
  );

  router.post(
    '/farms/:id/activities',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const farmId = req.params.id;
      if (!isValidUuid(farmId)) {
        res.status(400).json({ error: 'Invalid farm ID.' });
        return;
      }

      const [existing] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Farm not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only record activities on your own farms.' });
        return;
      }

      const { activityType, activityDate, notes } = req.body ?? {};
      if (typeof activityType !== 'string' || activityType.trim().length < 2) {
        res.status(400).json({ error: 'Activity type is required.' });
        return;
      }

      const entry = {
        id: crypto.randomUUID(),
        activityType: activityType.trim(),
        activityDate:
          typeof activityDate === 'string' && activityDate.trim()
            ? activityDate.trim()
            : new Date().toISOString().slice(0, 10),
        notes: typeof notes === 'string' ? notes.trim() : '',
        recordedAt: new Date().toISOString(),
      };

      const currentLogs = Array.isArray(existing.activityLogs) ? existing.activityLogs : [];
      const nextLogs = [...currentLogs, entry];
      const [updated] = await db
        .update(farms)
        .set({ activityLogs: nextLogs, updatedAt: new Date() })
        .where(eq(farms.id, farmId))
        .returning();

      await writeAudit(req.authUser!.id, 'FARM_ACTIVITY_RECORDED', 'farm', farmId, {
        activityType: entry.activityType,
        activityDate: entry.activityDate,
      });

      const { farmPhotos: _fp, ...restFarm } = updated;
      res.status(201).json({
        entry,
        farm: {
          ...restFarm,
          ...serializeFarmImages(updated.id, updated.farmPhotos),
          activityLogs: nextLogs,
        },
      });
    }
  );

  // ============================================================================
  // PRODUCT IMAGES (Public binary image serving + Authenticated farmer upload/delete)
  // ============================================================================
  router.get('/listings/:id/images/:imageId', async (req, res) => {
    const db = getDb();
    if (!db) {
      res.status(404).end();
      return;
    }
    const listingId = req.params.id;
    const imageId = req.params.imageId;
    if (!isValidUuid(listingId) || !imageId || imageId.length > 64) {
      res.status(400).end();
      return;
    }

    const [row] = await db
      .select({ productImages: listings.productImages })
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    if (!row || !Array.isArray(row.productImages)) {
      res.status(404).end();
      return;
    }

    const img = (row.productImages as StoredListingImage[]).find((i) => i.id === imageId);
    if (!img?.data || !img?.mime) {
      res.status(404).end();
      return;
    }

    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedMimes.includes(img.mime)) {
      res.status(404).end();
      return;
    }

    const buffer = Buffer.from(img.data, 'base64');
    res.setHeader('Content-Type', img.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(buffer);
  });

  router.post(
    '/listings/:id/images',
    requireRoles(['farmer', 'cooperative', 'warehouse_operator']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const listingId = req.params.id;
      if (!isValidUuid(listingId)) {
        res.status(400).json({ error: 'Invalid listing ID.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(listings)
        .where(eq(listings.id, listingId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Produce listing not found.' });
        return;
      }
      if (existing.sellerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only manage photographs on your own listings.' });
        return;
      }

      const { imageDataUrl, caption } = req.body ?? {};
      const validated = validateAndExtractAvatar(imageDataUrl);
      if (!validated) {
        res.status(400).json({
          error: 'Product image must be a valid JPG, PNG, or WebP photograph under 1.5 MB.',
        });
        return;
      }

      const currentImages = Array.isArray(existing.productImages)
        ? (existing.productImages as StoredListingImage[])
        : [];
      if (currentImages.length >= 4) {
        res.status(400).json({ error: 'A produce listing can include up to 4 photographs.' });
        return;
      }

      const newImage: StoredListingImage = {
        id: crypto.randomUUID(),
        data: validated.base64Data,
        mime: validated.mimeType,
        caption: typeof caption === 'string' ? caption.trim().slice(0, 120) : '',
        uploadedAt: new Date().toISOString(),
      };

      const nextImages = [...currentImages, newImage];
      await db
        .update(listings)
        .set({ productImages: nextImages, updatedAt: new Date() })
        .where(eq(listings.id, listingId));

      await writeAudit(req.authUser!.id, 'LISTING_IMAGE_ADDED', 'listing', listingId, {
        imageId: newImage.id,
        totalImages: nextImages.length,
      });

      res.status(201).json(serializeListingImages(listingId, nextImages));
    }
  );

  router.delete(
    '/listings/:id/images/:imageId',
    requireRoles(['farmer', 'cooperative', 'warehouse_operator']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const listingId = req.params.id;
      const imageId = req.params.imageId;
      if (!isValidUuid(listingId) || !imageId) {
        res.status(400).json({ error: 'Invalid listing or image ID.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(listings)
        .where(eq(listings.id, listingId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Produce listing not found.' });
        return;
      }
      if (existing.sellerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only delete photographs from your own listings.' });
        return;
      }

      const currentImages = Array.isArray(existing.productImages)
        ? (existing.productImages as StoredListingImage[])
        : [];
      const nextImages = currentImages.filter((img) => img.id !== imageId);

      await db
        .update(listings)
        .set({ productImages: nextImages, updatedAt: new Date() })
        .where(eq(listings.id, listingId));

      await writeAudit(req.authUser!.id, 'LISTING_IMAGE_REMOVED', 'listing', listingId, {
        imageId,
        totalImages: nextImages.length,
      });

      res.json(serializeListingImages(listingId, nextImages));
    }
  );

  // ============================================================================
  // CROP MANAGEMENT, PRODUCTION RECORDS & HARVEST MANAGEMENT
  // ============================================================================
  router.get(
    '/farm-crops',
    requireRoles(['farmer', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const isAdmin =
        req.authUser!.roleCode === 'super_admin' || req.authUser!.roleCode === 'county_admin';

      const [cropRows, farmRows, countyRows] = await Promise.all([
        isAdmin
          ? db.select().from(farmCrops).orderBy(desc(farmCrops.updatedAt))
          : db
              .select()
              .from(farmCrops)
              .where(eq(farmCrops.ownerId, req.authUser!.id))
              .orderBy(desc(farmCrops.updatedAt)),
        db.select().from(farms),
        db.select().from(counties),
      ]);

      const farmMap = new Map(farmRows.map((f) => [f.id, f]));
      const countyMap = new Map(countyRows.map((c) => [c.id, c.name]));

      const filtered =
        req.authUser!.roleCode === 'county_admin' && req.authUser!.countyId
          ? cropRows.filter((c) => farmMap.get(c.farmId)?.countyId === req.authUser!.countyId)
          : cropRows;

      res.json({
        crops: filtered.map((c) => {
          const farm = farmMap.get(c.farmId);
          return {
            ...c,
            farmName: farm?.name ?? 'Farm Plot',
            farmCountyName: farm ? countyMap.get(farm.countyId) ?? 'Liberia' : 'Liberia',
            productionLogs: Array.isArray(c.productionLogs) ? c.productionLogs : [],
          };
        }),
      });
    }
  );

  router.post(
    '/farm-crops',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        farmId,
        cropName,
        categorySlug,
        plantingDate,
        expectedHarvestDate,
        plantedQuantity,
        plantedAcreage,
        cropCondition,
        estimatedProduction,
        unit,
        farmLocation,
        notes,
        status,
      } = req.body ?? {};

      if (!isValidUuid(farmId) || typeof cropName !== 'string' || cropName.trim().length < 2) {
        res.status(400).json({ error: 'Valid farm selection and crop name are required.' });
        return;
      }

      const [farm] = await db.select().from(farms).where(eq(farms.id, farmId)).limit(1);
      if (!farm) {
        res.status(404).json({ error: 'Selected farm plot not found.' });
        return;
      }
      if (farm.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only register crops on your own farms.' });
        return;
      }

      const validStatuses = ['planted', 'growing', 'harvested', 'completed', 'failed'];
      const resolvedStatus =
        typeof status === 'string' && validStatuses.includes(status) ? status : 'planted';

      const defaultLocation = [farm.communityName, farm.districtName].filter(Boolean).join(', ');
      const [created] = await db
        .insert(farmCrops)
        .values({
          ownerId: req.authUser!.id,
          farmId,
          cropName: cropName.trim(),
          categorySlug:
            typeof categorySlug === 'string' && categorySlug.trim()
              ? categorySlug.trim()
              : 'grains-cereals',
          plantingDate: typeof plantingDate === 'string' ? plantingDate.trim() : '',
          expectedHarvestDate:
            typeof expectedHarvestDate === 'string' ? expectedHarvestDate.trim() : '',
          plantedQuantity: String(Math.max(0, Number(plantedQuantity) || 0)),
          plantedAcreage: String(Math.max(0, Number(plantedAcreage) || 0)),
          cropCondition:
            typeof cropCondition === 'string' && cropCondition.trim()
              ? cropCondition.trim()
              : 'Healthy',
          estimatedProduction: String(Math.max(0, Number(estimatedProduction) || 0)),
          unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'kg',
          farmLocation:
            typeof farmLocation === 'string' && farmLocation.trim()
              ? farmLocation.trim()
              : defaultLocation || farm.name,
          notes: typeof notes === 'string' ? notes.trim() : '',
          status: resolvedStatus,
          productionLogs: [],
        })
        .returning();

      await writeAudit(req.authUser!.id, 'FARM_CROP_CREATED', 'farm_crop', created.id, {
        farmId,
        cropName: created.cropName,
        plantedAcreage: created.plantedAcreage,
        estimatedProduction: created.estimatedProduction,
        unit: created.unit,
      });

      res.status(201).json({ crop: created });
    }
  );

  router.patch(
    '/farm-crops/:id',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid crop ID.' });
        return;
      }

      const [existing] = await db.select().from(farmCrops).where(eq(farmCrops.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Crop record not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only update crops on your own farms.' });
        return;
      }

      const {
        cropName,
        categorySlug,
        plantingDate,
        expectedHarvestDate,
        plantedQuantity,
        plantedAcreage,
        cropCondition,
        estimatedProduction,
        unit,
        farmLocation,
        notes,
        status,
      } = req.body ?? {};

      const validStatuses = ['planted', 'growing', 'harvested', 'completed', 'failed'];
      if (status !== undefined && !validStatuses.includes(status)) {
        res.status(400).json({ error: 'Invalid crop status.' });
        return;
      }

      const [updated] = await db
        .update(farmCrops)
        .set({
          cropName:
            typeof cropName === 'string' && cropName.trim().length >= 2
              ? cropName.trim()
              : existing.cropName,
          categorySlug:
            typeof categorySlug === 'string' && categorySlug.trim()
              ? categorySlug.trim()
              : existing.categorySlug,
          plantingDate:
            typeof plantingDate === 'string' ? plantingDate.trim() : existing.plantingDate,
          expectedHarvestDate:
            typeof expectedHarvestDate === 'string'
              ? expectedHarvestDate.trim()
              : existing.expectedHarvestDate,
          plantedQuantity:
            plantedQuantity !== undefined
              ? String(Math.max(0, Number(plantedQuantity) || 0))
              : existing.plantedQuantity,
          plantedAcreage:
            plantedAcreage !== undefined
              ? String(Math.max(0, Number(plantedAcreage) || 0))
              : existing.plantedAcreage,
          cropCondition:
            typeof cropCondition === 'string' && cropCondition.trim()
              ? cropCondition.trim()
              : existing.cropCondition,
          estimatedProduction:
            estimatedProduction !== undefined
              ? String(Math.max(0, Number(estimatedProduction) || 0))
              : existing.estimatedProduction,
          unit: typeof unit === 'string' && unit.trim() ? unit.trim() : existing.unit,
          farmLocation:
            typeof farmLocation === 'string' ? farmLocation.trim() : existing.farmLocation,
          notes: typeof notes === 'string' ? notes.trim() : existing.notes,
          status: status ?? existing.status,
          updatedAt: new Date(),
        })
        .where(eq(farmCrops.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'FARM_CROP_UPDATED', 'farm_crop', id, {
        cropName: updated.cropName,
        cropCondition: updated.cropCondition,
        status: updated.status,
      });

      res.json({ crop: updated });
    }
  );

  router.delete(
    '/farm-crops/:id',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid crop ID.' });
        return;
      }

      const [existing] = await db.select().from(farmCrops).where(eq(farmCrops.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Crop record not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only remove your own crop records.' });
        return;
      }

      const [listingRef] = await db
        .select({ id: listings.id })
        .from(listings)
        .where(eq(listings.farmCropId, id))
        .limit(1);

      if (listingRef) {
        res.status(409).json({
          error:
            'This crop record is linked to marketplace listings. Update its status to completed instead of deleting.',
        });
        return;
      }

      await db.delete(farmCrops).where(eq(farmCrops.id, id));
      await writeAudit(req.authUser!.id, 'FARM_CROP_DELETED', 'farm_crop', id, {
        cropName: existing.cropName,
      });
      res.json({ ok: true });
    }
  );

  router.post(
    '/farm-crops/:id/production',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid crop ID.' });
        return;
      }

      const [existing] = await db.select().from(farmCrops).where(eq(farmCrops.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Crop record not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only log production on your own crops.' });
        return;
      }

      const { quantity, unit, productionDate, farmLocation, notes } = req.body ?? {};
      const qty = Number(quantity);
      if (!(qty > 0)) {
        res.status(400).json({ error: 'Production quantity must be greater than zero.' });
        return;
      }

      const resolvedUnit = typeof unit === 'string' && unit.trim() ? unit.trim() : existing.unit;
      const resolvedDate =
        typeof productionDate === 'string' && productionDate.trim()
          ? productionDate.trim()
          : new Date().toISOString().slice(0, 10);
      const resolvedLoc =
        typeof farmLocation === 'string' && farmLocation.trim()
          ? farmLocation.trim()
          : existing.farmLocation;

      const logs = Array.isArray(existing.productionLogs) ? existing.productionLogs : [];
      const newEntry = {
        id: crypto.randomUUID(),
        type: 'production',
        quantity: qty,
        unit: resolvedUnit,
        date: resolvedDate,
        farmLocation: resolvedLoc,
        notes: typeof notes === 'string' ? notes.trim() : '',
        recordedAt: new Date().toISOString(),
      };

      const nextProduced = Number(existing.producedQuantity || 0) + qty;
      const [updated] = await db
        .update(farmCrops)
        .set({
          producedQuantity: String(nextProduced),
          productionDate: resolvedDate,
          unit: resolvedUnit,
          farmLocation: resolvedLoc,
          status: existing.status === 'planted' ? 'growing' : existing.status,
          productionLogs: [...logs, newEntry],
          updatedAt: new Date(),
        })
        .where(eq(farmCrops.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'PRODUCTION_RECORD_LOGGED', 'farm_crop', id, {
        cropName: existing.cropName,
        addedQuantity: qty,
        totalProduced: nextProduced,
        unit: resolvedUnit,
        productionDate: resolvedDate,
        farmLocation: resolvedLoc,
      });

      res.status(201).json({ crop: updated, entry: newEntry });
    }
  );

  router.post(
    '/farm-crops/:id/harvest',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid crop ID.' });
        return;
      }

      const [existing] = await db.select().from(farmCrops).where(eq(farmCrops.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Crop record not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only record harvests on your own crops.' });
        return;
      }

      const { harvestedQuantity, soldQuantity, harvestDate, farmLocation, notes } = req.body ?? {};
      const harvestedQty = Number(harvestedQuantity);
      const soldDelta = soldQuantity !== undefined ? Math.max(0, Number(soldQuantity) || 0) : 0;

      if (!(harvestedQty > 0)) {
        res.status(400).json({ error: 'Harvested quantity must be greater than zero.' });
        return;
      }
      if (soldDelta > harvestedQty) {
        res.status(400).json({ error: 'Sold quantity cannot exceed newly harvested quantity.' });
        return;
      }

      const resolvedDate =
        typeof harvestDate === 'string' && harvestDate.trim()
          ? harvestDate.trim()
          : new Date().toISOString().slice(0, 10);
      const resolvedLoc =
        typeof farmLocation === 'string' && farmLocation.trim()
          ? farmLocation.trim()
          : existing.farmLocation;

      const totalHarvested = Number(existing.actualHarvestedQuantity || 0) + harvestedQty;
      const totalSold = Number(existing.soldQuantity || 0) + soldDelta;
      const totalAvailable = Math.max(
        0,
        Number(existing.availableQuantity || 0) + (harvestedQty - soldDelta)
      );

      const logs = Array.isArray(existing.productionLogs) ? existing.productionLogs : [];
      const newEntry = {
        id: crypto.randomUUID(),
        type: 'harvest',
        quantity: harvestedQty,
        unit: existing.unit,
        date: resolvedDate,
        farmLocation: resolvedLoc,
        notes:
          typeof notes === 'string' && notes.trim()
            ? notes.trim()
            : soldDelta > 0
              ? `Harvested ${harvestedQty} ${existing.unit} (${soldDelta} sold at farm-gate)`
              : `Harvested ${harvestedQty} ${existing.unit}`,
        recordedAt: new Date().toISOString(),
      };

      const [updated] = await db
        .update(farmCrops)
        .set({
          actualHarvestedQuantity: String(totalHarvested),
          availableQuantity: String(totalAvailable),
          soldQuantity: String(totalSold),
          harvestDate: resolvedDate,
          farmLocation: resolvedLoc,
          status: 'harvested',
          productionLogs: [...logs, newEntry],
          updatedAt: new Date(),
        })
        .where(eq(farmCrops.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'HARVEST_RECORD_LOGGED', 'farm_crop', id, {
        cropName: existing.cropName,
        harvestedDelta: harvestedQty,
        totalHarvested,
        availableQuantity: totalAvailable,
        soldQuantity: totalSold,
        harvestDate: resolvedDate,
      });

      res.status(201).json({ crop: updated, entry: newEntry });
    }
  );

  router.post(
    '/farm-crops/:id/record-sale',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid crop ID.' });
        return;
      }

      const [existing] = await db.select().from(farmCrops).where(eq(farmCrops.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Crop record not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only update harvest quantities on your own crops.' });
        return;
      }

      const { soldQuantity, date, notes } = req.body ?? {};
      const qty = Number(soldQuantity);
      const currentAvail = Number(existing.availableQuantity || 0);
      if (!(qty > 0)) {
        res.status(400).json({ error: 'Sold quantity must be greater than zero.' });
        return;
      }
      if (qty > currentAvail) {
        res.status(400).json({
          error: `Only ${currentAvail} ${existing.unit} available in harvested stock.`,
        });
        return;
      }

      const resolvedDate =
        typeof date === 'string' && date.trim() ? date.trim() : new Date().toISOString().slice(0, 10);
      const nextAvail = Math.max(0, currentAvail - qty);
      const nextSold = Number(existing.soldQuantity || 0) + qty;
      const logs = Array.isArray(existing.productionLogs) ? existing.productionLogs : [];
      const newEntry = {
        id: crypto.randomUUID(),
        type: 'sale',
        quantity: qty,
        unit: existing.unit,
        date: resolvedDate,
        farmLocation: existing.farmLocation,
        notes: typeof notes === 'string' && notes.trim() ? notes.trim() : 'Direct farm-gate sale',
        recordedAt: new Date().toISOString(),
      };

      const [updated] = await db
        .update(farmCrops)
        .set({
          availableQuantity: String(nextAvail),
          soldQuantity: String(nextSold),
          productionLogs: [...logs, newEntry],
          updatedAt: new Date(),
        })
        .where(eq(farmCrops.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'HARVEST_DIRECT_SALE_LOGGED', 'farm_crop', id, {
        soldDelta: qty,
        availableQuantity: nextAvail,
        soldQuantity: nextSold,
      });

      res.status(201).json({ crop: updated, entry: newEntry });
    }
  );

  // ============================================================================
  // BUYER OFFERS & NEGOTIATION
  // ============================================================================
  router.get('/offers', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const userId = req.authUser!.id;
    const isAdmin =
      req.authUser!.roleCode === 'super_admin' || req.authUser!.roleCode === 'county_admin';

    const [offerRows, listingRows, allProfiles] = await Promise.all([
      isAdmin
        ? db.select().from(offers).orderBy(desc(offers.updatedAt)).limit(100)
        : db
            .select()
            .from(offers)
            .where(sql`${offers.sellerId} = ${userId} OR ${offers.buyerId} = ${userId}`)
            .orderBy(desc(offers.updatedAt))
            .limit(100),
      db.select().from(listings),
      db.select().from(profiles),
    ]);

    const listingMap = new Map(listingRows.map((l) => [l.id, l]));
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const scoped =
      req.authUser!.roleCode === 'county_admin' && req.authUser!.countyId
        ? offerRows.filter((o) => listingMap.get(o.listingId)?.countyId === req.authUser!.countyId)
        : offerRows;

    res.json({
      offers: scoped.map((o) => {
        const listing = listingMap.get(o.listingId);
        const buyer = profileMap.get(o.buyerId);
        const seller = profileMap.get(o.sellerId);
        return {
          ...o,
          negotiationHistory: Array.isArray(o.negotiationHistory) ? o.negotiationHistory : [],
          cropName: listing?.cropName ?? 'Produce Lot',
          unit: listing?.unit ?? 'kg',
          askingPricePerUnit: listing?.pricePerUnit ?? '0',
          listingAvailableQuantity: listing?.quantity ?? '0',
          listingStatus: listing?.status ?? 'inactive',
          buyerName: buyer?.fullName ?? 'Buyer',
          buyerAvatarUrl: buyer
            ? buildAvatarUrl(buyer.id, buyer.avatarUpdatedAt, Boolean(buyer.avatarData))
            : null,
          sellerName: seller?.fullName ?? 'Farmer',
          sellerAvatarUrl: seller
            ? buildAvatarUrl(seller.id, seller.avatarUpdatedAt, Boolean(seller.avatarData))
            : null,
        };
      }),
    });
  });

  router.post('/offers', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const { listingId, offeredQuantity, offeredPricePerUnit, message, expiresAt } = req.body ?? {};
    const qty = Number(offeredQuantity);
    const price = Number(offeredPricePerUnit);

    if (!isValidUuid(listingId) || !(qty > 0) || !(price > 0)) {
      res.status(400).json({
        error: 'Valid produce listing, positive quantity, and positive offer price are required.',
      });
      return;
    }

    const [listing] = await db
      .select()
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    if (!listing || listing.status !== 'active') {
      res.status(404).json({ error: 'Produce listing is unavailable for offers.' });
      return;
    }
    if (listing.sellerId === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot submit an offer on your own listing.' });
      return;
    }
    if (qty > Number(listing.quantity)) {
      res.status(400).json({
        error: `Offered quantity exceeds available stock (${listing.quantity} ${listing.unit}).`,
      });
      return;
    }

    const initialHistory = [
      {
        id: crypto.randomUUID(),
        action: 'submitted',
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        actorRole: 'buyer',
        quantity: qty,
        pricePerUnit: Number(price.toFixed(2)),
        note: typeof message === 'string' ? message.trim() : '',
        at: new Date().toISOString(),
      },
    ];

    const [created] = await db
      .insert(offers)
      .values({
        listingId: listing.id,
        buyerId: req.authUser!.id,
        sellerId: listing.sellerId,
        offeredQuantity: String(qty),
        offeredPricePerUnit: String(price.toFixed(2)),
        currency: 'USD',
        message: typeof message === 'string' ? message.trim() : '',
        expiresAt: typeof expiresAt === 'string' ? expiresAt.trim() : '',
        status: 'pending',
        negotiationHistory: initialHistory,
      })
      .returning();

    await db.insert(notifications).values({
      userId: listing.sellerId,
      title: `New Buyer Offer: ${listing.cropName}`,
      body: `${req.authUser!.fullName} offered $${price.toFixed(2)}/${listing.unit} for ${qty} ${listing.unit}.`,
      category: 'offer',
    });

    await writeAudit(req.authUser!.id, 'OFFER_SUBMITTED', 'offer', created.id, {
      listingId: listing.id,
      offeredQuantity: qty,
      offeredPricePerUnit: price,
    });

    res.status(201).json({ offer: created });
  });

  router.patch('/offers/:id/respond', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid offer ID.' });
      return;
    }

    const { action, counterQuantity, counterPricePerUnit, sellerResponse, deliveryLocation } =
      req.body ?? {};
    const validActions = ['accept', 'reject', 'counter', 'accept_counter', 'withdraw'];
    if (typeof action !== 'string' || !validActions.includes(action)) {
      res.status(400).json({ error: 'Invalid offer response action.' });
      return;
    }

    const [existing] = await db.select().from(offers).where(eq(offers.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Offer not found.' });
      return;
    }

    const userId = req.authUser!.id;
    const isSeller = existing.sellerId === userId;
    const isBuyer = existing.buyerId === userId;
    if (!isSeller && !isBuyer && req.authUser!.roleCode !== 'super_admin') {
      res.status(403).json({ error: 'Not authorized to respond to this offer.' });
      return;
    }

    if (['accept', 'reject', 'counter'].includes(action) && !isSeller && req.authUser!.roleCode !== 'super_admin') {
      res.status(403).json({ error: 'Only the listing farmer/seller can accept, reject, or counter this offer.' });
      return;
    }
    if (['accept_counter', 'withdraw'].includes(action) && !isBuyer) {
      res.status(403).json({ error: 'Only the buyer can withdraw or accept a counter-offer.' });
      return;
    }

    if (existing.status === 'accepted' || existing.status === 'rejected' || existing.status === 'cancelled') {
      res.status(409).json({ error: `This offer is already ${existing.status}.` });
      return;
    }

    const currentHistory = Array.isArray(existing.negotiationHistory)
      ? existing.negotiationHistory
      : [];

    if (action === 'reject') {
      const nextHistory = [
        ...currentHistory,
        {
          id: crypto.randomUUID(),
          action: 'rejected',
          actorId: userId,
          actorName: req.authUser!.fullName,
          actorRole: 'seller',
          quantity: Number(existing.offeredQuantity),
          pricePerUnit: Number(existing.offeredPricePerUnit),
          note: typeof sellerResponse === 'string' ? sellerResponse.trim() : '',
          at: new Date().toISOString(),
        },
      ];
      const [updated] = await db
        .update(offers)
        .set({
          status: 'rejected',
          sellerResponse: typeof sellerResponse === 'string' ? sellerResponse.trim() : '',
          negotiationHistory: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, id))
        .returning();

      await db.insert(notifications).values({
        userId: existing.buyerId,
        title: 'Offer Declined by Farmer',
        body: `Your offer was declined.${sellerResponse ? ` Note: ${String(sellerResponse).trim()}` : ''}`,
        category: 'offer',
      });

      await writeAudit(userId, 'OFFER_REJECTED', 'offer', id, {
        sellerResponse: updated.sellerResponse,
      });
      res.json({ offer: updated });
      return;
    }

    if (action === 'withdraw') {
      const nextHistory = [
        ...currentHistory,
        {
          id: crypto.randomUUID(),
          action: 'withdrawn',
          actorId: userId,
          actorName: req.authUser!.fullName,
          actorRole: 'buyer',
          quantity: Number(existing.offeredQuantity),
          pricePerUnit: Number(existing.offeredPricePerUnit),
          note: 'Withdrawn by buyer',
          at: new Date().toISOString(),
        },
      ];
      const [updated] = await db
        .update(offers)
        .set({ status: 'cancelled', negotiationHistory: nextHistory, updatedAt: new Date() })
        .where(eq(offers.id, id))
        .returning();

      await db.insert(notifications).values({
        userId: existing.sellerId,
        title: 'Buyer Withdrew Offer',
        body: `${req.authUser!.fullName} withdrew their offer.`,
        category: 'offer',
      });

      await writeAudit(userId, 'OFFER_WITHDRAWN', 'offer', id, {});
      res.json({ offer: updated });
      return;
    }

    if (action === 'counter') {
      const cPrice = Number(counterPricePerUnit);
      const cQty =
        counterQuantity !== undefined && Number(counterQuantity) > 0
          ? Number(counterQuantity)
          : Number(existing.offeredQuantity);
      if (!(cPrice > 0) || !(cQty > 0)) {
        res.status(400).json({ error: 'Counter price and quantity must be positive.' });
        return;
      }

      const nextHistory = [
        ...currentHistory,
        {
          id: crypto.randomUUID(),
          action: 'countered',
          actorId: userId,
          actorName: req.authUser!.fullName,
          actorRole: 'seller',
          quantity: cQty,
          pricePerUnit: Number(cPrice.toFixed(2)),
          note: typeof sellerResponse === 'string' ? sellerResponse.trim() : '',
          at: new Date().toISOString(),
        },
      ];

      const [updated] = await db
        .update(offers)
        .set({
          status: 'countered',
          counterPricePerUnit: String(cPrice.toFixed(2)),
          counterQuantity: String(cQty),
          sellerResponse: typeof sellerResponse === 'string' ? sellerResponse.trim() : '',
          negotiationHistory: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, id))
        .returning();

      await db.insert(notifications).values({
        userId: existing.buyerId,
        title: 'Counter-Offer Received',
        body: `${req.authUser!.fullName} countered at $${cPrice.toFixed(2)} for ${cQty} units.`,
        category: 'offer',
      });

      await writeAudit(userId, 'OFFER_COUNTERED', 'offer', id, {
        counterPricePerUnit: cPrice,
        counterQuantity: cQty,
      });
      res.json({ offer: updated });
      return;
    }

    // Accept or Accept Counter -> atomic stock deduction + order + pending payment creation
    if (action === 'accept_counter' && existing.status !== 'countered') {
      res.status(400).json({ error: 'There is no counter-offer to accept on this thread.' });
      return;
    }

    const agreedQty =
      action === 'accept_counter' && existing.counterQuantity
        ? Number(existing.counterQuantity)
        : Number(existing.offeredQuantity);
    const agreedPrice =
      action === 'accept_counter' && existing.counterPricePerUnit
        ? Number(existing.counterPricePerUnit)
        : Number(existing.offeredPricePerUnit);

    if (existing.convertedOrderId || existing.status === 'converted_to_order') {
      res.status(409).json({ error: 'An order has already been created for this offer.' });
      return;
    }

    const totalValue = Number((agreedQty * agreedPrice).toFixed(2));
    const orderCode = `AB-${Date.now().toString(36).toUpperCase()}`;

    const outcome = await db.transaction(async (tx) => {
      const [listing] = await tx
        .select()
        .from(listings)
        .where(eq(listings.id, existing.listingId))
        .limit(1);

      if (!listing || listing.status !== 'active') {
        return { status: 404 as const, error: 'Listing is no longer active.' };
      }
      const available = Number(listing.quantity);
      if (agreedQty > available) {
        return {
          status: 400 as const,
          error: `Only ${available} ${listing.unit} left on listing; cannot accept ${agreedQty}.`,
        };
      }

      const remaining = available - agreedQty;
      const [updatedListing] = await tx
        .update(listings)
        .set({
          quantity: String(remaining),
          status: remaining <= 0 ? 'sold_out' : 'active',
          updatedAt: new Date(),
        })
        .where(and(eq(listings.id, listing.id), sql`${listings.quantity} >= ${agreedQty}`))
        .returning();

      if (!updatedListing) {
        return { status: 409 as const, error: 'Listing inventory changed concurrently.' };
      }

      if (listing.farmCropId) {
        await tx
          .update(farmCrops)
          .set({
            availableQuantity: sql`GREATEST(0, ${farmCrops.availableQuantity} - ${agreedQty})`,
            soldQuantity: sql`${farmCrops.soldQuantity} + ${agreedQty}`,
            updatedAt: new Date(),
          })
          .where(eq(farmCrops.id, listing.farmCropId));
      }

      const [createdOrder] = await tx
        .insert(orders)
        .values({
          orderCode,
          buyerId: existing.buyerId,
          sellerId: existing.sellerId,
          listingId: listing.id,
          offerId: existing.id,
          quotationId: existing.id,
          productName: listing.cropName,
          quantity: String(agreedQty),
          unit: existing.unit || listing.unit,
          agreedPricePerUnit: String(agreedPrice.toFixed(2)),
          totalValue: String(totalValue.toFixed(2)),
          currency: 'USD',
          deliveryLocation:
            typeof deliveryLocation === 'string' && deliveryLocation.trim()
              ? deliveryLocation.trim()
              : existing.deliveryAddress || 'Agreed Farm-Gate / Depot Pickup',
          paymentStatus: 'not_reported',
          orderStatus: 'awaiting_payment',
          commissionStatus: 'not_yet_due',
          statusHistory: [
            {
              status: 'awaiting_payment',
              actorId: userId,
              actorName: req.authUser!.fullName,
              note: `Order created from negotiated offer ${existing.id.slice(0, 8)}`,
              at: new Date().toISOString(),
            },
          ],
          notes: `Created from negotiated offer ${existing.id.slice(0, 8)}`,
        })
        .returning();

      const acceptHistory = [
        ...currentHistory,
        {
          id: crypto.randomUUID(),
          action: action === 'accept_counter' ? 'accepted_counter' : 'accepted',
          actorId: userId,
          actorName: req.authUser!.fullName,
          actorRole: action === 'accept_counter' ? 'buyer' : 'seller',
          quantity: agreedQty,
          pricePerUnit: Number(agreedPrice.toFixed(2)),
          note:
            typeof sellerResponse === 'string' && sellerResponse.trim()
              ? sellerResponse.trim()
              : 'Offer accepted and order created (awaiting direct payment)',
          at: new Date().toISOString(),
        },
      ];

      const [acceptedOffer] = await tx
        .update(offers)
        .set({
          status: 'converted_to_order',
          convertedOrderId: createdOrder.id,
          sellerResponse:
            typeof sellerResponse === 'string' && sellerResponse.trim()
              ? sellerResponse.trim()
              : existing.sellerResponse,
          negotiationHistory: acceptHistory,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, id))
        .returning();

      await tx.insert(payments).values({
        reference: `PAY-${orderCode}`,
        orderId: createdOrder.id,
        payerId: existing.buyerId,
        payeeId: existing.sellerId,
        paymentType: 'direct_produce_payment',
        amount: String(totalValue.toFixed(2)),
        currency: 'USD',
        method: 'Direct Farmer Payment (Pending)',
        status: 'not_reported',
        notes: 'Awaiting direct buyer-to-farmer payment report',
      });

      return { status: 200 as const, acceptedOffer, createdOrder, listing };
    });

    if (outcome.status !== 200) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    const notifyTarget = action === 'accept_counter' ? existing.sellerId : existing.buyerId;
    await db.insert(notifications).values({
      userId: notifyTarget,
      title: `Offer Accepted — Order ${outcome.createdOrder.orderCode}`,
      body: `Negotiated order for ${agreedQty} ${outcome.listing.unit} of ${outcome.listing.cropName} at $${agreedPrice.toFixed(2)}/${outcome.listing.unit} created (awaiting direct payment).`,
      category: 'order',
      linkType: 'order',
      linkId: outcome.createdOrder.id,
      linkSection: 'orders',
    });

    await writeAudit(
      userId,
      action === 'accept_counter' ? 'OFFER_COUNTER_ACCEPTED' : 'OFFER_ACCEPTED',
      'offer',
      id,
      {
        orderId: outcome.createdOrder.id,
        orderCode: outcome.createdOrder.orderCode,
        agreedPricePerUnit: agreedPrice,
        agreedQuantity: agreedQty,
      }
    );

    res.json({ offer: outcome.acceptedOffer, order: outcome.createdOrder });
  });

  // ============================================================================
  // SALES, EARNINGS & PAYMENTS LEDGER
  // ============================================================================
  router.get(
    '/farmer/sales',
    requireRoles(['farmer', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const userId = req.authUser!.id;
      const isSuperAdmin = req.authUser!.roleCode === 'super_admin';

      const [orderRows, paymentRows, allProfiles] = await Promise.all([
        isSuperAdmin
          ? db.select().from(orders).orderBy(desc(orders.createdAt)).limit(200)
          : db
              .select()
              .from(orders)
              .where(eq(orders.sellerId, userId))
              .orderBy(desc(orders.createdAt))
              .limit(200),
        isSuperAdmin
          ? db.select().from(payments).orderBy(desc(payments.createdAt)).limit(200)
          : db
              .select()
              .from(payments)
              .where(eq(payments.payeeId, userId))
              .orderBy(desc(payments.createdAt))
              .limit(200),
        db.select().from(profiles),
      ]);

      const orderMap = new Map(orderRows.map((o) => [o.id, o]));
      const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
      const paymentByOrderId = new Map(paymentRows.map((p) => [p.orderId, p]));

      let grossSalesUsd = 0;
      let settledEarningsUsd = 0;
      let outstandingPaymentsUsd = 0;
      let completedOrdersCount = 0;
      let activeOrdersCount = 0;
      let cancelledOrdersCount = 0;

      const ledgerEntries = orderRows.map((o) => {
        const val = Number(o.totalValue) || 0;
        const payRow = paymentByOrderId.get(o.id);
        const effectivePaymentStatus = payRow?.status ?? o.paymentStatus;
        const payer = profileMap.get(o.buyerId);

        if (o.orderStatus === 'cancelled') {
          cancelledOrdersCount += 1;
        } else {
          grossSalesUsd += val;
          if (o.orderStatus === 'completed') {
            completedOrdersCount += 1;
          } else {
            activeOrdersCount += 1;
          }
          if (
            effectivePaymentStatus === 'settled' ||
            effectivePaymentStatus === 'confirmed' ||
            o.paymentStatus === 'settled' ||
            o.paymentStatus === 'confirmed'
          ) {
            settledEarningsUsd += val;
          } else {
            outstandingPaymentsUsd += val;
          }
        }

        return {
          id: payRow?.id ?? o.id,
          reference: payRow?.reference ?? `PAY-${o.orderCode}`,
          orderId: o.id,
          orderCode: o.orderCode,
          productName: o.productName,
          orderStatus: o.orderStatus,
          payerId: o.buyerId,
          payerName: payer?.fullName ?? 'Buyer',
          payerAvatarUrl: payer
            ? buildAvatarUrl(payer.id, payer.avatarUpdatedAt, Boolean(payer.avatarData))
            : null,
          payeeId: o.sellerId,
          amount: o.totalValue,
          currency: o.currency,
          method: payRow?.method ?? 'Pending Settlement',
          status: effectivePaymentStatus,
          notes: payRow?.notes ?? '',
          createdAt: payRow?.createdAt ?? o.createdAt,
          updatedAt: payRow?.updatedAt ?? o.updatedAt,
        };
      });

      const nonCancelled = completedOrdersCount + activeOrdersCount;
      res.json({
        summary: {
          grossSalesUsd: Number(grossSalesUsd.toFixed(2)),
          settledEarningsUsd: Number(settledEarningsUsd.toFixed(2)),
          outstandingPaymentsUsd: Number(outstandingPaymentsUsd.toFixed(2)),
          completedOrdersCount,
          activeOrdersCount,
          cancelledOrdersCount,
          averageOrderValueUsd:
            nonCancelled > 0 ? Number((grossSalesUsd / nonCancelled).toFixed(2)) : 0,
        },
        payments: ledgerEntries.filter((entry) => orderMap.has(entry.orderId)),
      });
    }
  );

  router.patch(
    '/orders/:id/payment',
    requireRoles(['farmer', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const orderId = req.params.id;
      if (!isValidUuid(orderId)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }

      const [order] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.sellerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Only the seller can record payment settlement on this order.' });
        return;
      }
      if (order.orderStatus === 'cancelled') {
        res.status(400).json({ error: 'Cannot settle payment on a cancelled order.' });
        return;
      }

      const { paymentStatus } = req.body ?? {};
      if (!['not_reported', 'pending'].includes(paymentStatus)) {
        res.status(400).json({
          error:
            'Use the official Confirm Direct Payment endpoint after the buyer reports payment transaction details.',
        });
        return;
      }

      res.json({ ok: true, orderId, paymentStatus: order.paymentStatus });
    }
  );

  // ============================================================================
  // AVAILABLE TRANSPORTERS, QUOTATIONS & FARMER DELIVERY CONFIRMATION
  // ============================================================================
  router.get('/transporters/available', requireApprovedUser, async (_req, res) => {
    const db = getDb()!;
    const [allProfiles, allRoles, allUserRoles, allApprovals, allVehicles, allCounties] =
      await Promise.all([
        db.select().from(profiles),
        db.select().from(roles),
        db.select().from(userRoles).where(eq(userRoles.isActive, true)),
        db.select().from(userApprovals),
        db.select().from(vehicles),
        db.select().from(counties),
      ]);

    const transporterRole = allRoles.find((r) => r.code === 'transporter');
    if (!transporterRole) {
      res.json({ transporters: [] });
      return;
    }

    const transporterUserIds = new Set(
      allUserRoles.filter((ur) => ur.roleId === transporterRole.id).map((ur) => ur.userId)
    );
    const approvedIds = new Set(
      allApprovals.filter((a) => a.status === 'approved').map((a) => a.userId)
    );
    const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));

    const available = allProfiles
      .filter((p) => p.isActive && transporterUserIds.has(p.id) && approvedIds.has(p.id))
      .map((p) => ({
        id: p.id,
        fullName: p.fullName,
        organizationName: p.organizationName,
        phone: p.phone,
        countyName: p.countyId ? countyMap.get(p.countyId) ?? 'Liberia' : 'Liberia',
        avatarUrl: buildAvatarUrl(p.id, p.avatarUpdatedAt, Boolean(p.avatarData)),
        vehicles: allVehicles.filter((v) => v.transporterId === p.id),
      }));

    res.json({ transporters: available });
  });

  router.post(
    '/transport-jobs/:id/quotes',
    requireRoles(['transporter']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const jobId = req.params.id;
      if (!isValidUuid(jobId)) {
        res.status(400).json({ error: 'Invalid transport job ID.' });
        return;
      }

      const { quotedFee, estimatedHours, vehicleId, notes } = req.body ?? {};
      const fee = Number(quotedFee);
      if (!(fee > 0)) {
        res.status(400).json({ error: 'Quoted freight fee must be greater than zero.' });
        return;
      }

      const [job] = await db
        .select()
        .from(transportJobs)
        .where(eq(transportJobs.id, jobId))
        .limit(1);
      if (!job || job.status !== 'requested') {
        res.status(404).json({ error: 'Open transport request not found.' });
        return;
      }

      let vehicleLabel = 'Registered Fleet Vehicle';
      let resolvedVehicleId: string | null = null;
      if (vehicleId && isValidUuid(vehicleId)) {
        const [veh] = await db
          .select()
          .from(vehicles)
          .where(and(eq(vehicles.id, vehicleId), eq(vehicles.transporterId, req.authUser!.id)))
          .limit(1);
        if (veh) {
          resolvedVehicleId = veh.id;
          vehicleLabel = `${veh.vehicleName} (${veh.carryingCapacity} ${veh.capacityUnit})`;
        }
      }

      const [transporterProfile] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, req.authUser!.id))
        .limit(1);

      const newQuote = {
        id: crypto.randomUUID(),
        transporterId: req.authUser!.id,
        transporterName: req.authUser!.fullName,
        transporterAvatarUrl: transporterProfile
          ? buildAvatarUrl(
              transporterProfile.id,
              transporterProfile.avatarUpdatedAt,
              Boolean(transporterProfile.avatarData)
            )
          : null,
        vehicleId: resolvedVehicleId,
        vehicleLabel,
        quotedFee: Number(fee.toFixed(2)),
        estimatedHours: typeof estimatedHours === 'string' ? estimatedHours.trim() : 'Same Day',
        notes: typeof notes === 'string' ? notes.trim() : '',
        status: 'pending',
        submittedAt: new Date().toISOString(),
      };

      const existingQuotes = Array.isArray(job.quotations) ? job.quotations : [];
      const nextQuotes = [
        ...existingQuotes.filter((q: any) => q.transporterId !== req.authUser!.id),
        newQuote,
      ];

      await db
        .update(transportJobs)
        .set({ quotations: nextQuotes, updatedAt: new Date() })
        .where(eq(transportJobs.id, jobId));

      await db.insert(notifications).values({
        userId: job.requesterId,
        title: `New Transport Quote: $${fee.toFixed(2)}`,
        body: `${req.authUser!.fullName} quoted $${fee.toFixed(2)} for ${job.pickupLocation} → ${job.destination}.`,
        category: 'transport',
      });

      await writeAudit(req.authUser!.id, 'TRANSPORT_QUOTE_SUBMITTED', 'transport_job', jobId, {
        quotedFee: newQuote.quotedFee,
      });

      res.status(201).json({ quote: newQuote, quotations: nextQuotes });
    }
  );

  router.post(
    '/transport-jobs/:id/select-quote',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const jobId = req.params.id;
      const { quoteId } = req.body ?? {};
      if (!isValidUuid(jobId) || typeof quoteId !== 'string' || !quoteId.trim()) {
        res.status(400).json({ error: 'Valid transport job ID and quote ID are required.' });
        return;
      }

      const [job] = await db
        .select()
        .from(transportJobs)
        .where(eq(transportJobs.id, jobId))
        .limit(1);
      if (!job) {
        res.status(404).json({ error: 'Transport job not found.' });
        return;
      }
      if (job.requesterId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Only the requesting farmer/shipper can select a quotation.' });
        return;
      }
      if (job.status !== 'requested') {
        res.status(409).json({ error: 'A transporter is already assigned to this run.' });
        return;
      }

      const quotes = Array.isArray(job.quotations) ? (job.quotations as any[]) : [];
      const chosen = quotes.find((q) => q.id === quoteId);
      if (!chosen) {
        res.status(404).json({ error: 'Selected transport quotation not found.' });
        return;
      }

      const nextQuotes = quotes.map((q) => ({
        ...q,
        status: q.id === quoteId ? 'accepted' : 'declined',
      }));
      const prevHist = Array.isArray(job.statusHistory) ? job.statusHistory : [];
      const nextHist = [
        ...prevHist,
        {
          status: 'claimed',
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          note: `Accepted quotation from ${chosen.transporterName} ($${Number(chosen.quotedFee).toFixed(2)})`,
          at: new Date().toISOString(),
        },
      ];

      const [updated] = await db
        .update(transportJobs)
        .set({
          transporterId: chosen.transporterId,
          vehicleId: chosen.vehicleId || null,
          quotedFee: String(Number(chosen.quotedFee).toFixed(2)),
          status: 'claimed',
          quotations: nextQuotes,
          statusHistory: nextHist,
          updatedAt: new Date(),
        })
        .where(and(eq(transportJobs.id, jobId), eq(transportJobs.status, 'requested')))
        .returning();

      if (!updated) {
        res.status(409).json({ error: 'Transport job status changed concurrently.' });
        return;
      }

      await db.insert(notifications).values({
        userId: chosen.transporterId,
        title: 'Transport Quotation Accepted',
        body: `${req.authUser!.fullName} accepted your $${Number(chosen.quotedFee).toFixed(2)} quotation for ${job.pickupLocation} → ${job.destination}.`,
        category: 'transport',
      });

      await writeAudit(req.authUser!.id, 'TRANSPORT_QUOTE_ACCEPTED', 'transport_job', jobId, {
        quoteId,
        transporterId: chosen.transporterId,
        quotedFee: chosen.quotedFee,
      });

      res.json({ job: updated });
    }
  );

  router.patch(
    '/transport-jobs/:id/confirm-delivery',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const jobId = req.params.id;
      if (!isValidUuid(jobId)) {
        res.status(400).json({ error: 'Invalid transport job ID.' });
        return;
      }

      const [job] = await db
        .select()
        .from(transportJobs)
        .where(eq(transportJobs.id, jobId))
        .limit(1);
      if (!job) {
        res.status(404).json({ error: 'Transport job not found.' });
        return;
      }
      if (job.requesterId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Only the shipper can confirm delivery on this job.' });
        return;
      }
      if (!['claimed', 'in_transit'].includes(job.status)) {
        res.status(400).json({
          error: `Cannot confirm delivery while transport job is '${job.status}'.`,
        });
        return;
      }

      const prevHist = Array.isArray(job.statusHistory) ? job.statusHistory : [];
      const nextHist = [
        ...prevHist,
        {
          status: 'delivered',
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          note:
            typeof req.body?.note === 'string' && req.body.note.trim()
              ? req.body.note.trim()
              : 'Delivery confirmed by shipper',
          at: new Date().toISOString(),
        },
      ];

      const [updated] = await db
        .update(transportJobs)
        .set({ status: 'delivered', statusHistory: nextHist, updatedAt: new Date() })
        .where(eq(transportJobs.id, jobId))
        .returning();

      if (job.transporterId) {
        await db.insert(notifications).values({
          userId: job.transporterId,
          title: 'Delivery Confirmed by Farmer',
          body: `${req.authUser!.fullName} confirmed delivery for ${job.pickupLocation} → ${job.destination}.`,
          category: 'transport',
        });
      }

      await writeAudit(req.authUser!.id, 'TRANSPORT_DELIVERY_CONFIRMED', 'transport_job', jobId, {
        transporterId: job.transporterId,
      });

      res.json({ job: updated });
    }
  );
}
