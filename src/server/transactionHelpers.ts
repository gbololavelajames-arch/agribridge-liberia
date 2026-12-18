import crypto from 'crypto';
import { and, asc, desc, eq, gt, lte } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import {
  auditLogs,
  commissionPolicies,
  notifications,
  receipts,
  roles,
  userRoles,
} from '../db/schema.ts';

type DbLike = NonNullable<ReturnType<typeof getDb>>;
type TxLike = Parameters<Parameters<DbLike['transaction']>[0]>[0] | DbLike;

export interface NotificationLinkPayload {
  userId: string;
  title: string;
  body: string;
  category: string;
  linkType?: 'listing' | 'quotation' | 'order' | 'payment' | 'commission' | 'receipt' | 'message' | 'admin' | '';
  linkId?: string;
  linkSection?: string;
  dedupeKey?: string | null;
}

export async function logTxAudit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  metadata: Record<string, unknown>,
  dbOrTx?: TxLike
): Promise<void> {
  const target = dbOrTx ?? getDb();
  if (!target) return;
  try {
    await target.insert(auditLogs).values({
      actorId,
      action,
      targetType,
      targetId,
      metadata,
    });
  } catch (err) {
    console.error('[TransactionAudit] Write failed:', err instanceof Error ? err.message : err);
  }
}

export async function createLinkedNotification(
  payload: NotificationLinkPayload,
  dbOrTx?: TxLike
): Promise<void> {
  const target = dbOrTx ?? getDb();
  if (!target) return;
  try {
    await target
      .insert(notifications)
      .values({
        userId: payload.userId,
        title: payload.title,
        body: payload.body,
        category: payload.category || 'system',
        linkType: payload.linkType || '',
        linkId: payload.linkId || '',
        linkSection: payload.linkSection || '',
        dedupeKey: payload.dedupeKey ? payload.dedupeKey : null,
      })
      .onConflictDoNothing();
  } catch (err) {
    console.error('[Notification] Insert failed:', err instanceof Error ? err.message : err);
  }
}

export async function notifySuperAdmins(
  payload: Omit<NotificationLinkPayload, 'userId' | 'dedupeKey'> & { dedupePrefix?: string },
  dbOrTx?: TxLike
): Promise<void> {
  const target = dbOrTx ?? getDb();
  if (!target) return;
  try {
    const adminRows = await target
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(roles.code, 'super_admin'), eq(userRoles.isActive, true)));

    for (const row of adminRows) {
      await createLinkedNotification(
        {
          userId: row.userId,
          title: payload.title,
          body: payload.body,
          category: payload.category,
          linkType: payload.linkType,
          linkId: payload.linkId,
          linkSection: payload.linkSection,
          dedupeKey: payload.dedupePrefix ? `${payload.dedupePrefix}:${row.userId}` : null,
        },
        target
      );
    }
  } catch (err) {
    console.error('[NotifySuperAdmins] Failed:', err instanceof Error ? err.message : err);
  }
}

export function generateCode(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

export interface ComputedCommission {
  policyId: string | null;
  policyName: string;
  ratePercent: number;
  commissionAmount: number;
  grossOrderValue: number;
  calculationBasis: string;
  policyActive: boolean;
}

export async function getEffectiveCommissionPolicyForDate(
  dbOrTx?: TxLike,
  referenceDate: Date = new Date(),
  includeTest = false
) {
  const target = dbOrTx ?? getDb();
  if (!target) return null;

  const conditions = [
    eq(commissionPolicies.isActive, true),
    lte(commissionPolicies.effectiveFrom, referenceDate),
  ];
  if (!includeTest) {
    conditions.push(eq(commissionPolicies.isTest, false));
  }

  const [policy] = await target
    .select()
    .from(commissionPolicies)
    .where(and(...conditions))
    .orderBy(
      ...(includeTest ? [desc(commissionPolicies.isTest)] : []),
      desc(commissionPolicies.effectiveFrom),
      desc(commissionPolicies.createdAt)
    )
    .limit(1);
  return policy ?? null;
}

export async function getScheduledCommissionPolicy(
  dbOrTx?: TxLike,
  referenceDate: Date = new Date(),
  includeTest = false
) {
  const target = dbOrTx ?? getDb();
  if (!target) return null;

  const conditions = [
    eq(commissionPolicies.isActive, true),
    gt(commissionPolicies.effectiveFrom, referenceDate),
  ];
  if (!includeTest) {
    conditions.push(eq(commissionPolicies.isTest, false));
  }

  const [policy] = await target
    .select()
    .from(commissionPolicies)
    .where(and(...conditions))
    .orderBy(asc(commissionPolicies.effectiveFrom), desc(commissionPolicies.createdAt))
    .limit(1);
  return policy ?? null;
}

export async function getActiveCommissionPolicy(dbOrTx?: TxLike, includeTest = false) {
  return getEffectiveCommissionPolicyForDate(dbOrTx, new Date(), includeTest);
}

export function computeCommissionFromPolicy(
  grossOrderValue: number,
  policy: typeof commissionPolicies.$inferSelect | null,
  transactionType = 'produce_sale',
  transactionDate?: Date
): ComputedCommission {
  const safeGross = Math.max(0, Number(grossOrderValue) || 0);
  if (!policy) {
    return {
      policyId: null,
      policyName: 'AgriBridge Free-Launch Policy (0%)',
      ratePercent: 0,
      commissionAmount: 0,
      grossOrderValue: Number(safeGross.toFixed(2)),
      calculationBasis: 'Marketplace currently free (0% commission — $0.00 platform fee).',
      policyActive: false,
    };
  }

  // Strict non-retroactivity guard: never apply a policy whose effective date is after the transaction date
  if (transactionDate && policy.effectiveFrom) {
    const effTime = new Date(policy.effectiveFrom).getTime();
    const txTime = transactionDate.getTime();
    if (!Number.isNaN(effTime) && !Number.isNaN(txTime) && effTime > txTime) {
      return {
        policyId: policy.id,
        policyName: policy.name,
        ratePercent: 0,
        commissionAmount: 0,
        grossOrderValue: Number(safeGross.toFixed(2)),
        calculationBasis: `Order precedes "${policy.name}" effective date (${new Date(policy.effectiveFrom).toISOString().slice(0, 10)}) — non-retroactive $0.00.`,
        policyActive: true,
      };
    }
  }

  const applicableTypes = Array.isArray(policy.applicableTransactionTypes)
    ? (policy.applicableTransactionTypes as string[])
    : ['produce_sale'];

  if (applicableTypes.length > 0 && !applicableTypes.includes(transactionType)) {
    return {
      policyId: policy.id,
      policyName: policy.name,
      ratePercent: 0,
      commissionAmount: 0,
      grossOrderValue: Number(safeGross.toFixed(2)),
      calculationBasis: `Policy "${policy.name}" does not apply to ${transactionType}.`,
      policyActive: true,
    };
  }

  const ratePercent = Math.max(0, Number(policy.ratePercent) || 0);
  if (ratePercent === 0) {
    return {
      policyId: policy.id,
      policyName: policy.name,
      ratePercent: 0,
      commissionAmount: 0,
      grossOrderValue: Number(safeGross.toFixed(2)),
      calculationBasis: `0.00% under "${policy.name}" (AgriBridge Marketplace Currently Free — $0.00 commission).`,
      policyActive: true,
    };
  }

  const minUsd = Math.max(0, Number(policy.minCommissionUsd) || 0);
  const maxUsd =
    policy.maxCommissionUsd !== null && policy.maxCommissionUsd !== undefined
      ? Number(policy.maxCommissionUsd)
      : null;

  const raw = (safeGross * ratePercent) / 100;
  let finalAmount = raw;
  let adjustmentNote = '';

  if (minUsd > 0 && raw > 0 && raw < minUsd) {
    finalAmount = minUsd;
    adjustmentNote = ` (minimum $${minUsd.toFixed(2)} applied)`;
  }
  if (maxUsd !== null && maxUsd > 0 && finalAmount > maxUsd) {
    finalAmount = maxUsd;
    adjustmentNote = ` (maximum cap $${maxUsd.toFixed(2)} applied)`;
  }

  const rounded = Number(finalAmount.toFixed(2));
  return {
    policyId: policy.id,
    policyName: policy.name,
    ratePercent: Number(ratePercent.toFixed(2)),
    commissionAmount: rounded,
    grossOrderValue: Number(safeGross.toFixed(2)),
    calculationBasis: `${ratePercent.toFixed(2)}% of $${safeGross.toFixed(2)} under "${policy.name}"${adjustmentNote}`,
    policyActive: true,
  };
}

export interface OrderHistoryEntry {
  status: string;
  actorId: string | null;
  actorName: string;
  note: string;
  at: string;
}

export function appendOrderHistory(
  existing: unknown,
  entry: Omit<OrderHistoryEntry, 'at'> & { at?: string }
): OrderHistoryEntry[] {
  const list = Array.isArray(existing) ? ([...existing] as OrderHistoryEntry[]) : [];
  list.push({
    status: entry.status,
    actorId: entry.actorId,
    actorName: entry.actorName,
    note: entry.note,
    at: entry.at ?? new Date().toISOString(),
  });
  return list;
}

export async function issueOfficialReceipt(
  tx: TxLike,
  params: {
    receiptType: 'direct_payment' | 'commission_payment' | 'completed_order';
    orderId?: string | null;
    paymentId?: string | null;
    commissionId?: string | null;
    payerId: string;
    payeeId: string;
    amount: string | number;
    currency?: string;
    paymentMethod: string;
    transactionReference?: string;
    paymentDate?: string;
    verificationStatus: 'confirmed' | 'completed';
    description: string;
    snapshotJson: Record<string, unknown>;
    issuedById: string | null;
    isTest?: boolean;
  }
) {
  // Prevent duplicate receipt of same type for the same order/payment/commission
  if (params.receiptType === 'direct_payment' && params.paymentId) {
    const [existing] = await tx
      .select()
      .from(receipts)
      .where(
        and(eq(receipts.receiptType, 'direct_payment'), eq(receipts.paymentId, params.paymentId))
      )
      .limit(1);
    if (existing) return existing;
  }
  if (params.receiptType === 'commission_payment' && params.commissionId) {
    const [existing] = await tx
      .select()
      .from(receipts)
      .where(
        and(
          eq(receipts.receiptType, 'commission_payment'),
          eq(receipts.commissionId, params.commissionId)
        )
      )
      .limit(1);
    if (existing) return existing;
  }
  if (params.receiptType === 'completed_order' && params.orderId) {
    const [existing] = await tx
      .select()
      .from(receipts)
      .where(and(eq(receipts.receiptType, 'completed_order'), eq(receipts.orderId, params.orderId)))
      .limit(1);
    if (existing) return existing;
  }

  const [created] = await tx
    .insert(receipts)
    .values({
      receiptNumber: generateCode('RCP'),
      receiptType: params.receiptType,
      orderId: params.orderId ?? null,
      paymentId: params.paymentId ?? null,
      commissionId: params.commissionId ?? null,
      payerId: params.payerId,
      payeeId: params.payeeId,
      amount: Number(params.amount).toFixed(2),
      currency: params.currency || 'USD',
      paymentMethod: params.paymentMethod,
      transactionReference: params.transactionReference || '',
      paymentDate: params.paymentDate || new Date().toISOString().slice(0, 10),
      verificationStatus: params.verificationStatus,
      description: params.description,
      snapshotJson: params.snapshotJson,
      issuedById: params.issuedById,
      isTest: Boolean(params.isTest),
    })
    .returning();

  return created;
}
