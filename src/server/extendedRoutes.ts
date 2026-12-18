import type { Router } from 'express';
import { and, desc, eq, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import {
  auditLogs,
  cooperativeMembers,
  cooperatives,
  counties,
  extensionRecords,
  farmCrops,
  farms,
  listings,
  notifications,
  orders,
  payments,
  profiles,
  supplierOrders,
  supplierProducts,
  transportJobs,
  vehicles,
} from '../db/schema.ts';
import {
  requireApprovedUser,
  requireRoles,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import { buildAvatarUrl } from './avatarUtils.ts';
import { isValidUuid, validateGeographicHierarchy } from './geoValidation.ts';
import { serializeFarmImages, serializeListingImages } from './farmerRoutes.ts';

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

export function registerExtendedWorkspaceRoutes(router: Router): void {
  // ============================================================================
  // PHASE 2 — FARMER LISTINGS, FARMS & SELLER/BUYER ORDER FULFILLMENT
  // ============================================================================
  router.get(
    '/listings/mine',
    requireRoles(['farmer', 'cooperative', 'warehouse_operator', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const [rows, allCounties] = await Promise.all([
        db
          .select()
          .from(listings)
          .where(eq(listings.sellerId, req.authUser!.id))
          .orderBy(desc(listings.createdAt)),
        db.select().from(counties),
      ]);
      const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));
      res.json({
        listings: rows.map((l) => {
          const { productImages: _rawImgs, ...rest } = l;
          return {
            ...rest,
            pickupLocation: [l.communityName, l.districtName].filter(Boolean).join(', '),
            ...serializeListingImages(l.id, l.productImages),
            countyName: countyMap.get(l.countyId) ?? 'Liberia',
          };
        }),
      });
    }
  );

  router.patch(
    '/listings/:id',
    requireRoles(['farmer', 'cooperative', 'warehouse_operator']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid listing ID.' });
        return;
      }

      const [existing] = await db.select().from(listings).where(eq(listings.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }
      if (existing.sellerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only modify your own produce listings.' });
        return;
      }
      if (existing.status === 'suspended' && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({
          error: 'This listing was suspended by an administrator and cannot be reactivated by the seller.',
        });
        return;
      }

      const {
        cropName,
        categorySlug,
        quantity,
        pricePerUnit,
        unit,
        negotiable,
        qualityGrade,
        harvestDate,
        pickupLocation,
        communityName,
        districtName,
        description,
        status,
      } = req.body ?? {};

      const allowedStatuses = ['active', 'inactive', 'sold_out'];
      if (status !== undefined && !allowedStatuses.includes(status)) {
        res.status(400).json({ error: 'Status must be active, inactive, or sold_out.' });
        return;
      }

      const nextQty = quantity !== undefined ? Number(quantity) : Number(existing.quantity);
      const nextPrice =
        pricePerUnit !== undefined ? Number(pricePerUnit) : Number(existing.pricePerUnit);
      if (!(nextQty >= 0) || !(nextPrice > 0)) {
        res.status(400).json({ error: 'Quantity must be non-negative and price must be positive.' });
        return;
      }

      const nextStatus =
        status !== undefined
          ? status
          : nextQty === 0
            ? 'sold_out'
            : existing.status;

      const nextCommunity =
        typeof pickupLocation === 'string'
          ? pickupLocation.trim()
          : typeof communityName === 'string'
            ? communityName.trim()
            : existing.communityName;

      const [updated] = await db
        .update(listings)
        .set({
          cropName:
            typeof cropName === 'string' && cropName.trim().length >= 2
              ? cropName.trim()
              : existing.cropName,
          categorySlug:
            typeof categorySlug === 'string' && categorySlug.trim()
              ? categorySlug.trim()
              : existing.categorySlug,
          quantity: String(nextQty),
          unit: typeof unit === 'string' && unit.trim() ? unit.trim() : existing.unit,
          pricePerUnit: String(nextPrice.toFixed(2)),
          negotiable: negotiable !== undefined ? Boolean(negotiable) : existing.negotiable,
          qualityGrade:
            typeof qualityGrade === 'string' && qualityGrade.trim()
              ? qualityGrade.trim()
              : existing.qualityGrade,
          harvestDate: typeof harvestDate === 'string' ? harvestDate.trim() : existing.harvestDate,
          communityName: nextCommunity,
          districtName:
            typeof districtName === 'string' ? districtName.trim() : existing.districtName,
          description: typeof description === 'string' ? description.trim() : existing.description,
          status: nextStatus,
          updatedAt: new Date(),
        })
        .where(eq(listings.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'LISTING_UPDATED', 'listing', id, {
        status: updated.status,
        quantity: updated.quantity,
        pricePerUnit: updated.pricePerUnit,
      });

      const { productImages: _rawImgs, ...restUpdated } = updated;
      res.json({
        listing: {
          ...restUpdated,
          pickupLocation: [updated.communityName, updated.districtName].filter(Boolean).join(', '),
          ...serializeListingImages(updated.id, updated.productImages),
        },
      });
    }
  );

  router.delete(
    '/listings/:id',
    requireRoles(['farmer', 'cooperative', 'warehouse_operator']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid listing ID.' });
        return;
      }
      const [existing] = await db.select().from(listings).where(eq(listings.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }
      if (existing.sellerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only delete your own produce listings.' });
        return;
      }

      const [orderRef] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.listingId, id))
        .limit(1);
      if (orderRef) {
        res.status(409).json({
          error:
            'This listing has historical order records. Mark it inactive or sold out instead of deleting.',
        });
        return;
      }

      await db.delete(listings).where(eq(listings.id, id));
      await writeAudit(req.authUser!.id, 'LISTING_DELETED', 'listing', id, {
        cropName: existing.cropName,
      });
      res.json({ ok: true });
    }
  );

  router.patch(
    '/farms/:id',
    requireRoles(['farmer', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid farm ID.' });
        return;
      }
      const [existing] = await db.select().from(farms).where(eq(farms.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Farm not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only edit your own farms.' });
        return;
      }

      const {
        name,
        countyId,
        districtId,
        localityId,
        sizeAcres,
        primaryCrops,
        ownershipType,
        status,
      } = req.body ?? {};

      const geo = await validateGeographicHierarchy(
        db,
        {
          countyId: countyId ?? existing.countyId,
          districtId: districtId === undefined ? existing.districtId : districtId,
          localityId: localityId === undefined ? existing.localityId : localityId,
        },
        { requireCounty: true }
      );
      if (!geo.valid || !geo.countyId) {
        res.status(400).json({ error: geo.error || 'Invalid farm location.' });
        return;
      }

      if (status !== undefined && !['active', 'inactive'].includes(status)) {
        res.status(400).json({ error: 'Farm status must be active or inactive.' });
        return;
      }

      const [updated] = await db
        .update(farms)
        .set({
          name:
            typeof name === 'string' && name.trim().length >= 2 ? name.trim() : existing.name,
          countyId: geo.countyId,
          districtId: geo.districtId,
          localityId: geo.localityId,
          districtName: geo.districtName,
          communityName: geo.communityName,
          sizeAcres:
            sizeAcres !== undefined
              ? String(Math.max(0.1, Number(sizeAcres) || 1))
              : existing.sizeAcres,
          primaryCrops:
            typeof primaryCrops === 'string' && primaryCrops.trim()
              ? primaryCrops.trim()
              : existing.primaryCrops,
          ownershipType:
            typeof ownershipType === 'string' && ownershipType.trim()
              ? ownershipType.trim()
              : existing.ownershipType,
          status: status ?? existing.status,
          updatedAt: new Date(),
        })
        .where(eq(farms.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'FARM_UPDATED', 'farm', id, {
        name: updated.name,
        countyId: updated.countyId,
        status: updated.status,
      });

      const { farmPhotos: _fp, ...restFarm } = updated;
      res.json({
        farm: {
          ...restFarm,
          ...serializeFarmImages(updated.id, updated.farmPhotos),
          activityLogs: Array.isArray(updated.activityLogs) ? updated.activityLogs : [],
        },
      });
    }
  );

  router.delete(
    '/farms/:id',
    requireRoles(['farmer', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid farm ID.' });
        return;
      }
      const [existing] = await db.select().from(farms).where(eq(farms.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Farm not found.' });
        return;
      }
      if (existing.ownerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only remove your own farms.' });
        return;
      }

      const [[cropRef], [listingRef]] = await Promise.all([
        db.select({ id: farmCrops.id }).from(farmCrops).where(eq(farmCrops.farmId, id)).limit(1),
        db.select({ id: listings.id }).from(listings).where(eq(listings.farmId, id)).limit(1),
      ]);

      if (cropRef || listingRef) {
        const [deactivated] = await db
          .update(farms)
          .set({ status: 'inactive', updatedAt: new Date() })
          .where(eq(farms.id, id))
          .returning();
        await writeAudit(req.authUser!.id, 'FARM_DEACTIVATED', 'farm', id, {
          reason: 'Historical crop or listing records preserved',
        });
        res.json({ ok: true, mode: 'deactivated', farm: deactivated });
        return;
      }

      await db.delete(farms).where(eq(farms.id, id));
      await writeAudit(req.authUser!.id, 'FARM_DELETED', 'farm', id, { name: existing.name });
      res.json({ ok: true, mode: 'deleted' });
    }
  );

  // Seller-side fulfillment & Buyer delivery confirmation / cancellation (Phase 5 hardened)
  router.patch('/orders/:id/status', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }
    const { orderStatus, note } = req.body ?? {};
    const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const userId = req.authUser!.id;
    const isSeller = order.sellerId === userId;
    const isBuyer = order.buyerId === userId;
    const isSuperAdmin = req.authUser!.roleCode === 'super_admin';
    if (!isSeller && !isBuyer && !isSuperAdmin) {
      res.status(403).json({ error: 'Only the buyer, seller, or Super Admin may update this order.' });
      return;
    }

    // Critical Phase 5 safeguard: an order cannot become financially completed without confirmed payment!
    const hasConfirmedPayment =
      order.paymentStatus === 'confirmed' || order.paymentStatus === 'settled';
    if (orderStatus === 'completed' && !hasConfirmedPayment) {
      res.status(409).json({
        error:
          'Order cannot be completed until direct buyer-to-farmer payment has been explicitly confirmed by the receiving farmer.',
      });
      return;
    }

    const sellerTransitions: Record<string, string[]> = {
      awaiting_payment: ['cancelled'],
      payment_reported: ['cancelled'],
      payment_confirmed: ['processing', 'awaiting_pickup', 'in_transit', 'delivered'],
      confirmed: ['preparing', 'processing', 'awaiting_pickup', 'dispatched', 'in_transit', 'delivered'],
      preparing: ['awaiting_pickup', 'dispatched', 'in_transit', 'delivered', 'completed'],
      processing: ['awaiting_pickup', 'in_transit', 'delivered', 'completed'],
      awaiting_pickup: ['in_transit', 'delivered', 'completed'],
      dispatched: ['in_transit', 'delivered', 'completed'],
      in_transit: ['delivered', 'completed'],
      delivered: ['completed'],
    };

    const buyerTransitions: Record<string, string[]> = {
      awaiting_payment: ['cancelled'],
      payment_reported: ['disputed'],
      payment_confirmed: ['disputed'],
      confirmed: ['cancelled', 'disputed', 'completed'],
      preparing: ['cancelled', 'disputed', 'completed'],
      processing: ['disputed', 'completed'],
      awaiting_pickup: ['disputed', 'completed'],
      dispatched: ['delivered', 'completed', 'disputed'],
      in_transit: ['delivered', 'completed', 'disputed'],
      delivered: ['completed', 'disputed'],
    };

    const allowedForActor = new Set<string>([
      ...(isSeller ? sellerTransitions[order.orderStatus] ?? [] : []),
      ...(isBuyer ? buyerTransitions[order.orderStatus] ?? [] : []),
      ...(isSuperAdmin
        ? [
            'payment_confirmed',
            'processing',
            'awaiting_pickup',
            'in_transit',
            'delivered',
            'completed',
            'cancelled',
            'disputed',
          ]
        : []),
    ]);

    if (typeof orderStatus !== 'string' || !allowedForActor.has(orderStatus)) {
      res.status(400).json({
        error: `Invalid order transition from '${order.orderStatus}' to '${orderStatus}'.`,
      });
      return;
    }

    if (orderStatus === 'disputed' && (typeof note !== 'string' || note.trim().length < 4)) {
      res.status(400).json({ error: 'Provide a clear dispute reason (4+ characters).' });
      return;
    }

    const { appendOrderHistory, createLinkedNotification, issueOfficialReceipt } = await import(
      './transactionHelpers.ts'
    );
    const { commissions } = await import('../db/schema.ts');

    const updated = await db.transaction(async (tx) => {
      if (orderStatus === 'cancelled' && order.orderStatus !== 'cancelled' && order.listingId) {
        const [listingRow] = await tx
          .select()
          .from(listings)
          .where(eq(listings.id, order.listingId))
          .limit(1);
        if (listingRow && listingRow.status !== 'suspended' && listingRow.status !== 'archived') {
          const restored = Number(listingRow.quantity) + Number(order.quantity);
          await tx
            .update(listings)
            .set({
              quantity: String(restored),
              status: listingRow.status === 'sold_out' && restored > 0 ? 'active' : listingRow.status,
              updatedAt: new Date(),
            })
            .where(eq(listings.id, listingRow.id));
        }
        if (listingRow?.farmCropId) {
          await tx
            .update(farmCrops)
            .set({
              availableQuantity: sql`${farmCrops.availableQuantity} + ${Number(order.quantity)}`,
              soldQuantity: sql`GREATEST(0, ${farmCrops.soldQuantity} - ${Number(order.quantity)})`,
              updatedAt: new Date(),
            })
            .where(eq(farmCrops.id, listingRow.farmCropId));
        }
      }

      const nextHistory = appendOrderHistory(order.statusHistory, {
        status: orderStatus,
        actorId: userId,
        actorName: req.authUser!.fullName,
        note:
          typeof note === 'string' && note.trim()
            ? note.trim()
            : `Order moved to ${orderStatus.replace(/_/g, ' ')}`,
      });

      const shouldPromoteCommission =
        (orderStatus === 'delivered' || orderStatus === 'completed') && hasConfirmedPayment;

      let nextCommissionStatus = order.commissionStatus;
      if (shouldPromoteCommission) {
        const [comm] = await tx
          .select()
          .from(commissions)
          .where(eq(commissions.orderId, id))
          .limit(1);
        if (
          comm &&
          comm.status === 'not_yet_due' &&
          Number(comm.commissionAmount) > 0 &&
          Number(comm.ratePercent) > 0
        ) {
          await tx
            .update(commissions)
            .set({ status: 'payable', updatedAt: new Date() })
            .where(eq(commissions.id, comm.id));
          nextCommissionStatus = 'payable';
        } else if (!comm && order.commissionStatus === 'not_yet_due') {
          nextCommissionStatus = 'not_applicable';
        }
      }

      const [nextOrder] = await tx
        .update(orders)
        .set({
          orderStatus,
          paymentStatus: orderStatus === 'cancelled' ? 'cancelled' : order.paymentStatus,
          commissionStatus: nextCommissionStatus,
          completedAt: orderStatus === 'completed' ? new Date() : order.completedAt,
          disputeReason:
            orderStatus === 'disputed' && typeof note === 'string'
              ? note.trim()
              : order.disputeReason,
          statusHistory: nextHistory,
          notes: typeof note === 'string' && note.trim() ? note.trim() : order.notes,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, id))
        .returning();

      if (orderStatus === 'cancelled') {
        await tx
          .update(payments)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(eq(payments.orderId, id));
      }

      if (orderStatus === 'completed' && hasConfirmedPayment) {
        const [payRow] = await tx
          .select()
          .from(payments)
          .where(eq(payments.orderId, id))
          .limit(1);
        await issueOfficialReceipt(tx, {
          receiptType: 'completed_order',
          orderId: order.id,
          paymentId: payRow?.id ?? null,
          payerId: order.buyerId,
          payeeId: order.sellerId,
          amount: order.totalValue,
          currency: order.currency,
          paymentMethod: payRow?.method || 'Direct Farmer Payment',
          transactionReference: payRow?.transactionReference || '',
          paymentDate: payRow?.paymentDate || new Date().toISOString().slice(0, 10),
          verificationStatus: 'completed',
          description: `Completed agricultural produce order ${order.orderCode}: ${order.productName} (${order.quantity} ${order.unit})`,
          snapshotJson: {
            orderCode: order.orderCode,
            productName: order.productName,
            quantity: order.quantity,
            unit: order.unit,
            paymentConfirmedAt: order.paymentConfirmedAt,
            completedBy: req.authUser!.fullName,
          },
          issuedById: userId,
          isTest: order.isTest,
        });
      }

      return nextOrder;
    });

    const counterpartyId = isSeller ? order.buyerId : order.sellerId;
    await createLinkedNotification(
      {
        userId: counterpartyId,
        title: `Order ${order.orderCode} Updated`,
        body: `Order ${order.orderCode} (${order.productName}) is now ${orderStatus.replace(/_/g, ' ')}.`,
        category: 'order',
        linkType: 'order',
        linkId: id,
        linkSection: 'orders',
        dedupeKey: `order_status:${id}:${orderStatus}`,
      },
      db
    );

    await writeAudit(userId, 'ORDER_STATUS_UPDATED', 'order', id, {
      orderCode: order.orderCode,
      from: order.orderStatus,
      to: orderStatus,
    });

    res.json({ order: updated });
  });

  // ============================================================================
  // PHASE 3 & 5 — SUPPLIER CATALOG MANAGEMENT & BUYER INPUT ORDERS
  // ============================================================================
  router.get(
    '/supplies/mine',
    requireRoles(['supplier', 'cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const rows = await db
        .select()
        .from(supplierProducts)
        .where(eq(supplierProducts.supplierId, req.authUser!.id))
        .orderBy(desc(supplierProducts.createdAt));

      res.json({
        supplies: rows.map((s) => ({
          ...s,
          lowStock: s.stockQuantity <= s.lowStockThreshold,
        })),
      });
    }
  );

  router.patch(
    '/supplies/:id',
    requireRoles(['supplier', 'cooperative']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid supply product ID.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(supplierProducts)
        .where(eq(supplierProducts.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Supply item not found.' });
        return;
      }
      if (existing.supplierId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Suppliers can only modify their own products.' });
        return;
      }

      const {
        name,
        category,
        unit,
        pricePerUnit,
        stockQuantity,
        lowStockThreshold,
        description,
        isActive,
      } = req.body ?? {};

      const nextPrice =
        pricePerUnit !== undefined ? Number(pricePerUnit) : Number(existing.pricePerUnit);
      const nextStock =
        stockQuantity !== undefined ? Math.trunc(Number(stockQuantity)) : existing.stockQuantity;
      const nextThreshold =
        lowStockThreshold !== undefined
          ? Math.max(0, Math.trunc(Number(lowStockThreshold)))
          : existing.lowStockThreshold;

      if (!(nextPrice > 0) || nextStock < 0) {
        res.status(400).json({ error: 'Price must be positive and stock cannot be negative.' });
        return;
      }

      const [updated] = await db
        .update(supplierProducts)
        .set({
          name:
            typeof name === 'string' && name.trim().length >= 2 ? name.trim() : existing.name,
          category:
            typeof category === 'string' && category.trim() ? category.trim() : existing.category,
          unit: typeof unit === 'string' && unit.trim() ? unit.trim() : existing.unit,
          pricePerUnit: String(nextPrice.toFixed(2)),
          stockQuantity: nextStock,
          lowStockThreshold: nextThreshold,
          description:
            typeof description === 'string' ? description.trim() : existing.description,
          isActive: typeof isActive === 'boolean' ? isActive : existing.isActive,
          updatedAt: new Date(),
        })
        .where(eq(supplierProducts.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'SUPPLY_ITEM_UPDATED', 'supplier_product', id, {
        name: updated.name,
        pricePerUnit: updated.pricePerUnit,
        stockQuantity: updated.stockQuantity,
        isActive: updated.isActive,
      });

      res.json({
        supply: {
          ...updated,
          lowStock: updated.stockQuantity <= updated.lowStockThreshold,
        },
      });
    }
  );

  router.get('/supply-orders', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const userId = req.authUser!.id;
    const isSuperAdmin = req.authUser!.roleCode === 'super_admin';
    const isCountyAdmin = req.authUser!.roleCode === 'county_admin';
    const adminCountyId = req.authUser!.countyId;

    const [orderRows, products, allProfiles] = await Promise.all([
      isSuperAdmin || isCountyAdmin
        ? db.select().from(supplierOrders).orderBy(desc(supplierOrders.createdAt)).limit(80)
        : db
            .select()
            .from(supplierOrders)
            .where(sql`${supplierOrders.buyerId} = ${userId} OR ${supplierOrders.supplierId} = ${userId}`)
            .orderBy(desc(supplierOrders.createdAt))
            .limit(60),
      db.select().from(supplierProducts),
      db.select().from(profiles),
    ]);

    const productMap = new Map(products.map((p) => [p.id, p]));
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const visibleRows = isCountyAdmin
      ? adminCountyId
        ? orderRows.filter((o) => {
            const supplier = profileMap.get(o.supplierId);
            const buyer = o.buyerId ? profileMap.get(o.buyerId) : null;
            return supplier?.countyId === adminCountyId || buyer?.countyId === adminCountyId;
          })
        : []
      : orderRows;

    res.json({
      supplyOrders: visibleRows.map((o) => {
        const prod = productMap.get(o.productId);
        const supplier = profileMap.get(o.supplierId);
        const buyer = o.buyerId ? profileMap.get(o.buyerId) : null;
        return {
          ...o,
          productName: prod?.name ?? 'Agricultural Input',
          unit: prod?.unit ?? 'bag',
          supplierName: supplier?.fullName ?? 'Agri Supplier',
          supplierAvatarUrl: supplier
            ? buildAvatarUrl(supplier.id, supplier.avatarUpdatedAt, Boolean(supplier.avatarData))
            : null,
          buyerAvatarUrl: buyer
            ? buildAvatarUrl(buyer.id, buyer.avatarUpdatedAt, Boolean(buyer.avatarData))
            : null,
        };
      }),
    });
  });

  router.post('/supply-orders', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const { productId, quantity, deliveryLocation } = req.body ?? {};
    const qty = Math.trunc(Number(quantity));

    if (
      !isValidUuid(productId) ||
      !(qty > 0) ||
      typeof deliveryLocation !== 'string' ||
      !deliveryLocation.trim()
    ) {
      res.status(400).json({
        error: 'Valid input product, positive quantity, and delivery location are required.',
      });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [prod] = await tx
        .select()
        .from(supplierProducts)
        .where(eq(supplierProducts.id, productId))
        .limit(1);

      if (!prod || !prod.isActive) {
        return { status: 404 as const, error: 'Input product is unavailable.' };
      }
      if (prod.stockQuantity < qty) {
        return {
          status: 400 as const,
          error: `Only ${prod.stockQuantity} ${prod.unit}(s) available in stock.`,
        };
      }

      const [decremented] = await tx
        .update(supplierProducts)
        .set({
          stockQuantity: sql`${supplierProducts.stockQuantity} - ${qty}`,
          updatedAt: new Date(),
        })
        .where(and(eq(supplierProducts.id, productId), sql`${supplierProducts.stockQuantity} >= ${qty}`))
        .returning();

      if (!decremented) {
        return { status: 409 as const, error: 'Insufficient stock remaining.' };
      }

      const totalAmount = Number((qty * Number(prod.pricePerUnit)).toFixed(2));
      const [created] = await tx
        .insert(supplierOrders)
        .values({
          supplierId: prod.supplierId,
          productId: prod.id,
          buyerId: req.authUser!.id,
          buyerName: req.authUser!.fullName,
          quantity: qty,
          totalAmount: String(totalAmount.toFixed(2)),
          currency: prod.currency,
          deliveryLocation: deliveryLocation.trim(),
          deliveryStatus: 'pending',
        })
        .returning();

      return { status: 201 as const, created, prod, totalAmount };
    });

    if (result.status !== 201) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    await db.insert(notifications).values({
      userId: result.prod.supplierId,
      title: 'New Agricultural Input Order',
      body: `${req.authUser!.fullName} ordered ${qty} ${result.prod.unit}(s) of ${result.prod.name} ($${result.totalAmount.toFixed(2)}).`,
      category: 'order',
    });

    await writeAudit(req.authUser!.id, 'SUPPLY_ORDER_PLACED', 'supplier_order', result.created.id, {
      productId,
      quantity: qty,
      totalAmount: result.totalAmount,
    });

    res.status(201).json({ supplyOrder: result.created });
  });

  router.patch(
    '/supply-orders/:id/status',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid input order ID.' });
        return;
      }
      const { deliveryStatus } = req.body ?? {};
      const [existing] = await db
        .select()
        .from(supplierOrders)
        .where(eq(supplierOrders.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Input order not found.' });
        return;
      }

      const userId = req.authUser!.id;
      const isSupplier = existing.supplierId === userId;
      const isBuyer = existing.buyerId === userId;
      if (!isSupplier && !isBuyer && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Not authorized to update this input order.' });
        return;
      }

      const supplierAllowed: Record<string, string[]> = {
        pending: ['preparing', 'dispatched'],
        preparing: ['dispatched', 'delivered'],
        dispatched: ['delivered'],
      };
      const buyerAllowed: Record<string, string[]> = {
        pending: ['cancelled', 'delivered'],
        preparing: ['delivered'],
        dispatched: ['delivered'],
      };

      const allowed = new Set<string>([
        ...(isSupplier ? supplierAllowed[existing.deliveryStatus] ?? [] : []),
        ...(isBuyer ? buyerAllowed[existing.deliveryStatus] ?? [] : []),
      ]);
      if (typeof deliveryStatus !== 'string' || !allowed.has(deliveryStatus)) {
        res.status(400).json({
          error: `Cannot transition input order from '${existing.deliveryStatus}' to '${deliveryStatus}'.`,
        });
        return;
      }

      const updated = await db.transaction(async (tx) => {
        if (deliveryStatus === 'cancelled' && existing.deliveryStatus !== 'cancelled') {
          await tx
            .update(supplierProducts)
            .set({
              stockQuantity: sql`${supplierProducts.stockQuantity} + ${existing.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(supplierProducts.id, existing.productId));
        }

        const [next] = await tx
          .update(supplierOrders)
          .set({ deliveryStatus, updatedAt: new Date() })
          .where(eq(supplierOrders.id, id))
          .returning();
        return next;
      });

      const notifyUserId = isSupplier ? existing.buyerId : existing.supplierId;
      if (notifyUserId) {
        await db.insert(notifications).values({
          userId: notifyUserId,
          title: 'Input Order Status Updated',
          body: `Agricultural input order status is now ${deliveryStatus}.`,
          category: 'order',
        });
      }

      await writeAudit(userId, 'SUPPLY_ORDER_UPDATED', 'supplier_order', id, {
        from: existing.deliveryStatus,
        to: deliveryStatus,
      });

      res.json({ supplyOrder: updated });
    }
  );

  // ============================================================================
  // PHASE 4 — TRANSPORTER VEHICLES
  // ============================================================================
  router.get(
    '/vehicles',
    requireRoles(['transporter', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const rows = await db
        .select()
        .from(vehicles)
        .where(eq(vehicles.transporterId, req.authUser!.id))
        .orderBy(desc(vehicles.createdAt));
      res.json({ vehicles: rows });
    }
  );

  router.post(
    '/vehicles',
    requireRoles(['transporter']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        vehicleName,
        vehicleType,
        registrationNumber,
        carryingCapacity,
        capacityUnit,
        operatingArea,
      } = req.body ?? {};
      if (typeof vehicleName !== 'string' || vehicleName.trim().length < 2) {
        res.status(400).json({ error: 'Vehicle name is required.' });
        return;
      }

      const [created] = await db
        .insert(vehicles)
        .values({
          transporterId: req.authUser!.id,
          vehicleName: vehicleName.trim(),
          vehicleType:
            typeof vehicleType === 'string' && vehicleType.trim()
              ? vehicleType.trim()
              : 'Cargo Pickup',
          registrationNumber:
            typeof registrationNumber === 'string' ? registrationNumber.trim() : '',
          carryingCapacity: String(Math.max(0.5, Number(carryingCapacity) || 2)),
          capacityUnit:
            typeof capacityUnit === 'string' && capacityUnit.trim() ? capacityUnit.trim() : 'tons',
          operatingArea: typeof operatingArea === 'string' ? operatingArea.trim() : '',
          availabilityStatus: 'available',
        })
        .returning();

      await writeAudit(req.authUser!.id, 'VEHICLE_REGISTERED', 'vehicle', created.id, {
        vehicleName: created.vehicleName,
        vehicleType: created.vehicleType,
      });

      res.status(201).json({ vehicle: created });
    }
  );

  // ============================================================================
  // PHASE 7 — COOPERATIVE PROFILE, MEMBER ROSTER & AGGREGATION
  // ============================================================================
  router.get(
    '/cooperatives/mine',
    requireRoles(['cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const isSuperAdmin = req.authUser!.roleCode === 'super_admin';
      const [coops, allCounties] = await Promise.all([
        isSuperAdmin
          ? db.select().from(cooperatives).orderBy(desc(cooperatives.createdAt))
          : db
              .select()
              .from(cooperatives)
              .where(eq(cooperatives.adminUserId, req.authUser!.id))
              .orderBy(desc(cooperatives.createdAt)),
        db.select().from(counties),
      ]);

      const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));
      const coopIds = coops.map((c) => c.id);
      const members =
        coopIds.length > 0
          ? await db
              .select()
              .from(cooperativeMembers)
              .orderBy(desc(cooperativeMembers.createdAt))
          : [];

      res.json({
        cooperatives: coops.map((c) => {
          const roster = members.filter((m) => m.cooperativeId === c.id);
          const activeMembers = roster.filter((m) => m.status === 'active');
          const totalContributedKg = roster.reduce(
            (sum, m) => sum + (Number(m.contributedQuantity) || 0),
            0
          );
          const totalPayouts = roster.reduce((sum, m) => sum + (Number(m.payoutAmount) || 0), 0);
          return {
            ...c,
            countyName: c.countyId ? countyMap.get(c.countyId) ?? 'Liberia' : 'Liberia',
            members: roster,
            activeMemberCount: activeMembers.length,
            totalContributedKg,
            totalPayouts,
          };
        }),
      });
    }
  );

  router.patch(
    '/cooperatives/:id',
    requireRoles(['cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid cooperative ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(cooperatives)
        .where(eq(cooperatives.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Cooperative not found.' });
        return;
      }
      if (existing.adminUserId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Only the cooperative manager can edit this profile.' });
        return;
      }

      const { name, countyId, districtName, communityName, focusCommodities, description } =
        req.body ?? {};

      const geo = await validateGeographicHierarchy(db, {
        countyId: countyId ?? existing.countyId,
      });
      if (!geo.valid) {
        res.status(400).json({ error: geo.error || 'Invalid county.' });
        return;
      }

      const [updated] = await db
        .update(cooperatives)
        .set({
          name:
            typeof name === 'string' && name.trim().length >= 2 ? name.trim() : existing.name,
          countyId: geo.countyId,
          districtName:
            typeof districtName === 'string' ? districtName.trim() : existing.districtName,
          communityName:
            typeof communityName === 'string' ? communityName.trim() : existing.communityName,
          focusCommodities:
            typeof focusCommodities === 'string'
              ? focusCommodities.trim()
              : existing.focusCommodities,
          description: typeof description === 'string' ? description.trim() : existing.description,
          updatedAt: new Date(),
        })
        .where(eq(cooperatives.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'COOPERATIVE_UPDATED', 'cooperative', id, {
        name: updated.name,
      });

      res.json({ cooperative: updated });
    }
  );

  router.post(
    '/cooperatives/:id/members',
    requireRoles(['cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const coopId = req.params.id;
      if (!isValidUuid(coopId)) {
        res.status(400).json({ error: 'Invalid cooperative ID.' });
        return;
      }
      const [coop] = await db
        .select()
        .from(cooperatives)
        .where(eq(cooperatives.id, coopId))
        .limit(1);
      if (!coop) {
        res.status(404).json({ error: 'Cooperative not found.' });
        return;
      }
      if (coop.adminUserId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Only the cooperative manager can add members.' });
        return;
      }

      const {
        memberName,
        phone,
        farmLocation,
        primaryCrops,
        contributedQuantity,
        unit,
        payoutAmount,
      } = req.body ?? {};
      if (typeof memberName !== 'string' || memberName.trim().length < 2) {
        res.status(400).json({ error: 'Member name is required.' });
        return;
      }

      const [created] = await db
        .insert(cooperativeMembers)
        .values({
          cooperativeId: coopId,
          memberName: memberName.trim(),
          phone: typeof phone === 'string' ? phone.trim() : '',
          farmLocation: typeof farmLocation === 'string' ? farmLocation.trim() : '',
          primaryCrops: typeof primaryCrops === 'string' ? primaryCrops.trim() : 'Cocoa, Rice',
          contributedQuantity: String(Math.max(0, Number(contributedQuantity) || 0)),
          unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'kg',
          payoutAmount: String(Math.max(0, Number(payoutAmount) || 0).toFixed(2)),
          status: 'active',
        })
        .returning();

      await writeAudit(req.authUser!.id, 'COOPERATIVE_MEMBER_ADDED', 'cooperative_member', created.id, {
        cooperativeId: coopId,
        memberName: created.memberName,
      });

      res.status(201).json({ member: created });
    }
  );

  router.patch(
    '/cooperatives/:id/members/:memberId',
    requireRoles(['cooperative', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const coopId = req.params.id;
      const memberId = req.params.memberId;
      if (!isValidUuid(coopId) || !isValidUuid(memberId)) {
        res.status(400).json({ error: 'Invalid ID.' });
        return;
      }
      const [coop] = await db
        .select()
        .from(cooperatives)
        .where(eq(cooperatives.id, coopId))
        .limit(1);
      if (!coop) {
        res.status(404).json({ error: 'Cooperative not found.' });
        return;
      }
      if (coop.adminUserId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Only the cooperative manager can update members.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(cooperativeMembers)
        .where(and(eq(cooperativeMembers.id, memberId), eq(cooperativeMembers.cooperativeId, coopId)))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Member record not found.' });
        return;
      }

      const { contributedQuantity, payoutAmount, status, primaryCrops, farmLocation } = req.body ?? {};
      if (status !== undefined && !['active', 'inactive', 'removed'].includes(status)) {
        res.status(400).json({ error: 'Status must be active, inactive, or removed.' });
        return;
      }

      // Note: 'removed' preserves historical contribution & payout records rather than deleting
      const [updated] = await db
        .update(cooperativeMembers)
        .set({
          contributedQuantity:
            contributedQuantity !== undefined
              ? String(Math.max(0, Number(contributedQuantity) || 0))
              : existing.contributedQuantity,
          payoutAmount:
            payoutAmount !== undefined
              ? String(Math.max(0, Number(payoutAmount) || 0).toFixed(2))
              : existing.payoutAmount,
          primaryCrops:
            typeof primaryCrops === 'string' ? primaryCrops.trim() : existing.primaryCrops,
          farmLocation:
            typeof farmLocation === 'string' ? farmLocation.trim() : existing.farmLocation,
          status: status ?? existing.status,
          updatedAt: new Date(),
        })
        .where(eq(cooperativeMembers.id, memberId))
        .returning();

      await writeAudit(
        req.authUser!.id,
        'COOPERATIVE_MEMBER_UPDATED',
        'cooperative_member',
        memberId,
        { cooperativeId: coopId, status: updated.status }
      );

      res.json({ member: updated });
    }
  );

  // ============================================================================
  // PHASE 8 — EXTENSION OFFICER FIELD OPERATIONS
  // ============================================================================
  router.get(
    '/advisories/mine',
    requireRoles(['extension_officer', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const [rows, allCounties] = await Promise.all([
        db
          .select()
          .from(extensionRecords)
          .where(eq(extensionRecords.officerId, req.authUser!.id))
          .orderBy(desc(extensionRecords.createdAt)),
        db.select().from(counties),
      ]);
      const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));

      res.json({
        records: rows.map((r) => ({
          ...r,
          countyName: r.countyId ? countyMap.get(r.countyId) ?? 'Liberia' : 'All Counties',
        })),
      });
    }
  );

  router.patch(
    '/advisories/:id',
    requireRoles(['extension_officer', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid extension record ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(extensionRecords)
        .where(eq(extensionRecords.id, id))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Extension record not found.' });
        return;
      }
      if (existing.officerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'You can only edit your own extension records.' });
        return;
      }

      const { subjectName, cropOrTopic, severity, notes, status, attendeesCount } = req.body ?? {};
      if (status !== undefined && !['published', 'archived'].includes(status)) {
        res.status(400).json({ error: 'Status must be published or archived.' });
        return;
      }

      const [updated] = await db
        .update(extensionRecords)
        .set({
          subjectName:
            typeof subjectName === 'string' && subjectName.trim().length >= 2
              ? subjectName.trim()
              : existing.subjectName,
          cropOrTopic:
            typeof cropOrTopic === 'string' && cropOrTopic.trim()
              ? cropOrTopic.trim()
              : existing.cropOrTopic,
          severity:
            typeof severity === 'string' && severity.trim() ? severity.trim() : existing.severity,
          notes:
            typeof notes === 'string' && notes.trim().length >= 10
              ? notes.trim()
              : existing.notes,
          attendeesCount:
            attendeesCount !== undefined
              ? Math.max(0, Math.trunc(Number(attendeesCount) || 0))
              : existing.attendeesCount,
          status: status ?? existing.status,
          updatedAt: new Date(),
        })
        .where(eq(extensionRecords.id, id))
        .returning();

      await writeAudit(req.authUser!.id, 'EXTENSION_RECORD_UPDATED', 'extension_record', id, {
        recordType: updated.recordType,
        status: updated.status,
      });

      res.json({ record: updated });
    }
  );

  // ============================================================================
  // PHASE 9 — ADMINISTRATIVE MODERATION (SUPER ADMIN & COUNTY-SCOPED COUNTY ADMIN)
  // ============================================================================
  router.patch(
    '/admin/moderation/listings/:id',
    requireRoles(['county_admin', 'super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid listing ID.' });
        return;
      }
      const { action, reason } = req.body ?? {};
      if (!['suspend', 'archive', 'reactivate'].includes(action)) {
        res.status(400).json({ error: 'Action must be suspend, archive, or reactivate.' });
        return;
      }
      if (typeof reason !== 'string' || reason.trim().length < 4) {
        res.status(400).json({ error: 'Moderation reason (4+ characters) is required.' });
        return;
      }

      const [existing] = await db.select().from(listings).where(eq(listings.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Listing not found.' });
        return;
      }

      if (
        req.authUser!.roleCode === 'county_admin' &&
        (!req.authUser!.countyId || existing.countyId !== req.authUser!.countyId)
      ) {
        res.status(403).json({
          error: 'County Administrators can only moderate listings inside their assigned county.',
        });
        return;
      }

      const nextStatus =
        action === 'suspend' ? 'suspended' : action === 'archive' ? 'archived' : 'active';

      const [updated] = await db
        .update(listings)
        .set({
          status: nextStatus,
          moderationReason: reason.trim(),
          updatedAt: new Date(),
        })
        .where(eq(listings.id, id))
        .returning();

      await db.insert(notifications).values({
        userId: existing.sellerId,
        title: `Listing Moderation: ${existing.cropName}`,
        body: `Administrator set listing status to ${nextStatus}. Reason: ${reason.trim()}`,
        category: 'moderation',
      });

      await writeAudit(req.authUser!.id, `ADMIN_LISTING_${action.toUpperCase()}`, 'listing', id, {
        reason: reason.trim(),
        previousStatus: existing.status,
        newStatus: nextStatus,
      });

      res.json({ listing: updated });
    }
  );

  router.patch(
    '/admin/moderation/orders/:id',
    requireRoles(['county_admin', 'super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid order ID.' });
        return;
      }
      const { action, nextStatus, reason } = req.body ?? {};
      if (!['cancel', 'resolve_dispute', 'reassign_status'].includes(action)) {
        res.status(400).json({ error: 'Invalid moderation action.' });
        return;
      }
      if (typeof reason !== 'string' || reason.trim().length < 4) {
        res.status(400).json({ error: 'Moderation reason (4+ characters) is required.' });
        return;
      }

      const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      if (req.authUser!.roleCode === 'county_admin') {
        const adminCountyId = req.authUser!.countyId;
        const [seller] = await db
          .select({ countyId: profiles.countyId })
          .from(profiles)
          .where(eq(profiles.id, order.sellerId))
          .limit(1);
        const [buyer] = await db
          .select({ countyId: profiles.countyId })
          .from(profiles)
          .where(eq(profiles.id, order.buyerId))
          .limit(1);
        if (!adminCountyId || (seller?.countyId !== adminCountyId && buyer?.countyId !== adminCountyId)) {
          res.status(403).json({
            error: 'County Administrators can only moderate orders in their assigned county.',
          });
          return;
        }
      }

      const targetStatus =
        action === 'cancel'
          ? 'cancelled'
          : action === 'resolve_dispute'
            ? typeof nextStatus === 'string' && ['completed', 'cancelled', 'preparing'].includes(nextStatus)
              ? nextStatus
              : 'completed'
            : typeof nextStatus === 'string' &&
                ['confirmed', 'preparing', 'dispatched', 'completed', 'cancelled'].includes(nextStatus)
              ? nextStatus
              : 'preparing';

      const updated = await db.transaction(async (tx) => {
        if (targetStatus === 'cancelled' && order.orderStatus !== 'cancelled' && order.listingId) {
          const [listingRow] = await tx
            .select()
            .from(listings)
            .where(eq(listings.id, order.listingId))
            .limit(1);
          if (listingRow && listingRow.status !== 'suspended' && listingRow.status !== 'archived') {
            const restored = Number(listingRow.quantity) + Number(order.quantity);
            await tx
              .update(listings)
              .set({
                quantity: String(restored),
                status: listingRow.status === 'sold_out' && restored > 0 ? 'active' : listingRow.status,
                updatedAt: new Date(),
              })
              .where(eq(listings.id, listingRow.id));
          }
        }

        const [next] = await tx
          .update(orders)
          .set({
            orderStatus: targetStatus,
            notes: reason.trim(),
            updatedAt: new Date(),
          })
          .where(eq(orders.id, id))
          .returning();
        return next;
      });

      await db.insert(notifications).values([
        {
          userId: order.buyerId,
          title: `Admin Update on Order ${order.orderCode}`,
          body: `Order status set to ${targetStatus}. Reason: ${reason.trim()}`,
          category: 'moderation',
        },
        {
          userId: order.sellerId,
          title: `Admin Update on Order ${order.orderCode}`,
          body: `Order status set to ${targetStatus}. Reason: ${reason.trim()}`,
          category: 'moderation',
        },
      ]);

      await writeAudit(req.authUser!.id, `ADMIN_ORDER_${action.toUpperCase()}`, 'order', id, {
        orderCode: order.orderCode,
        previousStatus: order.orderStatus,
        newStatus: targetStatus,
        reason: reason.trim(),
      });

      res.json({ order: updated });
    }
  );

  router.patch(
    '/admin/moderation/transport-jobs/:id',
    requireRoles(['county_admin', 'super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid transport job ID.' });
        return;
      }
      const { action, reason } = req.body ?? {};
      if (!['release_stalled', 'cancel', 'mark_delivered'].includes(action)) {
        res.status(400).json({ error: 'Action must be release_stalled, cancel, or mark_delivered.' });
        return;
      }
      if (typeof reason !== 'string' || reason.trim().length < 4) {
        res.status(400).json({ error: 'Moderation reason (4+ characters) is required.' });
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

      if (req.authUser!.roleCode === 'county_admin') {
        const [reqProfile] = await db
          .select({ countyId: profiles.countyId })
          .from(profiles)
          .where(eq(profiles.id, job.requesterId))
          .limit(1);
        if (!req.authUser!.countyId || reqProfile?.countyId !== req.authUser!.countyId) {
          res.status(403).json({
            error: 'County Administrators can only moderate transport jobs in their assigned county.',
          });
          return;
        }
      }

      const nextStatus =
        action === 'release_stalled'
          ? 'requested'
          : action === 'cancel'
            ? 'cancelled'
            : 'delivered';
      const nextTransporterId = action === 'release_stalled' ? null : job.transporterId;
      const existingHistory = Array.isArray(job.statusHistory) ? job.statusHistory : [];
      const nextHistory = [
        ...existingHistory,
        {
          status: nextStatus,
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          note: `Admin moderation (${action}): ${reason.trim()}`,
          at: new Date().toISOString(),
        },
      ];

      const [updated] = await db
        .update(transportJobs)
        .set({
          status: nextStatus,
          transporterId: nextTransporterId,
          handlingNotes: reason.trim(),
          statusHistory: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(transportJobs.id, id))
        .returning();

      await db.insert(notifications).values({
        userId: job.requesterId,
        title: 'Transport Job Moderated',
        body: `Freight run (${job.pickupLocation} -> ${job.destination}) updated to ${nextStatus}. Reason: ${reason.trim()}`,
        category: 'moderation',
      });
      if (job.transporterId) {
        await db.insert(notifications).values({
          userId: job.transporterId,
          title: 'Assigned Transport Run Moderated',
          body: `Freight run (${job.pickupLocation} -> ${job.destination}) was ${action.replace('_', ' ')}. Reason: ${reason.trim()}`,
          category: 'moderation',
        });
      }

      await writeAudit(
        req.authUser!.id,
        `ADMIN_TRANSPORT_${action.toUpperCase()}`,
        'transport_job',
        id,
        { previousStatus: job.status, newStatus: nextStatus, reason: reason.trim() }
      );

      res.json({ job: updated });
    }
  );
}
