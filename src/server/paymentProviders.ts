import { asc } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { paymentProviderConfigs } from '../db/schema.ts';

export type PaymentProviderCode = 'orange_money_liberia' | 'mtn_momo_liberia';
export type PaymentProviderMode = 'disabled' | 'sandbox_ready' | 'manual_merchant';

export interface PaymentProviderDisplayStatus {
  providerCode: PaymentProviderCode;
  displayName: string;
  isEnabled: boolean;
  mode: PaymentProviderMode;
  merchantName: string;
  merchantCode: string;
  instructions: string;
  supportsDirectTransfer: boolean;
  supportsApiSettlement: boolean;
  envCredentialsConfigured: boolean;
  readinessLabel: string;
  updatedAt: string | null;
}

export interface PaymentProviderAdapter {
  readonly code: PaymentProviderCode;
  readonly displayName: string;
  readonly envFlagName: string;
  isApiConfigured(): boolean;
  buildStatus(row?: typeof paymentProviderConfigs.$inferSelect): PaymentProviderDisplayStatus;
}

function makeAdapter(
  code: PaymentProviderCode,
  displayName: string,
  envFlagName: string
): PaymentProviderAdapter {
  return {
    code,
    displayName,
    envFlagName,
    isApiConfigured() {
      const val = process.env[envFlagName];
      return Boolean(val && val.trim().length > 0);
    },
    buildStatus(row) {
      const mode = (row?.mode as PaymentProviderMode) || 'disabled';
      const isEnabled = Boolean(row?.isEnabled);
      const merchantCode = (row?.merchantCode || '').trim();
      const apiConfigured = this.isApiConfigured();

      let readinessLabel = 'Disabled — Awaiting Official Credentials';
      if (isEnabled && mode === 'manual_merchant') {
        readinessLabel = merchantCode
          ? 'Manual Merchant Transfer Instructions Active'
          : 'Manual Merchant Mode (Merchant Code Pending)';
      } else if (isEnabled && mode === 'sandbox_ready') {
        readinessLabel = apiConfigured
          ? 'Sandbox Credentials Configured (Awaiting Activation)'
          : 'Sandbox Adapter Ready — No Live Credentials Loaded';
      }

      return {
        providerCode: code,
        displayName: row?.displayName || displayName,
        isEnabled,
        mode,
        merchantName: row?.merchantName || 'AgriBridge Liberia',
        merchantCode,
        instructions: row?.instructions || '',
        supportsDirectTransfer: true,
        // Live gateway settlement remains disabled until official Liberia telecom API credentials are provisioned.
        supportsApiSettlement: false,
        envCredentialsConfigured: apiConfigured,
        readinessLabel,
        updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
      };
    },
  };
}

export const PAYMENT_PROVIDER_ADAPTERS: Record<PaymentProviderCode, PaymentProviderAdapter> = {
  orange_money_liberia: makeAdapter(
    'orange_money_liberia',
    'Orange Money Liberia',
    'ORANGE_MONEY_LIBERIA_API_KEY'
  ),
  mtn_momo_liberia: makeAdapter(
    'mtn_momo_liberia',
    'MTN Mobile Money Liberia',
    'MTN_MOMO_LIBERIA_API_KEY'
  ),
};

export async function getPaymentProviderReadinessStatuses(): Promise<PaymentProviderDisplayStatus[]> {
  const db = getDb();
  const rows = db
    ? await db
        .select()
        .from(paymentProviderConfigs)
        .orderBy(asc(paymentProviderConfigs.providerCode))
    : [];

  const rowMap = new Map(rows.map((r) => [r.providerCode as PaymentProviderCode, r]));
  const orderedCodes: PaymentProviderCode[] = ['orange_money_liberia', 'mtn_momo_liberia'];

  return orderedCodes.map((code) => {
    const adapter = PAYMENT_PROVIDER_ADAPTERS[code];
    return adapter.buildStatus(rowMap.get(code));
  });
}
