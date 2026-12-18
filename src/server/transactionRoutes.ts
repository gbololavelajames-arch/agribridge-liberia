import type { Router } from 'express';
import crypto from 'crypto';
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import {
  analyticsEvents,
  commissionPolicies,
  commissions,
  conversations,
  counties,
  districts,
  farmCrops,
  listings,
  localities,
  messages,
  offers,
  orders,
  paymentProviderConfigs,
  payments,
  profiles,
  receipts,
  roles,
  transportJobs,
  userApprovals,
  userRoles,
} from '../db/schema.ts';
import {
  requireApprovedUser,
  requireRoles,
  type AuthenticatedRequest,
} from './authMiddleware.ts';
import { buildAvatarUrl, validateAndExtractAvatar } from './avatarUtils.ts';
import { isValidUuid, validateGeographicHierarchy } from './geoValidation.ts';
import {
  getPaymentProviderReadinessStatuses,
  type PaymentProviderCode,
  type PaymentProviderMode,
} from './paymentProviders.ts';
import {
  appendOrderHistory,
  computeCommissionFromPolicy,
  createLinkedNotification,
  generateCode,
  getActiveCommissionPolicy,
  getEffectiveCommissionPolicyForDate,
  getScheduledCommissionPolicy,
  issueOfficialReceipt,
  logTxAudit,
  notifySuperAdmins,
} from './transactionHelpers.ts';

const VALID_MOMO_PROVIDERS = new Set([
  '',
  'Orange Money Liberia',
  'MTN Mobile Money Liberia',
  'Other Direct Method',
]);

function isDateString(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function isExpiredYmd(expiresAt: string | null | undefined): boolean {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt.trim())) return false;
  const today = new Date().toISOString().slice(0, 10);
  return expiresAt.trim() < today;
}

export function registerPhase5TransactionRoutes(router: Router): void {
  // ============================================================================
  // 1. FARMER / USER SEPARATE MOBILE MONEY PAYOUT PROFILE
  // ============================================================================
  router.patch('/profile/momo', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const body = req.body ?? {};

    // Never collect or store Mobile Money PINs, passcodes, or private telecom secrets.
    if (
      body.pin !== undefined ||
      body.momoPin !== undefined ||
      body.secret !== undefined ||
      body.password !== undefined
    ) {
      res.status(400).json({
        error: 'AgriBridge never collects or stores Mobile Money PINs or wallet passcodes.',
      });
      return;
    }

    const momoProvider =
      typeof body.momoProvider === 'string' ? body.momoProvider.trim() : '';
    const momoNumber = typeof body.momoNumber === 'string' ? body.momoNumber.trim() : '';
    const momoAccountName =
      typeof body.momoAccountName === 'string' ? body.momoAccountName.trim() : '';
    const momoInstructions =
      typeof body.momoInstructions === 'string' ? body.momoInstructions.trim() : '';

    if (!VALID_MOMO_PROVIDERS.has(momoProvider)) {
      res.status(400).json({
        error:
          'Payout provider must be Orange Money Liberia, MTN Mobile Money Liberia, or Other Direct Method.',
      });
      return;
    }

    if (momoProvider && momoNumber.length < 6) {
      res.status(400).json({
        error: 'Provide a valid Mobile Money payout number (at least 6 digits/characters).',
      });
      return;
    }

    if (momoProvider && momoAccountName.length < 2) {
      res.status(400).json({
        error: 'Registered Mobile Money account name is required so buyers can confirm recipient identity.',
      });
      return;
    }

    const [updated] = await db
      .update(profiles)
      .set({
        momoProvider,
        momoNumber,
        momoAccountName,
        momoInstructions,
        momoVerified: false,
        updatedAt: new Date(),
      })
      .where(eq(profiles.id, req.authUser!.id))
      .returning();

    await logTxAudit(req.authUser!.id, 'MOMO_PAYOUT_UPDATED', 'profile', req.authUser!.id, {
      momoProvider,
      hasMomoNumber: Boolean(momoNumber),
    });

    res.json({
      ok: true,
      momo: {
        momoProvider: updated.momoProvider,
        momoNumber: updated.momoNumber,
        momoAccountName: updated.momoAccountName,
        momoInstructions: updated.momoInstructions,
        momoVerified: updated.momoVerified,
      },
    });
  });

  // ============================================================================
  // 2. PUBLIC & AUTHENTICATED LISTING VIEW ANALYTICS TRACKING
  // ============================================================================
  router.post('/marketplace/listings/:id/view', async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (!db) {
      res.json({ ok: true });
      return;
    }
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid listing ID.' });
      return;
    }

    const [listing] = await db
      .select({ id: listings.id, countyId: listings.countyId, status: listings.status })
      .from(listings)
      .where(eq(listings.id, id))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }

    await db.insert(analyticsEvents).values({
      eventType: 'listing_view',
      listingId: listing.id,
      actorId: req.authUser?.id ?? null,
      countyId: listing.countyId,
      isTest: Boolean(req.body?.isTest),
    });

    res.json({ ok: true });
  });

  // ============================================================================
  // 3. QUOTATIONS & NEGOTIATION LIFECYCLE
  // ============================================================================
  router.get('/quotations', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const userId = req.authUser!.id;
    const roleCode = req.authUser!.roleCode;
    const isAdmin = roleCode === 'super_admin' || roleCode === 'county_admin';

    const [
      quoteRows,
      allListings,
      allProfiles,
      allCounties,
      allDistricts,
      allLocalities,
      activePolicy,
      scheduledPolicy,
    ] = await Promise.all([
      isAdmin
        ? db.select().from(offers).orderBy(desc(offers.updatedAt)).limit(150)
        : db
            .select()
            .from(offers)
            .where(sql`${offers.buyerId} = ${userId} OR ${offers.sellerId} = ${userId}`)
            .orderBy(desc(offers.updatedAt))
            .limit(100),
      db.select().from(listings),
      db.select().from(profiles),
      db.select().from(counties),
      db.select().from(districts),
      db.select().from(localities),
      getActiveCommissionPolicy(db),
      getScheduledCommissionPolicy(db),
    ]);

    const listingMap = new Map(allListings.map((l) => [l.id, l]));
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
    const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));
    const districtMap = new Map(allDistricts.map((d) => [d.id, d.name]));
    const localityMap = new Map(allLocalities.map((l) => [l.id, l.name]));

    const scoped =
      roleCode === 'county_admin' && req.authUser!.countyId
        ? quoteRows.filter((q) => listingMap.get(q.listingId)?.countyId === req.authUser!.countyId)
        : quoteRows;

    res.json({
      activePolicy: activePolicy
        ? {
            id: activePolicy.id,
            name: activePolicy.name,
            ratePercent: Number(activePolicy.ratePercent),
            minCommissionUsd: Number(activePolicy.minCommissionUsd),
            maxCommissionUsd:
              activePolicy.maxCommissionUsd !== null ? Number(activePolicy.maxCommissionUsd) : null,
            applicableTransactionTypes: activePolicy.applicableTransactionTypes,
            appliesToNewOnly: activePolicy.appliesToNewOnly,
            effectiveFrom: activePolicy.effectiveFrom,
            notes: activePolicy.notes,
          }
        : null,
      scheduledPolicy: scheduledPolicy
        ? {
            id: scheduledPolicy.id,
            name: scheduledPolicy.name,
            ratePercent: Number(scheduledPolicy.ratePercent),
            minCommissionUsd: Number(scheduledPolicy.minCommissionUsd),
            maxCommissionUsd:
              scheduledPolicy.maxCommissionUsd !== null
                ? Number(scheduledPolicy.maxCommissionUsd)
                : null,
            applicableTransactionTypes: scheduledPolicy.applicableTransactionTypes,
            appliesToNewOnly: scheduledPolicy.appliesToNewOnly,
            effectiveFrom: scheduledPolicy.effectiveFrom,
            notes: scheduledPolicy.notes,
          }
        : null,
      quotations: scoped.map((q) => {
        const listing = listingMap.get(q.listingId);
        const buyer = profileMap.get(q.buyerId);
        const seller = profileMap.get(q.sellerId);
        const effectiveQty = Number(q.counterQuantity ?? q.offeredQuantity) || 0;
        const effectivePrice = Number(q.counterPricePerUnit ?? q.offeredPricePerUnit) || 0;
        const grossTotal = Number((effectiveQty * effectivePrice).toFixed(2));
        const commPreview = computeCommissionFromPolicy(
          grossTotal,
          activePolicy,
          'produce_sale',
          new Date()
        );

        const deliveryCountyName = q.deliveryCountyId
          ? countyMap.get(q.deliveryCountyId) ?? ''
          : '';
        const deliveryDistrictName = q.deliveryDistrictId
          ? districtMap.get(q.deliveryDistrictId) ?? ''
          : '';
        const deliveryLocalityName = q.deliveryLocalityId
          ? localityMap.get(q.deliveryLocalityId) ?? ''
          : '';

        const computedExpired =
          !['accepted', 'rejected', 'withdrawn', 'cancelled', 'converted_to_order', 'expired'].includes(
            q.status
          ) && isExpiredYmd(q.expiresAt);

        return {
          ...q,
          status: computedExpired ? 'expired' : q.status,
          referenceCode: q.referenceCode || `QT-${q.id.slice(0, 6).toUpperCase()}`,
          cropName: listing?.cropName ?? 'Produce Lot',
          unit: q.unit || listing?.unit || 'kg',
          askingPricePerUnit: listing?.pricePerUnit ?? '0',
          listingAvailableQuantity: listing?.quantity ?? '0',
          listingStatus: listing?.status ?? 'inactive',
          listingCountyName: listing ? countyMap.get(listing.countyId) ?? 'Liberia' : 'Liberia',
          deliveryCountyName,
          deliveryDistrictName,
          deliveryLocalityName,
          grossTotalUsd: grossTotal,
          estimatedCommissionUsd: commPreview.commissionAmount,
          estimatedCommissionRate: commPreview.ratePercent,
          estimatedNetAfterCommissionUsd: Number(
            Math.max(0, grossTotal - commPreview.commissionAmount).toFixed(2)
          ),
          commissionBasisPreview: commPreview.calculationBasis,
          negotiationHistory: Array.isArray(q.negotiationHistory) ? q.negotiationHistory : [],
          buyerName: buyer?.fullName ?? 'Buyer',
          buyerOrganization: buyer?.organizationName ?? '',
          buyerAvatarUrl: buyer
            ? buildAvatarUrl(buyer.id, buyer.avatarUpdatedAt, Boolean(buyer.avatarData))
            : null,
          sellerName: seller?.fullName ?? 'Farmer',
          sellerOrganization: seller?.organizationName ?? '',
          sellerAvatarUrl: seller
            ? buildAvatarUrl(seller.id, seller.avatarUpdatedAt, Boolean(seller.avatarData))
            : null,
        };
      }),
    });
  });

  router.post('/quotations', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const {
      listingId,
      quantity,
      unit,
      proposedUnitPrice,
      deliveryCountyId,
      deliveryDistrictId,
      deliveryLocalityId,
      deliveryAddress,
      preferredDeliveryDate,
      expiresAt,
      message,
      mode,
      isTest,
    } = req.body ?? {};

    const qty = Number(quantity);
    const price = Number(proposedUnitPrice);
    const targetMode = mode === 'draft' ? 'draft' : 'submitted';

    if (!isValidUuid(listingId) || !(qty > 0) || !(price > 0)) {
      res.status(400).json({
        error: 'Valid produce listing, positive quantity, and positive proposed unit price are required.',
      });
      return;
    }

    const [listing] = await db
      .select()
      .from(listings)
      .where(eq(listings.id, listingId))
      .limit(1);

    if (!listing || listing.status !== 'active') {
      res.status(404).json({ error: 'Produce listing is unavailable for quotations.' });
      return;
    }
    if (listing.sellerId === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot request a quotation on your own produce listing.' });
      return;
    }
    if (qty > Number(listing.quantity)) {
      res.status(400).json({
        error: `Requested quantity (${qty}) exceeds available listing stock (${listing.quantity} ${listing.unit}).`,
      });
      return;
    }

    const geo = await validateGeographicHierarchy(db, {
      countyId: deliveryCountyId || null,
      districtId: deliveryDistrictId || null,
      localityId: deliveryLocalityId || null,
    });
    if (!geo.valid) {
      res.status(400).json({ error: geo.error || 'Invalid delivery location selection.' });
      return;
    }

    if (
      targetMode === 'submitted' &&
      !geo.countyId &&
      (!deliveryAddress || typeof deliveryAddress !== 'string' || !deliveryAddress.trim())
    ) {
      res.status(400).json({
        error: 'Specify at least a delivery county or delivery address before submitting a quotation.',
      });
      return;
    }

    const cleanUnit =
      typeof unit === 'string' && unit.trim() ? unit.trim().slice(0, 32) : listing.unit;
    const cleanAddress = typeof deliveryAddress === 'string' ? deliveryAddress.trim() : '';
    const cleanDeliveryDate = isDateString(preferredDeliveryDate)
      ? preferredDeliveryDate.trim()
      : '';
    const cleanExpiresAt = isDateString(expiresAt) ? expiresAt.trim() : '';
    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    const nextStatus = targetMode === 'draft' ? 'draft' : 'awaiting_farmer_response';
    const refCode = generateCode('QT');

    const initialHistory = [
      {
        id: crypto.randomUUID(),
        action: targetMode === 'draft' ? 'draft_saved' : 'submitted',
        actorId: req.authUser!.id,
        actorName: req.authUser!.fullName,
        actorRole: 'buyer',
        quantity: qty,
        pricePerUnit: Number(price.toFixed(2)),
        note: cleanMessage,
        at: new Date().toISOString(),
      },
    ];

    const [created] = await db
      .insert(offers)
      .values({
        referenceCode: refCode,
        listingId: listing.id,
        buyerId: req.authUser!.id,
        sellerId: listing.sellerId,
        offeredQuantity: String(qty),
        unit: cleanUnit,
        offeredPricePerUnit: String(price.toFixed(2)),
        currency: 'USD',
        deliveryCountyId: geo.countyId,
        deliveryDistrictId: geo.districtId,
        deliveryLocalityId: geo.localityId,
        deliveryAddress: cleanAddress,
        preferredDeliveryDate: cleanDeliveryDate,
        message: cleanMessage,
        expiresAt: cleanExpiresAt,
        status: nextStatus,
        isTest: Boolean(isTest),
        negotiationHistory: initialHistory,
      })
      .returning();

    if (targetMode === 'submitted') {
      await createLinkedNotification(
        {
          userId: listing.sellerId,
          title: `New Quotation Request ${refCode}`,
          body: `${req.authUser!.fullName} requested ${qty} ${cleanUnit} of ${listing.cropName} at $${price.toFixed(2)}/${cleanUnit}.`,
          category: 'offer',
          linkType: 'quotation',
          linkId: created.id,
          linkSection: 'offers',
          dedupeKey: `quote_submitted:${created.id}`,
        },
        db
      );
    }

    await logTxAudit(
      req.authUser!.id,
      targetMode === 'draft' ? 'QUOTATION_DRAFT_CREATED' : 'QUOTATION_SUBMITTED',
      'quotation',
      created.id,
      {
        referenceCode: refCode,
        listingId: listing.id,
        quantity: qty,
        proposedUnitPrice: price,
      }
    );

    res.status(201).json({ quotation: created });
  });

  router.patch('/quotations/:id', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid quotation ID.' });
      return;
    }

    const [existing] = await db.select().from(offers).where(eq(offers.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Quotation not found.' });
      return;
    }

    const userId = req.authUser!.id;
    const isBuyer = existing.buyerId === userId;
    const isSeller = existing.sellerId === userId;
    const isSuperAdmin = req.authUser!.roleCode === 'super_admin';

    if (!isBuyer && !isSeller && !isSuperAdmin) {
      res.status(403).json({ error: 'Not authorized to access or update this quotation.' });
      return;
    }

    const terminalStates = new Set([
      'accepted',
      'rejected',
      'withdrawn',
      'cancelled',
      'expired',
      'converted_to_order',
    ]);
    if (terminalStates.has(existing.status) || existing.convertedOrderId) {
      res.status(409).json({
        error: `This quotation is finalized (${existing.status}) and can no longer be modified.`,
      });
      return;
    }

    if (isExpiredYmd(existing.expiresAt)) {
      await db
        .update(offers)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(eq(offers.id, id));
      res.status(409).json({ error: 'This quotation has expired based on its validity date.' });
      return;
    }

    const {
      action,
      quantity,
      proposedUnitPrice,
      deliveryCountyId,
      deliveryDistrictId,
      deliveryLocalityId,
      deliveryAddress,
      preferredDeliveryDate,
      expiresAt,
      message,
      submitNow,
      counterQuantity,
      counterPricePerUnit,
      sellerResponse,
    } = req.body ?? {};

    const history = Array.isArray(existing.negotiationHistory) ? existing.negotiationHistory : [];
    const refCode = existing.referenceCode || `QT-${existing.id.slice(0, 6).toUpperCase()}`;

    if (action === 'update_draft' || action === 'submit') {
      if (!isBuyer) {
        res.status(403).json({ error: 'Only the buyer can edit or submit a draft quotation.' });
        return;
      }
      if (existing.status !== 'draft') {
        res.status(409).json({ error: 'Only draft quotations can be edited before farmer review.' });
        return;
      }
      const nextQty = quantity !== undefined ? Number(quantity) : Number(existing.offeredQuantity);
      const nextPrice =
        proposedUnitPrice !== undefined
          ? Number(proposedUnitPrice)
          : Number(existing.offeredPricePerUnit);
      if (!(nextQty > 0) || !(nextPrice > 0)) {
        res.status(400).json({ error: 'Quantity and proposed price must be positive.' });
        return;
      }

      const geo = await validateGeographicHierarchy(db, {
        countyId:
          deliveryCountyId !== undefined ? deliveryCountyId : existing.deliveryCountyId,
        districtId:
          deliveryDistrictId !== undefined ? deliveryDistrictId : existing.deliveryDistrictId,
        localityId:
          deliveryLocalityId !== undefined ? deliveryLocalityId : existing.deliveryLocalityId,
      });
      if (!geo.valid) {
        res.status(400).json({ error: geo.error || 'Invalid delivery location.' });
        return;
      }

      const shouldSubmit = action === 'submit' || Boolean(submitNow);
      const nextStatus = shouldSubmit ? 'awaiting_farmer_response' : 'draft';
      const nextHistory = [
        ...history,
        {
          id: crypto.randomUUID(),
          action: shouldSubmit ? 'submitted' : 'draft_updated',
          actorId: userId,
          actorName: req.authUser!.fullName,
          actorRole: 'buyer',
          quantity: nextQty,
          pricePerUnit: Number(nextPrice.toFixed(2)),
          note: typeof message === 'string' ? message.trim() : existing.message,
          at: new Date().toISOString(),
        },
      ];

      const [updated] = await db
        .update(offers)
        .set({
          offeredQuantity: String(nextQty),
          offeredPricePerUnit: String(nextPrice.toFixed(2)),
          deliveryCountyId: geo.countyId,
          deliveryDistrictId: geo.districtId,
          deliveryLocalityId: geo.localityId,
          deliveryAddress:
            typeof deliveryAddress === 'string'
              ? deliveryAddress.trim()
              : existing.deliveryAddress,
          preferredDeliveryDate: isDateString(preferredDeliveryDate)
            ? preferredDeliveryDate.trim()
            : existing.preferredDeliveryDate,
          expiresAt: isDateString(expiresAt) ? expiresAt.trim() : existing.expiresAt,
          message: typeof message === 'string' ? message.trim() : existing.message,
          status: nextStatus,
          negotiationHistory: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, id))
        .returning();

      if (shouldSubmit) {
        await createLinkedNotification(
          {
            userId: existing.sellerId,
            title: `Quotation Submitted ${refCode}`,
            body: `${req.authUser!.fullName} submitted quotation ${refCode} (${nextQty} ${existing.unit} @ $${nextPrice.toFixed(2)}).`,
            category: 'offer',
            linkType: 'quotation',
            linkId: id,
            linkSection: 'offers',
            dedupeKey: `quote_submitted:${id}`,
          },
          db
        );
      }

      res.json({ quotation: updated });
      return;
    }

    if (action === 'withdraw') {
      if (!isBuyer) {
        res.status(403).json({ error: 'Only the buyer can withdraw this quotation.' });
        return;
      }
      const nextHistory = [
        ...history,
        {
          id: crypto.randomUUID(),
          action: 'withdrawn',
          actorId: userId,
          actorName: req.authUser!.fullName,
          actorRole: 'buyer',
          quantity: Number(existing.offeredQuantity),
          pricePerUnit: Number(existing.offeredPricePerUnit),
          note: typeof message === 'string' ? message.trim() : 'Withdrawn by buyer',
          at: new Date().toISOString(),
        },
      ];
      const [updated] = await db
        .update(offers)
        .set({ status: 'withdrawn', negotiationHistory: nextHistory, updatedAt: new Date() })
        .where(eq(offers.id, id))
        .returning();

      if (existing.status !== 'draft') {
        await createLinkedNotification(
          {
            userId: existing.sellerId,
            title: `Quotation Withdrawn ${refCode}`,
            body: `${req.authUser!.fullName} withdrew quotation ${refCode}.`,
            category: 'offer',
            linkType: 'quotation',
            linkId: id,
            linkSection: 'offers',
            dedupeKey: `quote_withdrawn:${id}`,
          },
          db
        );
      }

      await logTxAudit(userId, 'QUOTATION_WITHDRAWN', 'quotation', id, { referenceCode: refCode });
      res.json({ quotation: updated });
      return;
    }

    if (action === 'reject') {
      if (!isSeller && !isSuperAdmin) {
        res.status(403).json({ error: 'Only the listing farmer can decline this quotation.' });
        return;
      }
      const nextHistory = [
        ...history,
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

      await createLinkedNotification(
        {
          userId: existing.buyerId,
          title: `Quotation Declined ${refCode}`,
          body: `Farmer declined quotation ${refCode}.${sellerResponse ? ` Note: ${String(sellerResponse).trim()}` : ''}`,
          category: 'offer',
          linkType: 'quotation',
          linkId: id,
          linkSection: 'offers',
          dedupeKey: `quote_rejected:${id}`,
        },
        db
      );

      await logTxAudit(userId, 'QUOTATION_REJECTED', 'quotation', id, {
        referenceCode: refCode,
        sellerResponse: updated.sellerResponse,
      });
      res.json({ quotation: updated });
      return;
    }

    if (action === 'counter') {
      if (!isSeller && !isSuperAdmin) {
        res.status(403).json({ error: 'Only the listing farmer can submit a counter-offer.' });
        return;
      }
      const cPrice = Number(counterPricePerUnit);
      const cQty =
        counterQuantity !== undefined && Number(counterQuantity) > 0
          ? Number(counterQuantity)
          : Number(existing.offeredQuantity);
      if (!(cPrice > 0) || !(cQty > 0)) {
        res.status(400).json({ error: 'Counter unit price and quantity must be positive.' });
        return;
      }

      const [listing] = await db
        .select()
        .from(listings)
        .where(eq(listings.id, existing.listingId))
        .limit(1);
      if (listing && cQty > Number(listing.quantity)) {
        res.status(400).json({
          error: `Counter quantity (${cQty}) exceeds available listing stock (${listing.quantity}).`,
        });
        return;
      }

      const nextHistory = [
        ...history,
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
          status: 'counteroffer_received',
          counterQuantity: String(cQty),
          counterPricePerUnit: String(cPrice.toFixed(2)),
          sellerResponse: typeof sellerResponse === 'string' ? sellerResponse.trim() : '',
          negotiationHistory: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, id))
        .returning();

      await createLinkedNotification(
        {
          userId: existing.buyerId,
          title: `Counter-Offer Received (${refCode})`,
          body: `${req.authUser!.fullName} proposed ${cQty} ${existing.unit} at $${cPrice.toFixed(2)}/${existing.unit}.`,
          category: 'offer',
          linkType: 'quotation',
          linkId: id,
          linkSection: 'offers',
          dedupeKey: `quote_countered:${id}:${nextHistory.length}`,
        },
        db
      );

      await logTxAudit(userId, 'QUOTATION_COUNTERED', 'quotation', id, {
        referenceCode: refCode,
        counterQuantity: cQty,
        counterPricePerUnit: cPrice,
      });

      res.json({ quotation: updated });
      return;
    }

    if (action === 'accept' || action === 'accept_counter' || action === 'reject_counter') {
      if (action === 'accept' && !isSeller && !isSuperAdmin) {
        res.status(403).json({ error: 'Only the listing farmer can accept an incoming quotation.' });
        return;
      }
      if ((action === 'accept_counter' || action === 'reject_counter') && !isBuyer) {
        res.status(403).json({ error: 'Only the buyer can accept or decline a farmer counter-offer.' });
        return;
      }
      if (
        (action === 'accept_counter' || action === 'reject_counter') &&
        !['counteroffer_received', 'countered'].includes(existing.status)
      ) {
        res.status(400).json({ error: 'No counter-offer is currently awaiting buyer response.' });
        return;
      }

      if (action === 'reject_counter') {
        const nextHistory = [
          ...history,
          {
            id: crypto.randomUUID(),
            action: 'counter_rejected',
            actorId: userId,
            actorName: req.authUser!.fullName,
            actorRole: 'buyer',
            quantity: Number(existing.counterQuantity ?? existing.offeredQuantity),
            pricePerUnit: Number(existing.counterPricePerUnit ?? existing.offeredPricePerUnit),
            note: typeof message === 'string' ? message.trim() : 'Counter-offer declined by buyer',
            at: new Date().toISOString(),
          },
        ];
        const [updated] = await db
          .update(offers)
          .set({ status: 'rejected', negotiationHistory: nextHistory, updatedAt: new Date() })
          .where(eq(offers.id, id))
          .returning();

        await createLinkedNotification(
          {
            userId: existing.sellerId,
            title: `Counter-Offer Declined (${refCode})`,
            body: `${req.authUser!.fullName} declined the counter-offer for ${refCode}.`,
            category: 'offer',
            linkType: 'quotation',
            linkId: id,
            linkSection: 'offers',
            dedupeKey: `quote_counter_rejected:${id}`,
          },
          db
        );

        await logTxAudit(userId, 'QUOTATION_COUNTER_REJECTED', 'quotation', id, {
          referenceCode: refCode,
        });
        res.json({ quotation: updated });
        return;
      }

      // Accept or accept_counter marks quotation accepted; buyer/farmer can now convert it cleanly to an order (prevents accidental double order creation!)
      const activePolicy = await getActiveCommissionPolicy(db);
      const agreedQty =
        action === 'accept_counter' && existing.counterQuantity
          ? Number(existing.counterQuantity)
          : Number(existing.offeredQuantity);
      const agreedPrice =
        action === 'accept_counter' && existing.counterPricePerUnit
          ? Number(existing.counterPricePerUnit)
          : Number(existing.offeredPricePerUnit);
      const grossTotal = Number((agreedQty * agreedPrice).toFixed(2));
      const commEstimate = computeCommissionFromPolicy(grossTotal, activePolicy, 'produce_sale');

      const nextHistory = [
        ...history,
        {
          id: crypto.randomUUID(),
          action: action === 'accept_counter' ? 'counter_accepted' : 'accepted',
          actorId: userId,
          actorName: req.authUser!.fullName,
          actorRole: isBuyer ? 'buyer' : 'seller',
          quantity: agreedQty,
          pricePerUnit: Number(agreedPrice.toFixed(2)),
          note:
            typeof sellerResponse === 'string' && sellerResponse.trim()
              ? sellerResponse.trim()
              : 'Terms agreed — ready for order conversion',
          at: new Date().toISOString(),
        },
      ];

      const [updated] = await db
        .update(offers)
        .set({
          status: 'accepted',
          sellerResponse:
            typeof sellerResponse === 'string' && sellerResponse.trim()
              ? sellerResponse.trim()
              : existing.sellerResponse,
          negotiationHistory: nextHistory,
          updatedAt: new Date(),
        })
        .where(eq(offers.id, id))
        .returning();

      const counterpartyId = isBuyer ? existing.sellerId : existing.buyerId;
      await createLinkedNotification(
        {
          userId: counterpartyId,
          title: `Quotation Accepted (${refCode})`,
          body: `Terms agreed (${agreedQty} ${existing.unit} @ $${agreedPrice.toFixed(2)} = $${grossTotal.toFixed(2)}). Convert to order to begin direct payment.`,
          category: 'offer',
          linkType: 'quotation',
          linkId: id,
          linkSection: 'offers',
          dedupeKey: `quote_accepted:${id}`,
        },
        db
      );

      await logTxAudit(userId, 'QUOTATION_ACCEPTED', 'quotation', id, {
        referenceCode: refCode,
        agreedQty,
        agreedPrice,
        grossTotal,
        estimatedCommissionUsd: commEstimate.commissionAmount,
      });

      res.json({ quotation: updated, commissionEstimate: commEstimate });
      return;
    }

    res.status(400).json({ error: 'Unsupported quotation action.' });
  });

  router.post(
    '/quotations/:id/convert-to-order',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid quotation ID.' });
        return;
      }

      const [existingCheck] = await db.select().from(offers).where(eq(offers.id, id)).limit(1);
      if (!existingCheck) {
        res.status(404).json({ error: 'Quotation not found.' });
        return;
      }

      const userId = req.authUser!.id;
      if (
        existingCheck.buyerId !== userId &&
        existingCheck.sellerId !== userId &&
        req.authUser!.roleCode !== 'super_admin'
      ) {
        res.status(403).json({ error: 'Only quotation participants can convert to an order.' });
        return;
      }

      if (existingCheck.convertedOrderId || existingCheck.status === 'converted_to_order') {
        res.status(409).json({
          error: 'An order has already been created from this quotation. Duplicate order creation is blocked.',
          existingOrderId: existingCheck.convertedOrderId,
        });
        return;
      }

      if (existingCheck.status !== 'accepted') {
        res.status(409).json({
          error: `Only accepted quotations can be converted into orders (current status: '${existingCheck.status}').`,
        });
        return;
      }

      const deliveryOverride =
        typeof req.body?.deliveryLocation === 'string' && req.body.deliveryLocation.trim()
          ? req.body.deliveryLocation.trim()
          : '';

      const outcome = await db.transaction(async (tx) => {
        // Lock & claim conversion atomically so parallel requests cannot create duplicate orders
        const [lockedQuote] = await tx
          .select()
          .from(offers)
          .where(and(eq(offers.id, id), eq(offers.status, 'accepted'), isNull(offers.convertedOrderId)))
          .limit(1);

        if (!lockedQuote) {
          return {
            status: 409 as const,
            error: 'Quotation was already converted or is no longer in accepted state.',
          };
        }

        const [listing] = await tx
          .select()
          .from(listings)
          .where(eq(listings.id, lockedQuote.listingId))
          .limit(1);

        if (!listing || listing.status !== 'active') {
          return { status: 404 as const, error: 'Source produce listing is no longer active.' };
        }

        const agreedQty = Number(lockedQuote.counterQuantity ?? lockedQuote.offeredQuantity);
        const agreedPrice = Number(
          lockedQuote.counterPricePerUnit ?? lockedQuote.offeredPricePerUnit
        );
        const available = Number(listing.quantity);

        if (!(agreedQty > 0) || !(agreedPrice > 0)) {
          return { status: 400 as const, error: 'Invalid agreed quantity or unit price.' };
        }
        if (agreedQty > available) {
          return {
            status: 400 as const,
            error: `Only ${available} ${listing.unit} remaining on listing; cannot convert ${agreedQty}.`,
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
          return { status: 409 as const, error: 'Listing stock changed concurrently. Please retry.' };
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

        const totalValue = Number((agreedQty * agreedPrice).toFixed(2));
        const orderCode = generateCode('AB');
        const resolvedLocation =
          deliveryOverride ||
          lockedQuote.deliveryAddress ||
          [listing.communityName, listing.districtName].filter(Boolean).join(', ') ||
          'Agreed Farm-Gate / County Delivery';

        const initialHistory = appendOrderHistory([], {
          status: 'awaiting_payment',
          actorId: userId,
          actorName: req.authUser!.fullName,
          note: `Order created from accepted quotation ${lockedQuote.referenceCode || lockedQuote.id.slice(0, 8)}`,
        });

        const [createdOrder] = await tx
          .insert(orders)
          .values({
            orderCode,
            buyerId: lockedQuote.buyerId,
            sellerId: lockedQuote.sellerId,
            listingId: listing.id,
            offerId: lockedQuote.id,
            quotationId: lockedQuote.id,
            productName: listing.cropName,
            quantity: String(agreedQty),
            unit: lockedQuote.unit || listing.unit,
            agreedPricePerUnit: String(agreedPrice.toFixed(2)),
            totalValue: String(totalValue.toFixed(2)),
            currency: 'USD',
            deliveryLocation: resolvedLocation,
            agreedDeliveryDate: lockedQuote.preferredDeliveryDate || '',
            paymentStatus: 'not_reported',
            orderStatus: 'awaiting_payment',
            commissionStatus: 'not_yet_due',
            statusHistory: initialHistory,
            isTest: Boolean(lockedQuote.isTest || req.body?.isTest),
            notes: `Converted from quotation ${lockedQuote.referenceCode || lockedQuote.id.slice(0, 8)}`,
          })
          .returning();

        const [sellerProfile] = await tx
          .select()
          .from(profiles)
          .where(eq(profiles.id, lockedQuote.sellerId))
          .limit(1);

        await tx.insert(payments).values({
          reference: `PAY-${orderCode}`,
          orderId: createdOrder.id,
          payerId: lockedQuote.buyerId,
          payeeId: lockedQuote.sellerId,
          paymentType: 'direct_produce_payment',
          amount: String(totalValue.toFixed(2)),
          currency: 'USD',
          method: sellerProfile?.momoProvider || 'Direct Farmer Payment (Pending)',
          recipientName: sellerProfile?.momoAccountName || sellerProfile?.fullName || '',
          recipientNumber: sellerProfile?.momoNumber || '',
          status: 'not_reported',
          isTest: Boolean(createdOrder.isTest),
          notes: 'Buyer pays farmer directly via Mobile Money or approved direct channel',
        });

        const nextQuoteHistory = [
          ...(Array.isArray(lockedQuote.negotiationHistory) ? lockedQuote.negotiationHistory : []),
          {
            id: crypto.randomUUID(),
            action: 'converted_to_order',
            actorId: userId,
            actorName: req.authUser!.fullName,
            actorRole: lockedQuote.buyerId === userId ? 'buyer' : 'seller',
            quantity: agreedQty,
            pricePerUnit: Number(agreedPrice.toFixed(2)),
            note: `Order ${orderCode} created`,
            at: new Date().toISOString(),
          },
        ];

        const [convertedQuote] = await tx
          .update(offers)
          .set({
            status: 'converted_to_order',
            convertedOrderId: createdOrder.id,
            negotiationHistory: nextQuoteHistory,
            updatedAt: new Date(),
          })
          .where(and(eq(offers.id, id), isNull(offers.convertedOrderId)))
          .returning();

        if (!convertedQuote) {
          throw new Error('CONCURRENT_CONVERSION');
        }

        return { status: 201 as const, createdOrder, convertedQuote, listing, totalValue };
      });

      if (outcome.status !== 201) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }

      const counterpartyId =
        existingCheck.buyerId === userId ? existingCheck.sellerId : existingCheck.buyerId;
      await createLinkedNotification(
        {
          userId: counterpartyId,
          title: `Order Created: ${outcome.createdOrder.orderCode}`,
          body: `Accepted quotation converted to order ${outcome.createdOrder.orderCode} ($${outcome.totalValue.toFixed(2)}). Awaiting direct payment.`,
          category: 'order',
          linkType: 'order',
          linkId: outcome.createdOrder.id,
          linkSection: 'orders',
          dedupeKey: `order_created:${outcome.createdOrder.id}`,
        },
        db
      );

      await logTxAudit(userId, 'QUOTATION_CONVERTED_TO_ORDER', 'order', outcome.createdOrder.id, {
        quotationId: id,
        orderCode: outcome.createdOrder.orderCode,
        totalValue: outcome.totalValue,
      });

      res.status(201).json({ order: outcome.createdOrder, quotation: outcome.convertedQuote });
    }
  );

  // ============================================================================
  // 4. DIRECT BUYER-TO-FARMER PAYMENT REPORTING & EXPLICIT FARMER CONFIRMATION
  // ============================================================================
  router.post(
    '/orders/:id/report-payment',
    requireApprovedUser,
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
      if (order.buyerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({
          error: 'Only the buyer on this order can report direct payment transfer details.',
        });
        return;
      }
      if (order.orderStatus === 'cancelled') {
        res.status(400).json({ error: 'Cannot report payment on a cancelled order.' });
        return;
      }
      if (order.paymentStatus === 'confirmed' || order.paymentStatus === 'settled') {
        res.status(409).json({ error: 'Direct payment on this order is already confirmed.' });
        return;
      }

      const { amount, method, transactionReference, paymentDate, notes, evidenceDataUrl } =
        req.body ?? {};
      const reportedAmount =
        amount !== undefined && amount !== '' ? Number(amount) : Number(order.totalValue);
      if (!(reportedAmount > 0)) {
        res.status(400).json({ error: 'Reported payment amount must be greater than zero.' });
        return;
      }
      if (typeof method !== 'string' || method.trim().length < 2) {
        res.status(400).json({
          error: 'Select payment method (e.g., Orange Money Liberia or MTN Mobile Money Liberia).',
        });
        return;
      }
      if (typeof transactionReference !== 'string' || transactionReference.trim().length < 3) {
        res.status(400).json({
          error: 'Enter the Mobile Money or bank transaction reference (at least 3 characters).',
        });
        return;
      }
      const resolvedDate = isDateString(paymentDate)
        ? paymentDate.trim()
        : new Date().toISOString().slice(0, 10);

      let validatedEvidence: { base64Data: string; mimeType: string } | null = null;
      if (evidenceDataUrl) {
        validatedEvidence = validateAndExtractAvatar(evidenceDataUrl);
        if (!validatedEvidence) {
          res.status(400).json({
            error: 'Payment proof image must be a valid JPG, PNG, or WebP file under 1.5 MB.',
          });
          return;
        }
      }

      const [seller] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, order.sellerId))
        .limit(1);

      const result = await db.transaction(async (tx) => {
        const [existingPayment] = await tx
          .select()
          .from(payments)
          .where(eq(payments.orderId, order.id))
          .limit(1);

        let paymentRow;
        if (existingPayment) {
          const [updPay] = await tx
            .update(payments)
            .set({
              paymentType: 'direct_produce_payment',
              amount: reportedAmount.toFixed(2),
              method: method.trim(),
              transactionReference: transactionReference.trim(),
              paymentDate: resolvedDate,
              recipientName: seller?.momoAccountName || seller?.fullName || '',
              recipientNumber: seller?.momoNumber || '',
              evidenceData: validatedEvidence?.base64Data ?? existingPayment.evidenceData,
              evidenceMime: validatedEvidence?.mimeType ?? existingPayment.evidenceMime,
              reportedById: req.authUser!.id,
              reportedAt: new Date(),
              disputedReason: '',
              status: 'reported',
              notes: typeof notes === 'string' ? notes.trim() : '',
              updatedAt: new Date(),
            })
            .where(eq(payments.id, existingPayment.id))
            .returning();
          paymentRow = updPay;
        } else {
          const [insPay] = await tx
            .insert(payments)
            .values({
              reference: `PAY-${order.orderCode}`,
              orderId: order.id,
              payerId: order.buyerId,
              payeeId: order.sellerId,
              paymentType: 'direct_produce_payment',
              amount: reportedAmount.toFixed(2),
              currency: order.currency,
              method: method.trim(),
              transactionReference: transactionReference.trim(),
              paymentDate: resolvedDate,
              recipientName: seller?.momoAccountName || seller?.fullName || '',
              recipientNumber: seller?.momoNumber || '',
              evidenceData: validatedEvidence?.base64Data ?? null,
              evidenceMime: validatedEvidence?.mimeType ?? null,
              reportedById: req.authUser!.id,
              reportedAt: new Date(),
              status: 'reported',
              isTest: order.isTest,
              notes: typeof notes === 'string' ? notes.trim() : '',
            })
            .returning();
          paymentRow = insPay;
        }

        const nextOrderStatus = ['awaiting_payment', 'confirmed', 'disputed'].includes(
          order.orderStatus
        )
          ? 'payment_reported'
          : order.orderStatus;

        const nextHistory = appendOrderHistory(order.statusHistory, {
          status: nextOrderStatus,
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          note: `Buyer reported direct payment $${reportedAmount.toFixed(2)} via ${method.trim()} (Ref: ${transactionReference.trim()}). Awaiting farmer confirmation.`,
        });

        const [nextOrder] = await tx
          .update(orders)
          .set({
            paymentStatus: 'reported',
            orderStatus: nextOrderStatus,
            disputeReason: '',
            statusHistory: nextHistory,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, order.id))
          .returning();

        return { paymentRow, nextOrder };
      });

      await createLinkedNotification(
        {
          userId: order.sellerId,
          title: `Direct Payment Reported: ${order.orderCode}`,
          body: `${req.authUser!.fullName} reported $${reportedAmount.toFixed(2)} via ${method.trim()} (Ref: ${transactionReference.trim()}). Please verify receipt before fulfilling.`,
          category: 'payment',
          linkType: 'order',
          linkId: order.id,
          linkSection: 'orders',
          dedupeKey: `payment_reported:${order.id}:${transactionReference.trim()}`,
        },
        db
      );

      await logTxAudit(req.authUser!.id, 'DIRECT_PAYMENT_REPORTED', 'payment', result.paymentRow.id, {
        orderId: order.id,
        orderCode: order.orderCode,
        amount: reportedAmount,
        method: method.trim(),
        transactionReference: transactionReference.trim(),
        hasEvidence: Boolean(validatedEvidence),
      });

      const { evidenceData: _ed, ...safePayment } = result.paymentRow;
      res.json({
        payment: { ...safePayment, hasEvidence: Boolean(result.paymentRow.evidenceData) },
        order: result.nextOrder,
      });
    }
  );

  router.post(
    '/orders/:id/confirm-payment',
    requireApprovedUser,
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

      const isSeller = order.sellerId === req.authUser!.id;
      const isSuperAdmin = req.authUser!.roleCode === 'super_admin';
      if (!isSeller && !isSuperAdmin) {
        res.status(403).json({
          error:
            'Only the receiving farmer/seller (or Super Admin resolving a dispute) may confirm or dispute direct payment.',
        });
        return;
      }

      const { decision, reason } = req.body ?? {};
      if (decision !== 'confirm' && decision !== 'dispute') {
        res.status(400).json({ error: "Decision must be 'confirm' or 'dispute'." });
        return;
      }

      const [paymentRow] = await db
        .select()
        .from(payments)
        .where(eq(payments.orderId, order.id))
        .limit(1);

      if (!paymentRow || paymentRow.status === 'not_reported' || paymentRow.status === 'pending') {
        res.status(400).json({
          error:
            'Buyer has not reported a direct payment yet. Payment cannot be confirmed without a reported transaction.',
        });
        return;
      }

      if (decision === 'dispute') {
        if (typeof reason !== 'string' || reason.trim().length < 5) {
          res.status(400).json({
            error: 'Provide a clear reason (at least 5 characters) when disputing a reported payment.',
          });
          return;
        }
        const cleanReason = reason.trim();
        const disputed = await db.transaction(async (tx) => {
          const [updPay] = await tx
            .update(payments)
            .set({
              status: 'disputed',
              disputedReason: cleanReason,
              updatedAt: new Date(),
            })
            .where(eq(payments.id, paymentRow.id))
            .returning();

          const nextHistory = appendOrderHistory(order.statusHistory, {
            status: 'disputed',
            actorId: req.authUser!.id,
            actorName: req.authUser!.fullName,
            note: `Farmer disputed payment receipt: ${cleanReason}`,
          });

          const [updOrder] = await tx
            .update(orders)
            .set({
              paymentStatus: 'disputed',
              orderStatus: 'disputed',
              disputeReason: cleanReason,
              statusHistory: nextHistory,
              updatedAt: new Date(),
            })
            .where(eq(orders.id, order.id))
            .returning();

          return { updPay, updOrder };
        });

        await createLinkedNotification(
          {
            userId: order.buyerId,
            title: `Payment Disputed: ${order.orderCode}`,
            body: `Farmer reported payment issue on ${order.orderCode}: ${cleanReason}`,
            category: 'payment',
            linkType: 'order',
            linkId: order.id,
            linkSection: 'orders',
            dedupeKey: `payment_disputed:${order.id}:${Date.now()}`,
          },
          db
        );

        await notifySuperAdmins(
          {
            title: `Payment Dispute Raised (${order.orderCode})`,
            body: `Farmer disputed buyer payment on order ${order.orderCode}: ${cleanReason}`,
            category: 'moderation',
            linkType: 'admin',
            linkId: order.id,
            linkSection: 'financials',
          },
          db
        );

        await logTxAudit(req.authUser!.id, 'DIRECT_PAYMENT_DISPUTED', 'payment', paymentRow.id, {
          orderId: order.id,
          orderCode: order.orderCode,
          reason: cleanReason,
        });

        const { evidenceData: _ed, ...safePay } = disputed.updPay;
        res.json({
          payment: { ...safePay, hasEvidence: Boolean(disputed.updPay.evidenceData) },
          order: disputed.updOrder,
        });
        return;
      }

      // Explicit confirmation: confirm payment + issue direct_payment receipt + create commission ledger entry
      if (paymentRow.status === 'confirmed' || paymentRow.status === 'settled') {
        res.status(409).json({ error: 'Direct payment is already confirmed.' });
        return;
      }

      const confirmedOutcome = await db.transaction(async (tx) => {
        const now = new Date();
        const [updPay] = await tx
          .update(payments)
          .set({
            status: 'confirmed',
            confirmedById: req.authUser!.id,
            confirmedAt: now,
            disputedReason: '',
            updatedAt: now,
          })
          .where(eq(payments.id, paymentRow.id))
          .returning();

        const nextOrderStatus = ['awaiting_payment', 'payment_reported', 'confirmed', 'disputed'].includes(
          order.orderStatus
        )
          ? 'payment_confirmed'
          : order.orderStatus;

        const nextHistory = appendOrderHistory(order.statusHistory, {
          status: nextOrderStatus,
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          note: `Farmer explicitly confirmed receipt of $${Number(updPay.amount).toFixed(2)} via ${updPay.method} (Ref: ${updPay.transactionReference})`,
        });

        // Evaluate commission policy as of order creation timestamp (strictly non-retroactive)
        const orderRefDate = order.createdAt ? new Date(order.createdAt) : now;
        const activePolicy = await getEffectiveCommissionPolicyForDate(
          tx,
          orderRefDate,
          order.isTest
        );
        const computedComm = computeCommissionFromPolicy(
          Number(order.totalValue),
          activePolicy,
          'produce_sale',
          orderRefDate
        );

        const hasCommissionCharge =
          computedComm.ratePercent > 0 && computedComm.commissionAmount > 0;

        let commRow: typeof commissions.$inferSelect | null = null;
        let nextOrderCommissionStatus = 'not_applicable';

        if (hasCommissionCharge) {
          const initialCommissionStatus = ['delivered', 'completed'].includes(nextOrderStatus)
            ? 'payable'
            : 'not_yet_due';

          // Insert commission once per order (unique index on commissions.order_id prevents duplicates)
          await tx
            .insert(commissions)
            .values({
              commissionCode: generateCode('COM'),
              orderId: order.id,
              buyerId: order.buyerId,
              farmerId: order.sellerId,
              policyId: computedComm.policyId,
              grossOrderValue: computedComm.grossOrderValue.toFixed(2),
              ratePercent: computedComm.ratePercent.toFixed(2),
              commissionAmount: computedComm.commissionAmount.toFixed(2),
              calculationBasis: computedComm.calculationBasis,
              currency: order.currency,
              status: initialCommissionStatus,
              isTest: order.isTest,
            })
            .onConflictDoNothing();

          const [foundComm] = await tx
            .select()
            .from(commissions)
            .where(eq(commissions.orderId, order.id))
            .limit(1);
          commRow = foundComm ?? null;
          nextOrderCommissionStatus = commRow?.status ?? initialCommissionStatus;
        }

        const [updOrder] = await tx
          .update(orders)
          .set({
            paymentStatus: 'confirmed',
            paymentConfirmedAt: now,
            orderStatus: nextOrderStatus,
            commissionStatus: nextOrderCommissionStatus,
            disputeReason: '',
            statusHistory: nextHistory,
            updatedAt: now,
          })
          .where(eq(orders.id, order.id))
          .returning();

        const [buyerProfile] = await tx
          .select({ fullName: profiles.fullName, organizationName: profiles.organizationName })
          .from(profiles)
          .where(eq(profiles.id, order.buyerId))
          .limit(1);
        const [farmerProfile] = await tx
          .select({
            fullName: profiles.fullName,
            organizationName: profiles.organizationName,
            momoProvider: profiles.momoProvider,
            momoNumber: profiles.momoNumber,
          })
          .from(profiles)
          .where(eq(profiles.id, order.sellerId))
          .limit(1);

        const receipt = await issueOfficialReceipt(tx, {
          receiptType: 'direct_payment',
          orderId: order.id,
          paymentId: updPay.id,
          payerId: order.buyerId,
          payeeId: order.sellerId,
          amount: updPay.amount,
          currency: updPay.currency,
          paymentMethod: updPay.method,
          transactionReference: updPay.transactionReference,
          paymentDate: updPay.paymentDate || now.toISOString().slice(0, 10),
          verificationStatus: 'confirmed',
          description: `Confirmed direct buyer-to-farmer payment for ${order.productName} (${order.quantity} ${order.unit})`,
          snapshotJson: {
            orderCode: order.orderCode,
            productName: order.productName,
            quantity: order.quantity,
            unit: order.unit,
            buyerName: buyerProfile?.fullName ?? 'Buyer',
            farmerName: farmerProfile?.fullName ?? 'Farmer',
            farmerMomoProvider: farmerProfile?.momoProvider ?? '',
            farmerMomoNumber: farmerProfile?.momoNumber ?? '',
            paymentModel: 'Direct Buyer-to-Farmer Payment',
            confirmedBy: req.authUser!.fullName,
          },
          issuedById: req.authUser!.id,
          isTest: order.isTest,
        });

        return { updPay, updOrder, commRow, receipt };
      });

      await createLinkedNotification(
        {
          userId: order.buyerId,
          title: `Payment Confirmed: ${order.orderCode}`,
          body: `Farmer confirmed receipt of $${Number(confirmedOutcome.updPay.amount).toFixed(2)}. Official receipt ${confirmedOutcome.receipt.receiptNumber} issued.`,
          category: 'payment',
          linkType: 'receipt',
          linkId: confirmedOutcome.receipt.id,
          linkSection: 'receipts',
          dedupeKey: `payment_confirmed:${order.id}`,
        },
        db
      );

      if (confirmedOutcome.commRow && Number(confirmedOutcome.commRow.commissionAmount) > 0) {
        await createLinkedNotification(
          {
            userId: order.sellerId,
            title: `Commission Recorded: ${confirmedOutcome.commRow.commissionCode}`,
            body: `Platform commission $${Number(confirmedOutcome.commRow.commissionAmount).toFixed(2)} (${confirmedOutcome.commRow.ratePercent}%) recorded for ${order.orderCode} (${confirmedOutcome.commRow.status.replace(/_/g, ' ')}).`,
            category: 'payment',
            linkType: 'commission',
            linkId: confirmedOutcome.commRow.id,
            linkSection: 'commissions',
            dedupeKey: `commission_created:${confirmedOutcome.commRow.id}`,
          },
          db
        );
      }

      await logTxAudit(
        req.authUser!.id,
        'DIRECT_PAYMENT_CONFIRMED',
        'payment',
        confirmedOutcome.updPay.id,
        {
          orderId: order.id,
          orderCode: order.orderCode,
          receiptId: confirmedOutcome.receipt.id,
          receiptNumber: confirmedOutcome.receipt.receiptNumber,
          commissionId: confirmedOutcome.commRow?.id ?? null,
          commissionAmount: confirmedOutcome.commRow?.commissionAmount ?? '0',
        }
      );

      const { evidenceData: _ed, ...safePay } = confirmedOutcome.updPay;
      res.json({
        payment: { ...safePay, hasEvidence: Boolean(confirmedOutcome.updPay.evidenceData) },
        order: confirmedOutcome.updOrder,
        commission: confirmedOutcome.commRow,
        receipt: confirmedOutcome.receipt,
      });
    }
  );

  router.get(
    '/payments/:id/evidence',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid payment ID.' });
        return;
      }
      const [pay] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
      if (!pay || !pay.evidenceData || !pay.evidenceMime) {
        res.status(404).json({ error: 'Payment evidence not found.' });
        return;
      }
      const isParticipant = pay.payerId === req.authUser!.id || pay.payeeId === req.authUser!.id;
      const isAdmin =
        req.authUser!.roleCode === 'super_admin' || req.authUser!.roleCode === 'county_admin';
      if (!isParticipant && !isAdmin) {
        res.status(403).json({ error: 'Not authorized to view this payment evidence.' });
        return;
      }
      const buffer = Buffer.from(pay.evidenceData, 'base64');
      res.setHeader('Content-Type', pay.evidenceMime);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buffer);
    }
  );

  // ============================================================================
  // 5. COMMISSION POLICIES & FARMER COMMISSION SETTLEMENTS
  // ============================================================================
  router.get('/commission-policies/active', requireApprovedUser, async (_req, res) => {
    const db = getDb()!;
    const [active, scheduled] = await Promise.all([
      getEffectiveCommissionPolicyForDate(db, new Date(), false),
      getScheduledCommissionPolicy(db, new Date(), false),
    ]);
    const serializePolicy = (p: typeof commissionPolicies.$inferSelect | null) =>
      p
        ? {
            id: p.id,
            name: p.name,
            ratePercent: Number(p.ratePercent),
            minCommissionUsd: Number(p.minCommissionUsd),
            maxCommissionUsd: p.maxCommissionUsd !== null ? Number(p.maxCommissionUsd) : null,
            applicableTransactionTypes: p.applicableTransactionTypes,
            appliesToNewOnly: p.appliesToNewOnly,
            effectiveFrom: p.effectiveFrom,
            notes: p.notes,
            isActive: p.isActive,
          }
        : null;
    res.json({
      policy: serializePolicy(active),
      scheduledPolicy: serializePolicy(scheduled),
    });
  });

  router.get(
    '/admin/commission-policies',
    requireRoles(['super_admin']),
    async (req, res) => {
      const db = getDb()!;
      const includeTest = req.query.includeTest === '1';
      const rows = await db
        .select()
        .from(commissionPolicies)
        .orderBy(desc(commissionPolicies.createdAt));
      res.json({ policies: includeTest ? rows : rows.filter((r) => !r.isTest) });
    }
  );

  router.post(
    '/admin/commission-policies',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const {
        name,
        ratePercent,
        minCommissionUsd,
        maxCommissionUsd,
        applicableTransactionTypes,
        effectiveFrom,
        notes,
        activateNow = true,
        confirmActivation = false,
        isTest = false,
      } = req.body ?? {};

      const rate = Number(ratePercent);
      const minUsd = Number(minCommissionUsd || 0);
      const maxUsd =
        maxCommissionUsd !== undefined && maxCommissionUsd !== '' && maxCommissionUsd !== null
          ? Number(maxCommissionUsd)
          : null;

      if (typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'Commission policy name is required.' });
        return;
      }
      if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
        res.status(400).json({ error: 'Commission rate percentage must be between 0% and 50%.' });
        return;
      }
      if (!Number.isFinite(minUsd) || minUsd < 0) {
        res.status(400).json({ error: 'Minimum commission must be $0 or greater.' });
        return;
      }
      if (maxUsd !== null && (!Number.isFinite(maxUsd) || maxUsd < minUsd)) {
        res.status(400).json({
          error: 'Maximum commission cap must be empty or greater than minimum commission.',
        });
        return;
      }

      const now = new Date();
      let resolvedEffectiveFrom = now;

      if (rate > 0) {
        if (!confirmActivation) {
          res.status(400).json({
            error:
              'Activating a marketplace commission requires explicit Super Admin confirmation and an announced effective date.',
          });
          return;
        }
        if (typeof effectiveFrom !== 'string' || !effectiveFrom.trim()) {
          res.status(400).json({
            error:
              'An effective date is required when activating or scheduling a marketplace commission rate.',
          });
          return;
        }

        const rawEff = effectiveFrom.trim();
        const todayYmd = now.toISOString().slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(rawEff)) {
          if (rawEff < todayYmd) {
            res.status(400).json({
              error:
                'Effective date cannot be in the past. Future commissions apply only from their announced effective date and never retroactively.',
            });
            return;
          }
          resolvedEffectiveFrom =
            rawEff === todayYmd ? now : new Date(`${rawEff}T00:00:00.000Z`);
        } else {
          const parsed = new Date(rawEff);
          if (Number.isNaN(parsed.getTime())) {
            res.status(400).json({ error: 'Invalid effective date format.' });
            return;
          }
          if (parsed.getTime() < now.getTime() - 60_000) {
            res.status(400).json({
              error:
                'Effective date/time cannot be in the past. Future commissions must never apply retroactively.',
            });
            return;
          }
          resolvedEffectiveFrom = parsed.getTime() < now.getTime() ? now : parsed;
        }

        if (typeof notes !== 'string' || notes.trim().length < 5) {
          res.status(400).json({
            error:
              'Please provide clear policy announcement notes (5+ characters) before activating a commission rate.',
          });
          return;
        }
      } else if (typeof effectiveFrom === 'string' && effectiveFrom.trim()) {
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom.trim())
          ? new Date(`${effectiveFrom.trim()}T00:00:00.000Z`)
          : new Date(effectiveFrom.trim());
        if (!Number.isNaN(parsed.getTime())) {
          resolvedEffectiveFrom = parsed.getTime() <= now.getTime() ? now : parsed;
        }
      }

      const isScheduledFuture = resolvedEffectiveFrom.getTime() > now.getTime();
      const txTypes =
        Array.isArray(applicableTransactionTypes) && applicableTransactionTypes.length > 0
          ? applicableTransactionTypes.filter((x) => typeof x === 'string' && x.trim())
          : ['produce_sale'];

      const created = await db.transaction(async (tx) => {
        if (activateNow) {
          if (isScheduledFuture) {
            // Preserve the currently effective (e.g. 0% Free-Launch) policy until the future effective date arrives;
            // only replace any previously scheduled future policy.
            await tx
              .update(commissionPolicies)
              .set({ isActive: false })
              .where(
                and(
                  eq(commissionPolicies.isActive, true),
                  eq(commissionPolicies.isTest, Boolean(isTest)),
                  gt(commissionPolicies.effectiveFrom, now)
                )
              );
          } else {
            await tx
              .update(commissionPolicies)
              .set({ isActive: false })
              .where(
                and(
                  eq(commissionPolicies.isActive, true),
                  eq(commissionPolicies.isTest, Boolean(isTest))
                )
              );
          }
        }

        const [row] = await tx
          .insert(commissionPolicies)
          .values({
            name: name.trim(),
            ratePercent: rate.toFixed(2),
            minCommissionUsd: rate === 0 ? '0.00' : minUsd.toFixed(2),
            maxCommissionUsd: rate === 0 ? null : maxUsd !== null ? maxUsd.toFixed(2) : null,
            applicableTransactionTypes: txTypes,
            appliesToNewOnly: true, // Never retroactively applied to prior orders
            effectiveFrom: resolvedEffectiveFrom,
            notes: typeof notes === 'string' ? notes.trim() : '',
            isActive: Boolean(activateNow),
            isTest: Boolean(isTest),
            createdById: req.authUser!.id,
          })
          .returning();
        return row;
      });

      await logTxAudit(
        req.authUser!.id,
        isScheduledFuture ? 'COMMISSION_POLICY_SCHEDULED' : 'COMMISSION_POLICY_ACTIVATED',
        'commission_policy',
        created.id,
        {
          name: created.name,
          ratePercent: created.ratePercent,
          effectiveFrom: created.effectiveFrom,
          appliesToNewOnly: true,
          isScheduledFuture,
          isActive: created.isActive,
        }
      );

      res.status(201).json({ policy: created, isScheduledFuture });
    }
  );

  router.get('/commissions/mine', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const userId = req.authUser!.id;
    const isSuperAdmin = req.authUser!.roleCode === 'super_admin';

    const [commRows, orderRows, allProfiles, providerStatuses] = await Promise.all([
      isSuperAdmin
        ? db.select().from(commissions).orderBy(desc(commissions.createdAt)).limit(150)
        : db
            .select()
            .from(commissions)
            .where(eq(commissions.farmerId, userId))
            .orderBy(desc(commissions.createdAt))
            .limit(100),
      db.select().from(orders),
      db.select().from(profiles),
      getPaymentProviderReadinessStatuses(),
    ]);

    const orderMap = new Map(orderRows.map((o) => [o.id, o]));
    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

    const items = commRows.map((c) => {
      const ord = orderMap.get(c.orderId);
      const buyer = profileMap.get(c.buyerId);
      const farmer = profileMap.get(c.farmerId);
      const { evidenceData: _ed, ...rest } = c;
      return {
        ...rest,
        hasEvidence: Boolean(c.evidenceData),
        orderCode: ord?.orderCode ?? 'ORD',
        productName: ord?.productName ?? 'Produce Sale',
        orderStatus: ord?.orderStatus ?? 'awaiting_payment',
        buyerName: buyer?.fullName ?? 'Buyer',
        farmerName: farmer?.fullName ?? 'Farmer',
        historyJson: Array.isArray(c.historyJson) ? c.historyJson : [],
      };
    });

    res.json({
      commissions: items,
      merchantProviders: providerStatuses,
    });
  });

  router.get(
    '/admin/commissions',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const includeTest = req.query.includeTest === '1';
      const [commRows, orderRows, allProfiles] = await Promise.all([
        db.select().from(commissions).orderBy(desc(commissions.createdAt)).limit(250),
        db.select().from(orders),
        db.select().from(profiles),
      ]);

      const orderMap = new Map(orderRows.map((o) => [o.id, o]));
      const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
      const visible = includeTest ? commRows : commRows.filter((c) => !c.isTest);

      res.json({
        commissions: visible.map((c) => {
          const ord = orderMap.get(c.orderId);
          const buyer = profileMap.get(c.buyerId);
          const farmer = profileMap.get(c.farmerId);
          const { evidenceData: _ed, ...rest } = c;
          return {
            ...rest,
            hasEvidence: Boolean(c.evidenceData),
            orderCode: ord?.orderCode ?? 'ORD',
            productName: ord?.productName ?? 'Produce Sale',
            orderStatus: ord?.orderStatus ?? 'awaiting_payment',
            buyerName: buyer?.fullName ?? 'Buyer',
            farmerName: farmer?.fullName ?? 'Farmer',
            historyJson: Array.isArray(c.historyJson) ? c.historyJson : [],
          };
        }),
      });
    }
  );

  router.post(
    '/commissions/:id/report-payment',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid commission ID.' });
        return;
      }

      const [comm] = await db.select().from(commissions).where(eq(commissions.id, id)).limit(1);
      if (!comm) {
        res.status(404).json({ error: 'Commission record not found.' });
        return;
      }
      if (comm.farmerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({
          error: 'Only the owing farmer/seller can report commission payment.',
        });
        return;
      }
      if (['confirmed_paid', 'waived'].includes(comm.status)) {
        res.status(409).json({ error: `This commission is already ${comm.status.replace('_', ' ')}.` });
        return;
      }

      const {
        merchantPaymentMethod,
        merchantAccountRef,
        transactionReference,
        paymentDate,
        notes,
        evidenceDataUrl,
      } = req.body ?? {};

      if (typeof merchantPaymentMethod !== 'string' || merchantPaymentMethod.trim().length < 2) {
        res.status(400).json({ error: 'Select the merchant payment method used for commission.' });
        return;
      }
      if (typeof transactionReference !== 'string' || transactionReference.trim().length < 3) {
        res.status(400).json({ error: 'Transaction reference (3+ characters) is required.' });
        return;
      }

      let validatedEvidence: { base64Data: string; mimeType: string } | null = null;
      if (evidenceDataUrl) {
        validatedEvidence = validateAndExtractAvatar(evidenceDataUrl);
        if (!validatedEvidence) {
          res.status(400).json({
            error: 'Commission payment proof image must be JPG, PNG, or WebP under 1.5 MB.',
          });
          return;
        }
      }

      const resolvedDate = isDateString(paymentDate)
        ? paymentDate.trim()
        : new Date().toISOString().slice(0, 10);

      const prevHistory = Array.isArray(comm.historyJson) ? comm.historyJson : [];
      const nextHistory = [
        ...prevHistory,
        {
          action: 'payment_reported',
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          method: merchantPaymentMethod.trim(),
          transactionReference: transactionReference.trim(),
          at: new Date().toISOString(),
        },
      ];

      const [updated] = await db.transaction(async (tx) => {
        const [updComm] = await tx
          .update(commissions)
          .set({
            status: 'payment_reported',
            merchantPaymentMethod: merchantPaymentMethod.trim(),
            merchantAccountRef:
              typeof merchantAccountRef === 'string' ? merchantAccountRef.trim() : '',
            transactionReference: transactionReference.trim(),
            paymentDate: resolvedDate,
            evidenceData: validatedEvidence?.base64Data ?? comm.evidenceData,
            evidenceMime: validatedEvidence?.mimeType ?? comm.evidenceMime,
            reportedAt: new Date(),
            notes: typeof notes === 'string' ? notes.trim() : comm.notes,
            historyJson: nextHistory,
            updatedAt: new Date(),
          })
          .where(eq(commissions.id, id))
          .returning();

        await tx
          .update(orders)
          .set({ commissionStatus: 'payment_reported', updatedAt: new Date() })
          .where(eq(orders.id, comm.orderId));

        return [updComm];
      });

      await notifySuperAdmins(
        {
          title: `Commission Payment Reported: ${comm.commissionCode}`,
          body: `${req.authUser!.fullName} reported $${Number(comm.commissionAmount).toFixed(2)} via ${merchantPaymentMethod.trim()} (Ref: ${transactionReference.trim()}).`,
          category: 'payment',
          linkType: 'commission',
          linkId: comm.id,
          linkSection: 'financials',
          dedupePrefix: `comm_reported:${comm.id}:${transactionReference.trim()}`,
        },
        db
      );

      await logTxAudit(req.authUser!.id, 'COMMISSION_PAYMENT_REPORTED', 'commission', id, {
        commissionCode: comm.commissionCode,
        amount: comm.commissionAmount,
        merchantPaymentMethod: merchantPaymentMethod.trim(),
        transactionReference: transactionReference.trim(),
      });

      const { evidenceData: _ed, ...safeComm } = updated;
      res.json({
        commission: { ...safeComm, hasEvidence: Boolean(updated.evidenceData) },
      });
    }
  );

  router.post(
    '/commissions/:id/decision',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid commission ID.' });
        return;
      }

      const { decision, notes } = req.body ?? {};
      if (!['confirm_paid', 'dispute', 'waive'].includes(decision)) {
        res.status(400).json({ error: "Decision must be 'confirm_paid', 'dispute', or 'waive'." });
        return;
      }

      const [comm] = await db.select().from(commissions).where(eq(commissions.id, id)).limit(1);
      if (!comm) {
        res.status(404).json({ error: 'Commission record not found.' });
        return;
      }

      if (decision === 'confirm_paid' && comm.status !== 'payment_reported') {
        res.status(400).json({
          error:
            'Commission payment can only be confirmed after the farmer reports a merchant transfer reference.',
        });
        return;
      }

      if (decision === 'dispute' && (typeof notes !== 'string' || notes.trim().length < 5)) {
        res.status(400).json({ error: 'Provide a clear reason (5+ characters) when disputing.' });
        return;
      }

      const nextStatus =
        decision === 'confirm_paid'
          ? 'confirmed_paid'
          : decision === 'waive'
            ? 'waived'
            : 'disputed';

      const prevHistory = Array.isArray(comm.historyJson) ? comm.historyJson : [];
      const nextHistory = [
        ...prevHistory,
        {
          action: decision,
          actorId: req.authUser!.id,
          actorName: req.authUser!.fullName,
          notes: typeof notes === 'string' ? notes.trim() : '',
          at: new Date().toISOString(),
        },
      ];

      const outcome = await db.transaction(async (tx) => {
        const now = new Date();
        const [updComm] = await tx
          .update(commissions)
          .set({
            status: nextStatus,
            confirmedById: decision === 'dispute' ? comm.confirmedById : req.authUser!.id,
            confirmedAt: decision === 'dispute' ? comm.confirmedAt : now,
            notes: typeof notes === 'string' && notes.trim() ? notes.trim() : comm.notes,
            historyJson: nextHistory,
            updatedAt: now,
          })
          .where(eq(commissions.id, id))
          .returning();

        await tx
          .update(orders)
          .set({ commissionStatus: nextStatus, updatedAt: now })
          .where(eq(orders.id, comm.orderId));

        let receiptRow = null;
        if (decision === 'confirm_paid') {
          const [ord] = await tx
            .select()
            .from(orders)
            .where(eq(orders.id, comm.orderId))
            .limit(1);
          const [farmer] = await tx
            .select({ fullName: profiles.fullName })
            .from(profiles)
            .where(eq(profiles.id, comm.farmerId))
            .limit(1);

          receiptRow = await issueOfficialReceipt(tx, {
            receiptType: 'commission_payment',
            orderId: comm.orderId,
            commissionId: comm.id,
            payerId: comm.farmerId,
            payeeId: req.authUser!.id,
            amount: comm.commissionAmount,
            currency: comm.currency,
            paymentMethod: comm.merchantPaymentMethod || 'AgriBridge Merchant Payment',
            transactionReference: comm.transactionReference,
            paymentDate: comm.paymentDate || now.toISOString().slice(0, 10),
            verificationStatus: 'confirmed',
            description: `Confirmed AgriBridge commission settlement (${comm.commissionCode}) for order ${ord?.orderCode ?? ''}`,
            snapshotJson: {
              commissionCode: comm.commissionCode,
              orderCode: ord?.orderCode ?? '',
              productName: ord?.productName ?? '',
              grossOrderValue: comm.grossOrderValue,
              ratePercent: comm.ratePercent,
              calculationBasis: comm.calculationBasis,
              farmerName: farmer?.fullName ?? 'Farmer',
              confirmedBy: req.authUser!.fullName,
              paymentModel: 'AgriBridge Platform Commission Settlement',
            },
            issuedById: req.authUser!.id,
            isTest: comm.isTest,
          });
        }

        return { updComm, receiptRow };
      });

      await createLinkedNotification(
        {
          userId: comm.farmerId,
          title:
            decision === 'confirm_paid'
              ? `Commission Confirmed: ${comm.commissionCode}`
              : decision === 'waive'
                ? `Commission Waived: ${comm.commissionCode}`
                : `Commission Payment Disputed: ${comm.commissionCode}`,
          body:
            decision === 'confirm_paid'
              ? `Your $${Number(comm.commissionAmount).toFixed(2)} commission payment has been confirmed. Receipt ${outcome.receiptRow?.receiptNumber ?? ''} issued.`
              : decision === 'waive'
                ? `AgriBridge waived commission ${comm.commissionCode}.`
                : `Commission payment ${comm.commissionCode} was disputed: ${notes}`,
          category: 'payment',
          linkType: outcome.receiptRow ? 'receipt' : 'commission',
          linkId: outcome.receiptRow ? outcome.receiptRow.id : comm.id,
          linkSection: outcome.receiptRow ? 'receipts' : 'commissions',
          dedupeKey: `comm_decision:${comm.id}:${decision}:${nextHistory.length}`,
        },
        db
      );

      await logTxAudit(
        req.authUser!.id,
        `COMMISSION_${decision.toUpperCase()}`,
        'commission',
        id,
        {
          commissionCode: comm.commissionCode,
          nextStatus,
          receiptId: outcome.receiptRow?.id ?? null,
          notes: typeof notes === 'string' ? notes.trim() : '',
        }
      );

      const { evidenceData: _ed, ...safeComm } = outcome.updComm;
      res.json({
        commission: { ...safeComm, hasEvidence: Boolean(outcome.updComm.evidenceData) },
        receipt: outcome.receiptRow,
      });
    }
  );

  router.get(
    '/commissions/:id/evidence',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid commission ID.' });
        return;
      }
      const [comm] = await db.select().from(commissions).where(eq(commissions.id, id)).limit(1);
      if (!comm || !comm.evidenceData || !comm.evidenceMime) {
        res.status(404).json({ error: 'Commission payment evidence not found.' });
        return;
      }
      if (comm.farmerId !== req.authUser!.id && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Not authorized to view this evidence.' });
        return;
      }
      res.setHeader('Content-Type', comm.evidenceMime);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(Buffer.from(comm.evidenceData, 'base64'));
    }
  );

  // ============================================================================
  // 6. PAYMENT PROVIDER READINESS (ORANGE MONEY LIBERIA & MTN MOBILE MONEY LIBERIA)
  // ============================================================================
  router.get('/payment-providers', requireApprovedUser, async (_req, res) => {
    const providers = await getPaymentProviderReadinessStatuses();
    res.json({ providers });
  });

  router.patch(
    '/admin/payment-providers/:code',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const code = req.params.code as PaymentProviderCode;
      if (code !== 'orange_money_liberia' && code !== 'mtn_momo_liberia') {
        res.status(400).json({ error: 'Unknown payment provider code.' });
        return;
      }

      const { mode, isEnabled, merchantName, merchantCode, instructions } = req.body ?? {};
      const validModes: PaymentProviderMode[] = ['disabled', 'sandbox_ready', 'manual_merchant'];
      if (mode !== undefined && !validModes.includes(mode)) {
        res.status(400).json({
          error: 'Mode must be disabled, sandbox_ready, or manual_merchant.',
        });
        return;
      }

      const [existing] = await db
        .select()
        .from(paymentProviderConfigs)
        .where(eq(paymentProviderConfigs.providerCode, code))
        .limit(1);

      if (existing) {
        await db
          .update(paymentProviderConfigs)
          .set({
            mode: mode ?? existing.mode,
            isEnabled: isEnabled !== undefined ? Boolean(isEnabled) : existing.isEnabled,
            merchantName:
              typeof merchantName === 'string' ? merchantName.trim() : existing.merchantName,
            merchantCode:
              typeof merchantCode === 'string' ? merchantCode.trim() : existing.merchantCode,
            instructions:
              typeof instructions === 'string' ? instructions.trim() : existing.instructions,
            updatedById: req.authUser!.id,
            updatedAt: new Date(),
          })
          .where(eq(paymentProviderConfigs.id, existing.id));
      } else {
        await db.insert(paymentProviderConfigs).values({
          providerCode: code,
          displayName:
            code === 'orange_money_liberia' ? 'Orange Money Liberia' : 'MTN Mobile Money Liberia',
          mode: mode ?? 'disabled',
          isEnabled: Boolean(isEnabled),
          merchantName: typeof merchantName === 'string' ? merchantName.trim() : 'AgriBridge Liberia',
          merchantCode: typeof merchantCode === 'string' ? merchantCode.trim() : '',
          instructions: typeof instructions === 'string' ? instructions.trim() : '',
          updatedById: req.authUser!.id,
        });
      }

      await logTxAudit(
        req.authUser!.id,
        'PAYMENT_PROVIDER_CONFIG_UPDATED',
        'payment_provider',
        code,
        { mode, isEnabled, hasMerchantCode: Boolean(merchantCode) }
      );

      const providers = await getPaymentProviderReadinessStatuses();
      res.json({ providers });
    }
  );

  // ============================================================================
  // 7. OFFICIAL VERIFIED RECEIPTS
  // ============================================================================
  router.get('/receipts', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const userId = req.authUser!.id;
    const isSuperAdmin = req.authUser!.roleCode === 'super_admin';

    const [rows, allProfiles] = await Promise.all([
      isSuperAdmin
        ? db.select().from(receipts).orderBy(desc(receipts.createdAt)).limit(150)
        : db
            .select()
            .from(receipts)
            .where(sql`${receipts.payerId} = ${userId} OR ${receipts.payeeId} = ${userId}`)
            .orderBy(desc(receipts.createdAt))
            .limit(100),
      db.select().from(profiles),
    ]);

    const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
    res.json({
      receipts: rows.map((r) => ({
        ...r,
        payerName: profileMap.get(r.payerId)?.fullName ?? 'Payer',
        payeeName: profileMap.get(r.payeeId)?.fullName ?? 'Recipient',
      })),
    });
  });

  router.get('/receipts/:id', requireApprovedUser, async (req: AuthenticatedRequest, res) => {
    const db = getDb()!;
    const id = req.params.id;
    if (!isValidUuid(id)) {
      res.status(400).json({ error: 'Invalid receipt ID.' });
      return;
    }

    const [r] = await db.select().from(receipts).where(eq(receipts.id, id)).limit(1);
    if (!r) {
      res.status(404).json({ error: 'Receipt not found.' });
      return;
    }

    const userId = req.authUser!.id;
    if (
      r.payerId !== userId &&
      r.payeeId !== userId &&
      req.authUser!.roleCode !== 'super_admin'
    ) {
      res.status(403).json({ error: 'Not authorized to view this official receipt.' });
      return;
    }

    const [payer] = await db
      .select({ fullName: profiles.fullName, organizationName: profiles.organizationName })
      .from(profiles)
      .where(eq(profiles.id, r.payerId))
      .limit(1);
    const [payee] = await db
      .select({ fullName: profiles.fullName, organizationName: profiles.organizationName })
      .from(profiles)
      .where(eq(profiles.id, r.payeeId))
      .limit(1);

    res.json({
      receipt: {
        ...r,
        payerName: payer?.fullName ?? 'Payer',
        payerOrganization: payer?.organizationName ?? '',
        payeeName: payee?.fullName ?? 'Recipient',
        payeeOrganization: payee?.organizationName ?? '',
      },
    });
  });

  // ============================================================================
  // 8. AGRIBRIDGE TRANSACTION-SCOPED MESSAGING & MODERATION
  // ============================================================================
  router.get(
    '/messages/conversations',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const userId = req.authUser!.id;

      const [convRows, allProfiles] = await Promise.all([
        db
          .select()
          .from(conversations)
          .where(sql`${conversations.participantAId} = ${userId} OR ${conversations.participantBId} = ${userId}`)
          .orderBy(desc(conversations.lastMessageAt))
          .limit(80),
        db.select().from(profiles),
      ]);

      const convIds = convRows.map((c) => c.id);
      const msgRows =
        convIds.length > 0
          ? await db
              .select()
              .from(messages)
              .where(inArray(messages.conversationId, convIds))
              .orderBy(desc(messages.createdAt))
          : [];

      const profileMap = new Map(allProfiles.map((p) => [p.id, p]));

      res.json({
        conversations: convRows.map((c) => {
          const otherId = c.participantAId === userId ? c.participantBId : c.participantAId;
          const other = profileMap.get(otherId);
          const threadMsgs = msgRows.filter((m) => m.conversationId === c.id);
          const unreadCount = threadMsgs.filter(
            (m) => m.recipientId === userId && !m.isRead && m.moderationStatus !== 'flagged_hidden'
          ).length;
          const lastMsg = threadMsgs.find((m) => m.moderationStatus !== 'flagged_hidden');
          return {
            ...c,
            counterpartId: otherId,
            counterpartName: other?.fullName ?? 'AgriBridge Member',
            counterpartOrganization: other?.organizationName ?? '',
            counterpartAvatarUrl: other
              ? buildAvatarUrl(other.id, other.avatarUpdatedAt, Boolean(other.avatarData))
              : null,
            unreadCount,
            lastMessageSnippet: lastMsg ? lastMsg.body.slice(0, 110) : '',
            messageCount: threadMsgs.length,
          };
        }),
      });
    }
  );

  router.post(
    '/messages/conversations',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const userId = req.authUser!.id;
      const { contextType, contextId } = req.body ?? {};

      const validTypes = new Set(['listing', 'quotation', 'order', 'transport_job']);
      if (typeof contextType !== 'string' || !validTypes.has(contextType) || !isValidUuid(contextId)) {
        res.status(400).json({
          error:
            'A valid transaction context (listing, quotation, order, or transport_job) and ID are required.',
        });
        return;
      }

      let counterpartId = '';
      let subject = '';
      let isTestCtx = false;

      if (contextType === 'listing') {
        const [listing] = await db
          .select()
          .from(listings)
          .where(eq(listings.id, contextId))
          .limit(1);
        if (!listing || listing.status !== 'active') {
          res.status(404).json({ error: 'Active listing not found.' });
          return;
        }
        if (listing.sellerId === userId) {
          res.status(400).json({ error: 'You cannot open a direct message thread with yourself.' });
          return;
        }
        counterpartId = listing.sellerId;
        subject = `Listing Inquiry: ${listing.cropName}`;
      } else if (contextType === 'quotation') {
        const [quote] = await db.select().from(offers).where(eq(offers.id, contextId)).limit(1);
        if (!quote) {
          res.status(404).json({ error: 'Quotation not found.' });
          return;
        }
        if (quote.buyerId !== userId && quote.sellerId !== userId) {
          res.status(403).json({
            error: 'Only participants on this quotation may message inside this thread.',
          });
          return;
        }
        counterpartId = quote.buyerId === userId ? quote.sellerId : quote.buyerId;
        subject = `Quotation ${quote.referenceCode || quote.id.slice(0, 8)}`;
        isTestCtx = quote.isTest;
      } else if (contextType === 'order') {
        const [ord] = await db.select().from(orders).where(eq(orders.id, contextId)).limit(1);
        if (!ord) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        if (ord.buyerId !== userId && ord.sellerId !== userId) {
          res.status(403).json({
            error: 'Only the buyer and farmer/seller on this order may message inside this thread.',
          });
          return;
        }
        counterpartId = ord.buyerId === userId ? ord.sellerId : ord.buyerId;
        subject = `Order ${ord.orderCode} (${ord.productName})`;
        isTestCtx = ord.isTest;
      } else if (contextType === 'transport_job') {
        const [job] = await db
          .select()
          .from(transportJobs)
          .where(eq(transportJobs.id, contextId))
          .limit(1);
        if (!job || !job.transporterId) {
          res.status(404).json({
            error: 'Assigned transport job not found. A transporter must be assigned before messaging.',
          });
          return;
        }
        if (job.requesterId !== userId && job.transporterId !== userId) {
          res.status(403).json({
            error: 'Only the shipper and assigned transporter may message on this freight run.',
          });
          return;
        }
        counterpartId = job.requesterId === userId ? job.transporterId : job.requesterId;
        subject = `Freight Run: ${job.pickupLocation} -> ${job.destination}`;
      }

      const [participantAId, participantBId] =
        userId < counterpartId ? [userId, counterpartId] : [counterpartId, userId];

      const [existing] = await db
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.contextType, contextType),
            eq(conversations.contextId, contextId),
            eq(conversations.participantAId, participantAId),
            eq(conversations.participantBId, participantBId)
          )
        )
        .limit(1);

      if (existing) {
        res.json({ conversation: existing, created: false });
        return;
      }

      const [created] = await db
        .insert(conversations)
        .values({
          contextType,
          contextId,
          participantAId,
          participantBId,
          subject,
          isTest: Boolean(isTestCtx || req.body?.isTest),
        })
        .returning();

      res.status(201).json({ conversation: created, created: true });
    }
  );

  router.get(
    '/messages/conversations/:id',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid conversation ID.' });
        return;
      }

      const [conv] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.id, id))
        .limit(1);
      if (!conv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }

      const userId = req.authUser!.id;
      const isParticipant = conv.participantAId === userId || conv.participantBId === userId;
      if (!isParticipant && req.authUser!.roleCode !== 'super_admin') {
        res.status(403).json({ error: 'Not authorized to view this conversation.' });
        return;
      }

      if (isParticipant) {
        await db
          .update(messages)
          .set({ isRead: true, readAt: new Date() })
          .where(
            and(
              eq(messages.conversationId, id),
              eq(messages.recipientId, userId),
              eq(messages.isRead, false)
            )
          );
      }

      const [threadMsgs, partProfiles] = await Promise.all([
        db
          .select()
          .from(messages)
          .where(eq(messages.conversationId, id))
          .orderBy(messages.createdAt),
        db
          .select()
          .from(profiles)
          .where(inArray(profiles.id, [conv.participantAId, conv.participantBId])),
      ]);

      const profileMap = new Map(partProfiles.map((p) => [p.id, p]));
      res.json({
        conversation: conv,
        messages: threadMsgs.map((m) => ({
          ...m,
          body:
            m.moderationStatus === 'flagged_hidden'
              ? '[Message removed by administrator moderation]'
              : m.body,
          senderName: profileMap.get(m.senderId)?.fullName ?? 'Member',
          senderAvatarUrl: profileMap.get(m.senderId)
            ? buildAvatarUrl(
                m.senderId,
                profileMap.get(m.senderId)!.avatarUpdatedAt,
                Boolean(profileMap.get(m.senderId)!.avatarData)
              )
            : null,
        })),
      });
    }
  );

  router.post(
    '/messages/conversations/:id/send',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const id = req.params.id;
      if (!isValidUuid(id)) {
        res.status(400).json({ error: 'Invalid conversation ID.' });
        return;
      }

      const { body } = req.body ?? {};
      if (typeof body !== 'string' || !body.trim() || body.trim().length > 2000) {
        res.status(400).json({ error: 'Message text must be between 1 and 2,000 characters.' });
        return;
      }

      const [conv] = await db
        .select()
        .from(conversations)
        .where(eq(conversations.id, id))
        .limit(1);
      if (!conv) {
        res.status(404).json({ error: 'Conversation not found.' });
        return;
      }

      const userId = req.authUser!.id;
      if (conv.participantAId !== userId && conv.participantBId !== userId) {
        res.status(403).json({
          error: 'Only conversation participants can send messages in this thread.',
        });
        return;
      }

      const recipientId = conv.participantAId === userId ? conv.participantBId : conv.participantAId;
      const now = new Date();

      const [msg] = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(messages)
          .values({
            conversationId: conv.id,
            senderId: userId,
            recipientId,
            body: body.trim(),
            isTest: conv.isTest,
          })
          .returning();

        await tx
          .update(conversations)
          .set({ lastMessageAt: now })
          .where(eq(conversations.id, conv.id));

        return [inserted];
      });

      await createLinkedNotification(
        {
          userId: recipientId,
          title: `New Message: ${conv.subject || 'AgriBridge Trade Thread'}`,
          body: `${req.authUser!.fullName}: ${body.trim().slice(0, 120)}`,
          category: 'message',
          linkType: 'message',
          linkId: conv.id,
          linkSection: 'messages',
          dedupeKey: `msg_notify:${msg.id}`,
        },
        db
      );

      res.status(201).json({ message: msg });
    }
  );

  router.post(
    '/messages/:messageId/report',
    requireApprovedUser,
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const messageId = req.params.messageId;
      if (!isValidUuid(messageId)) {
        res.status(400).json({ error: 'Invalid message ID.' });
        return;
      }
      const { reason } = req.body ?? {};
      if (typeof reason !== 'string' || reason.trim().length < 4) {
        res.status(400).json({ error: 'Provide a brief reason (4+ characters) to report a message.' });
        return;
      }

      const [msg] = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
      if (!msg) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }
      const userId = req.authUser!.id;
      if (msg.senderId !== userId && msg.recipientId !== userId) {
        res.status(403).json({ error: 'Only participants may report a message in their thread.' });
        return;
      }

      const [updated] = await db
        .update(messages)
        .set({
          reportedById: userId,
          reportReason: reason.trim(),
          moderationStatus: 'reported',
        })
        .where(eq(messages.id, messageId))
        .returning();

      await notifySuperAdmins(
        {
          title: 'Reported Conversation Message',
          body: `${req.authUser!.fullName} reported a message for review: ${reason.trim()}`,
          category: 'moderation',
          linkType: 'admin',
          linkId: messageId,
          linkSection: 'financials',
          dedupePrefix: `msg_reported:${messageId}`,
        },
        db
      );

      await logTxAudit(userId, 'MESSAGE_REPORTED', 'message', messageId, {
        conversationId: msg.conversationId,
        reason: reason.trim(),
      });

      res.json({ message: updated });
    }
  );

  router.get(
    '/admin/messages/reported',
    requireRoles(['super_admin', 'county_admin']),
    async (_req, res) => {
      const db = getDb()!;
      const [reportedMsgs, allProfiles, allConvs] = await Promise.all([
        db
          .select()
          .from(messages)
          .where(inArray(messages.moderationStatus, ['reported', 'flagged_hidden', 'reviewed_clean']))
          .orderBy(desc(messages.createdAt))
          .limit(80),
        db.select().from(profiles),
        db.select().from(conversations),
      ]);

      const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
      const convMap = new Map(allConvs.map((c) => [c.id, c]));

      res.json({
        messages: reportedMsgs.map((m) => ({
          ...m,
          senderName: profileMap.get(m.senderId)?.fullName ?? 'Sender',
          recipientName: profileMap.get(m.recipientId)?.fullName ?? 'Recipient',
          reportedByName: m.reportedById ? profileMap.get(m.reportedById)?.fullName ?? 'User' : '',
          subject: convMap.get(m.conversationId)?.subject ?? 'Conversation',
        })),
      });
    }
  );

  router.patch(
    '/admin/messages/:messageId/moderate',
    requireRoles(['super_admin', 'county_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const messageId = req.params.messageId;
      if (!isValidUuid(messageId)) {
        res.status(400).json({ error: 'Invalid message ID.' });
        return;
      }
      const { status, notes } = req.body ?? {};
      if (status !== 'reviewed_clean' && status !== 'flagged_hidden') {
        res.status(400).json({ error: "Status must be 'reviewed_clean' or 'flagged_hidden'." });
        return;
      }

      const [updated] = await db
        .update(messages)
        .set({
          moderationStatus: status,
          moderatedById: req.authUser!.id,
          moderationNotes: typeof notes === 'string' ? notes.trim() : '',
        })
        .where(eq(messages.id, messageId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Message not found.' });
        return;
      }

      await logTxAudit(req.authUser!.id, 'MESSAGE_MODERATED', 'message', messageId, {
        status,
        notes: updated.moderationNotes,
      });

      res.json({ message: updated });
    }
  );

  // ============================================================================
  // 9. SUPER ADMIN LIVE FINANCIAL OVERVIEW & BUSINESS ANALYTICS (REAL NEON DATA)
  // ============================================================================
  router.get(
    '/admin/financial-overview',
    requireRoles(['super_admin']),
    async (req: AuthenticatedRequest, res) => {
      const db = getDb()!;
      const period = ['daily', 'weekly', 'monthly', 'yearly'].includes(String(req.query.period))
        ? String(req.query.period)
        : 'monthly';
      const fromParam = isDateString(req.query.from) ? String(req.query.from).trim() : null;
      const toParam = isDateString(req.query.to) ? String(req.query.to).trim() : null;
      const includeTest = req.query.includeTest === '1';

      const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : null;
      const toDate = toParam ? new Date(`${toParam}T23:59:59.999Z`) : null;
      const inRange = (d: Date | string | null | undefined) => {
        if (!d) return false;
        const dt = d instanceof Date ? d : new Date(d);
        if (fromDate && dt < fromDate) return false;
        if (toDate && dt > toDate) return false;
        return true;
      };

      const [
        allListings,
        allOffers,
        allOrders,
        allPayments,
        allCommissions,
        allReceipts,
        allPolicies,
        allViews,
        allProfiles,
        allUserRoles,
        allRoles,
        allApprovals,
        allCounties,
        providers,
        effectivePolicyNow,
        scheduledPolicy,
      ] = await Promise.all([
        db.select().from(listings),
        db.select().from(offers),
        db.select().from(orders),
        db.select().from(payments),
        db.select().from(commissions),
        db.select().from(receipts),
        db.select().from(commissionPolicies).orderBy(desc(commissionPolicies.createdAt)),
        db.select().from(analyticsEvents),
        db.select().from(profiles),
        db.select().from(userRoles).where(eq(userRoles.isActive, true)),
        db.select().from(roles),
        db.select().from(userApprovals),
        db.select().from(counties),
        getPaymentProviderReadinessStatuses(),
        getEffectiveCommissionPolicyForDate(db, new Date(), includeTest),
        getScheduledCommissionPolicy(db, new Date(), includeTest),
      ]);

      const scopedListings = allListings.filter((l) => inRange(l.createdAt));
      const scopedQuotes = allOffers.filter((q) => (includeTest || !q.isTest) && inRange(q.createdAt));
      const scopedOrders = allOrders.filter((o) => (includeTest || !o.isTest) && inRange(o.createdAt));
      const scopedPayments = allPayments.filter((p) => (includeTest || !p.isTest) && inRange(p.createdAt));
      const scopedCommissions = allCommissions.filter(
        (c) => (includeTest || !c.isTest) && inRange(c.createdAt)
      );
      const scopedViews = allViews.filter(
        (v) => v.eventType === 'listing_view' && (includeTest || !v.isTest) && inRange(v.createdAt)
      );
      const scopedReceipts = allReceipts.filter((r) => (includeTest || !r.isTest) && inRange(r.createdAt));

      const nonCancelledOrders = scopedOrders.filter((o) => o.orderStatus !== 'cancelled');
      const completedOrders = scopedOrders.filter((o) => o.orderStatus === 'completed');
      const confirmedDirectPayments = scopedPayments.filter((p) =>
        ['confirmed', 'settled'].includes(p.status)
      );
      const reportedDirectPayments = scopedPayments.filter((p) => p.status === 'reported');
      const disputedDirectPayments = scopedPayments.filter((p) => p.status === 'disputed');

      const sumNum = (arr: { amount?: string; totalValue?: string; commissionAmount?: string }[], key: 'amount' | 'totalValue' | 'commissionAmount') =>
        Number(arr.reduce((s, r) => s + (Number(r[key]) || 0), 0).toFixed(2));

      const confirmedDirectFarmerPaymentsUsd = sumNum(confirmedDirectPayments, 'amount');
      const reportedAwaitingConfirmationUsd = sumNum(reportedDirectPayments, 'amount');
      const disputedDirectPaymentsUsd = sumNum(disputedDirectPayments, 'amount');
      const totalProduceOrderVolumeUsd = sumNum(nonCancelledOrders, 'totalValue');
      const completedSalesValueUsd = sumNum(completedOrders, 'totalValue');
      const currentCommissionRatePercent = effectivePolicyNow
        ? Number(effectivePolicyNow.ratePercent)
        : 0;
      const isFreeLaunchActive = currentCommissionRatePercent === 0;

      const activeCommissions = scopedCommissions.filter((c) => c.status !== 'waived');
      const commissionEarnedUsd = sumNum(activeCommissions, 'commissionAmount');
      const commissionCollectedUsd = sumNum(
        scopedCommissions.filter((c) => c.status === 'confirmed_paid'),
        'commissionAmount'
      );
      const commissionReportedAwaitingAdminUsd = sumNum(
        scopedCommissions.filter((c) => c.status === 'payment_reported'),
        'commissionAmount'
      );
      const commissionOutstandingPayableUsd = sumNum(
        scopedCommissions.filter((c) => c.status === 'payable'),
        'commissionAmount'
      );
      const commissionNotYetDueUsd = sumNum(
        scopedCommissions.filter((c) => c.status === 'not_yet_due'),
        'commissionAmount'
      );
      const commissionWaivedUsd = sumNum(
        scopedCommissions.filter((c) => c.status === 'waived'),
        'commissionAmount'
      );
      const commissionDisputedUsd = sumNum(
        scopedCommissions.filter((c) => c.status === 'disputed'),
        'commissionAmount'
      );

      // Bucket time series cleanly
      const bucketKey = (d: Date | string) => {
        const dt = d instanceof Date ? d : new Date(d);
        const iso = dt.toISOString();
        if (period === 'daily') return iso.slice(0, 10);
        if (period === 'yearly') return iso.slice(0, 4);
        if (period === 'weekly') {
          const copy = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
          const day = copy.getUTCDay() || 7;
          copy.setUTCDate(copy.getUTCDate() - day + 1);
          return `Wk ${copy.toISOString().slice(0, 10)}`;
        }
        return iso.slice(0, 7);
      };

      const seriesMap = new Map<
        string,
        {
          label: string;
          ordersCount: number;
          confirmedDirectFarmerUsd: number;
          commissionEarnedUsd: number;
          commissionCollectedUsd: number;
        }
      >();
      const ensureBucket = (label: string) => {
        if (!seriesMap.has(label)) {
          seriesMap.set(label, {
            label,
            ordersCount: 0,
            confirmedDirectFarmerUsd: 0,
            commissionEarnedUsd: 0,
            commissionCollectedUsd: 0,
          });
        }
        return seriesMap.get(label)!;
      };

      for (const o of nonCancelledOrders) {
        ensureBucket(bucketKey(o.createdAt)).ordersCount += 1;
      }
      for (const p of confirmedDirectPayments) {
        ensureBucket(bucketKey(p.confirmedAt ?? p.createdAt)).confirmedDirectFarmerUsd +=
          Number(p.amount) || 0;
      }
      for (const c of activeCommissions) {
        const b = ensureBucket(bucketKey(c.createdAt));
        b.commissionEarnedUsd += Number(c.commissionAmount) || 0;
        if (c.status === 'confirmed_paid') {
          b.commissionCollectedUsd += Number(c.commissionAmount) || 0;
        }
      }

      const timeSeries = Array.from(seriesMap.values())
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((row) => ({
          ...row,
          confirmedDirectFarmerUsd: Number(row.confirmedDirectFarmerUsd.toFixed(2)),
          commissionEarnedUsd: Number(row.commissionEarnedUsd.toFixed(2)),
          commissionCollectedUsd: Number(row.commissionCollectedUsd.toFixed(2)),
        }));

      const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
      const countyMap = new Map(allCounties.map((c) => [c.id, c.name]));
      const listingMap = new Map(allListings.map((l) => [l.id, l]));

      // County analytics
      const countyStatsMap = new Map<
        string,
        {
          countyId: string;
          countyName: string;
          activeListingsCount: number;
          ordersCount: number;
          directFarmerVolumeUsd: number;
          commissionEarnedUsd: number;
        }
      >();
      for (const c of allCounties) {
        countyStatsMap.set(c.id, {
          countyId: c.id,
          countyName: c.name,
          activeListingsCount: allListings.filter((l) => l.countyId === c.id && l.status === 'active')
            .length,
          ordersCount: 0,
          directFarmerVolumeUsd: 0,
          commissionEarnedUsd: 0,
        });
      }
      for (const o of nonCancelledOrders) {
        const l = o.listingId ? listingMap.get(o.listingId) : null;
        const cId = l?.countyId || profileMap.get(o.sellerId)?.countyId;
        if (cId && countyStatsMap.has(cId)) {
          countyStatsMap.get(cId)!.ordersCount += 1;
        }
      }
      for (const p of confirmedDirectPayments) {
        const cId = profileMap.get(p.payeeId)?.countyId;
        if (cId && countyStatsMap.has(cId)) {
          countyStatsMap.get(cId)!.directFarmerVolumeUsd += Number(p.amount) || 0;
        }
      }
      for (const c of activeCommissions) {
        const cId = profileMap.get(c.farmerId)?.countyId;
        if (cId && countyStatsMap.has(cId)) {
          countyStatsMap.get(cId)!.commissionEarnedUsd += Number(c.commissionAmount) || 0;
        }
      }

      // Most viewed listings
      const viewCountMap = new Map<string, number>();
      for (const v of scopedViews) {
        if (v.listingId) {
          viewCountMap.set(v.listingId, (viewCountMap.get(v.listingId) ?? 0) + 1);
        }
      }
      const mostViewedListings = Array.from(viewCountMap.entries())
        .map(([listingId, views]) => {
          const l = listingMap.get(listingId);
          return {
            listingId,
            cropName: l?.cropName ?? 'Produce Lot',
            sellerName: l ? profileMap.get(l.sellerId)?.fullName ?? 'Farmer' : 'Farmer',
            countyName: l ? countyMap.get(l.countyId) ?? 'Liberia' : 'Liberia',
            views,
            status: l?.status ?? 'inactive',
          };
        })
        .sort((a, b) => b.views - a.views)
        .slice(0, 8);

      // Popular crops
      const cropMap = new Map<string, { cropName: string; ordersCount: number; volumeUsd: number; quantitySum: number }>();
      for (const o of nonCancelledOrders) {
        const key = o.productName.trim() || 'Produce';
        if (!cropMap.has(key)) {
          cropMap.set(key, { cropName: key, ordersCount: 0, volumeUsd: 0, quantitySum: 0 });
        }
        const entry = cropMap.get(key)!;
        entry.ordersCount += 1;
        entry.volumeUsd += Number(o.totalValue) || 0;
        entry.quantitySum += Number(o.quantity) || 0;
      }
      const popularCrops = Array.from(cropMap.values())
        .sort((a, b) => b.volumeUsd - a.volumeUsd)
        .slice(0, 8)
        .map((c) => ({ ...c, volumeUsd: Number(c.volumeUsd.toFixed(2)) }));

      // Farmer & Buyer activity
      const farmerAgg = new Map<string, { userId: string; name: string; countyName: string; ordersCount: number; directConfirmedUsd: number; commissionDueUsd: number }>();
      const buyerAgg = new Map<string, { userId: string; name: string; countyName: string; ordersCount: number; totalSpentUsd: number }>();

      for (const o of nonCancelledOrders) {
        const f = profileMap.get(o.sellerId);
        if (!farmerAgg.has(o.sellerId)) {
          farmerAgg.set(o.sellerId, {
            userId: o.sellerId,
            name: f?.fullName ?? 'Farmer',
            countyName: f?.countyId ? countyMap.get(f.countyId) ?? 'Liberia' : 'Liberia',
            ordersCount: 0,
            directConfirmedUsd: 0,
            commissionDueUsd: 0,
          });
        }
        farmerAgg.get(o.sellerId)!.ordersCount += 1;

        const b = profileMap.get(o.buyerId);
        if (!buyerAgg.has(o.buyerId)) {
          buyerAgg.set(o.buyerId, {
            userId: o.buyerId,
            name: b?.fullName ?? 'Buyer',
            countyName: b?.countyId ? countyMap.get(b.countyId) ?? 'Liberia' : 'Liberia',
            ordersCount: 0,
            totalSpentUsd: 0,
          });
        }
        const bRow = buyerAgg.get(o.buyerId)!;
        bRow.ordersCount += 1;
        bRow.totalSpentUsd += Number(o.totalValue) || 0;
      }
      for (const p of confirmedDirectPayments) {
        if (farmerAgg.has(p.payeeId)) {
          farmerAgg.get(p.payeeId)!.directConfirmedUsd += Number(p.amount) || 0;
        }
      }
      for (const c of activeCommissions) {
        if (farmerAgg.has(c.farmerId)) {
          farmerAgg.get(c.farmerId)!.commissionDueUsd += Number(c.commissionAmount) || 0;
        }
      }

      const roleIdToCode = new Map(allRoles.map((r) => [r.id, r.code]));
      const approvedUserIds = new Set(
        allApprovals.filter((a) => a.status === 'approved').map((a) => a.userId)
      );
      const countRole = (code: string) =>
        allUserRoles.filter(
          (ur) => roleIdToCode.get(ur.roleId) === code && approvedUserIds.has(ur.userId)
        ).length;

      res.json({
        filter: { period, from: fromParam, to: toParam },
        marketplacePerformance: {
          approvedFarmersCount: countRole('farmer'),
          approvedBuyersCount: countRole('buyer'),
          approvedTransportersCount: countRole('transporter'),
          totalListingsCount: scopedListings.length,
          activeListingsCount: allListings.filter((l) => l.status === 'active').length,
          listingViewsCount: scopedViews.length,
          quotationsSubmittedCount: scopedQuotes.filter((q) => q.status !== 'draft').length,
          quotationsAcceptedOrConvertedCount: scopedQuotes.filter((q) =>
            ['accepted', 'converted_to_order'].includes(q.status)
          ).length,
          quotationConversionRatePercent:
            scopedQuotes.length > 0
              ? Number(
                  (
                    (scopedQuotes.filter((q) => q.status === 'converted_to_order').length /
                      scopedQuotes.length) *
                    100
                  ).toFixed(1)
                )
              : 0,
          totalOrdersCount: scopedOrders.length,
          completedOrdersCount: completedOrders.length,
          completedSalesValueUsd,
          cancelledOrdersCount: scopedOrders.filter((o) => o.orderStatus === 'cancelled').length,
          disputedOrdersCount: scopedOrders.filter((o) => o.orderStatus === 'disputed').length,
          averageOrderValueUsd:
            nonCancelledOrders.length > 0
              ? Number((totalProduceOrderVolumeUsd / nonCancelledOrders.length).toFixed(2))
              : 0,
          totalReceiptsIssuedCount: scopedReceipts.length,
        },
        financialPerformance: {
          isFreeLaunchActive,
          currentCommissionRatePercent,
          otherPlatformRevenueUsd: 0,
          // Strictly separated: Direct Buyer-to-Farmer Produce Payments vs AgriBridge Commission Revenue
          directFarmerPayments: {
            grossProduceOrderValueUsd: totalProduceOrderVolumeUsd,
            completedSalesValueUsd,
            confirmedDirectPaymentsUsd: confirmedDirectFarmerPaymentsUsd,
            reportedAwaitingConfirmationUsd,
            disputedDirectPaymentsUsd,
          },
          agriBridgeCommissions: {
            commissionEarnedUsd,
            commissionCollectedUsd,
            commissionReportedAwaitingAdminUsd,
            commissionOutstandingPayableUsd,
            commissionNotYetDueUsd,
            commissionWaivedUsd,
            commissionDisputedUsd,
          },
        },
        activePolicy: effectivePolicyNow,
        scheduledPolicy,
        allPolicies: includeTest ? allPolicies : allPolicies.filter((p) => !p.isTest),
        paymentProviders: providers,
        timeSeries,
        countyBreakdown: Array.from(countyStatsMap.values()).map((c) => ({
          ...c,
          directFarmerVolumeUsd: Number(c.directFarmerVolumeUsd.toFixed(2)),
          commissionEarnedUsd: Number(c.commissionEarnedUsd.toFixed(2)),
        })),
        mostViewedListings,
        popularCrops,
        topFarmers: Array.from(farmerAgg.values())
          .sort((a, b) => b.directConfirmedUsd - a.directConfirmedUsd)
          .slice(0, 8),
        topBuyers: Array.from(buyerAgg.values())
          .sort((a, b) => b.totalSpentUsd - a.totalSpentUsd)
          .slice(0, 8),
      });
    }
  );
}
