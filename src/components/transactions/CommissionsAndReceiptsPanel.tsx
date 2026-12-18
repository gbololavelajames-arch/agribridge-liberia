import { useState } from 'react';
import {
  BadgeDollarSign,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Printer,
  Receipt,
  Upload,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  CommissionItem,
  CommissionPolicyItem,
  PaymentProviderStatusItem,
  ReceiptItem,
  UserProfile,
} from '../../types/agribridge.ts';
import { AgriBridgeLogo } from '../AgriBridgeLogo.tsx';

interface CommissionsPanelProps {
  user: UserProfile;
  commissions: CommissionItem[];
  merchantProviders: PaymentProviderStatusItem[];
  activePolicy: CommissionPolicyItem | null;
  onRefresh: () => Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
}

const COMM_STATUS_META: Record<string, { label: string; style: string }> = {
  not_yet_due: {
    label: 'Not Yet Due (In Fulfillment)',
    style: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
  },
  payable: {
    label: 'Payable to AgriBridge',
    style: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  payment_reported: {
    label: 'Payment Reported (Awaiting Admin Verification)',
    style: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  confirmed_paid: {
    label: 'Confirmed Paid',
    style: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  },
  waived: {
    label: 'Waived',
    style: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  disputed: {
    label: 'Disputed',
    style: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
};

export function CommissionsPanel({
  user,
  commissions,
  merchantProviders,
  activePolicy,
  onRefresh,
  onFeedback,
}: CommissionsPanelProps) {
  const [reportingCommId, setReportingCommId] = useState<string | null>(null);
  const [method, setMethod] = useState('Orange Money Liberia');
  const [merchantRef, setMerchantRef] = useState('');
  const [txRef, setTxRef] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [evidenceDataUrl, setEvidenceDataUrl] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      onFeedback('error', 'Evidence image must be smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEvidenceDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function submitCommissionPayment(id: string) {
    setBusyId(id);
    try {
      await apiFetch(`/api/commissions/${id}/report-payment`, {
        method: 'POST',
        body: JSON.stringify({
          merchantPaymentMethod: method,
          merchantAccountRef: merchantRef,
          transactionReference: txRef,
          paymentDate: payDate,
          notes,
          evidenceDataUrl,
        }),
      });
      setReportingCommId(null);
      setTxRef('');
      setNotes('');
      setEvidenceDataUrl(null);
      onFeedback(
        'success',
        'Commission payment reported. AgriBridge Super Admin will verify your merchant transfer and issue an official commission receipt.'
      );
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to report commission payment.');
    } finally {
      setBusyId(null);
    }
  }

  const nonZeroCommissions = commissions.filter((c) => Number(c.commissionAmount) > 0);
  const currentRate = Number(activePolicy?.ratePercent ?? 0);

  if (currentRate === 0 && nonZeroCommissions.length === 0) {
    return (
      <section className="bg-white border border-[#DCE2D8] rounded-xl p-8 text-center space-y-3">
        <BadgeDollarSign className="w-9 h-9 text-[#16834B] mx-auto" />
        <p className="text-xs font-bold uppercase tracking-wider text-[#16834B]">
          AGRIBRIDGE MARKETPLACE — CURRENTLY FREE
        </p>
        <h2 className="font-display text-xl font-bold text-[#123B2A]">
          0% Commission · $0.00 Platform Fees
        </h2>
        <p className="text-xs text-[#51635B] max-w-xl mx-auto">
          During AgriBridge Liberia&rsquo;s free-launch growth phase, no platform commissions are
          charged or deducted from farmers or buyers. Buyers pay farmers directly and you retain
          100% of every confirmed produce sale.
        </p>
      </section>
    );
  }

  const totalPayable = nonZeroCommissions
    .filter((c) => c.status === 'payable' || c.status === 'disputed')
    .reduce((sum, c) => sum + (Number(c.commissionAmount) || 0), 0);
  const totalConfirmed = nonZeroCommissions
    .filter((c) => c.status === 'confirmed_paid')
    .reduce((sum, c) => sum + (Number(c.commissionAmount) || 0), 0);

  return (
    <section className="space-y-5">
      <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#123B2A] flex items-center gap-2">
              <BadgeDollarSign className="w-5 h-5 text-[#16834B]" />
              <span>AgriBridge Platform Commissions ({nonZeroCommissions.length})</span>
            </h2>
            <p className="text-xs text-[#51635B] mt-0.5">
              Buyers pay farmers directly for produce. AgriBridge calculates and collects its
              platform commission separately through approved merchant payment channels.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="px-3.5 py-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A]">
              <span className="text-[#92400E]">Payable Balance:</span>{' '}
              <span className="font-mono font-bold text-[#92400E]">${totalPayable.toFixed(2)}</span>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0]">
              <span className="text-[#166534]">Confirmed Paid:</span>{' '}
              <span className="font-mono font-bold text-[#166534]">
                ${totalConfirmed.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Active Commission Policy & Merchant Payment Instructions */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#E6ECE3]">
          <div className="p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-1.5 text-xs">
            <p className="font-bold text-[#123B2A]">Current Commission Policy</p>
            {activePolicy ? (
              <>
                <p className="text-[#202B27]">
                  <span className="font-semibold">{activePolicy.name}:</span>{' '}
                  <span className="font-mono font-bold text-[#16834B]">
                    {Number(activePolicy.ratePercent).toFixed(2)}%
                  </span>{' '}
                  per confirmed produce order
                </p>
                <p className="text-[#51635B]">
                  Min: ${Number(activePolicy.minCommissionUsd).toFixed(2)}
                  {activePolicy.maxCommissionUsd !== null
                    ? ` · Cap: $${Number(activePolicy.maxCommissionUsd).toFixed(2)}`
                    : ' · No upper cap'}
                </p>
                {activePolicy.notes && <p className="text-[#51635B]">{activePolicy.notes}</p>}
              </>
            ) : (
              <p className="text-[#51635B]">
                AgriBridge Marketplace is Currently Free ($0.00 commission).
              </p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-1.5 text-xs">
            <p className="font-bold text-[#123B2A]">
              Approved AgriBridge Merchant Commission Channels
            </p>
            {merchantProviders.length === 0 ? (
              <p className="text-[#51635B]">
                Merchant codes will appear here once configured by Super Admin.
              </p>
            ) : (
              <div className="space-y-1.5">
                {merchantProviders.map((prov) => (
                  <div key={prov.providerCode} className="text-[#202B27]">
                    <span className="font-semibold">{prov.displayName}:</span>{' '}
                    {prov.merchantCode ? (
                      <span className="font-mono font-semibold text-[#123B2A]">
                        {prov.merchantName} ({prov.merchantCode})
                      </span>
                    ) : (
                      <span className="text-[#51635B]">{prov.readinessLabel}</span>
                    )}
                    {prov.instructions && (
                      <p className="text-[11px] text-[#51635B]">{prov.instructions}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {nonZeroCommissions.length === 0 ? (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-8 text-center space-y-2">
          <BadgeDollarSign className="w-8 h-8 text-[#16834B] mx-auto" />
          <p className="text-sm font-bold text-[#123B2A]">No commission records recorded yet</p>
          <p className="text-xs text-[#51635B]">
            Any commissions under an active fee policy appear here after payment confirmation.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {nonZeroCommissions.map((comm) => {
            const meta = COMM_STATUS_META[comm.status] ?? {
              label: comm.status.replace(/_/g, ' '),
              style: 'bg-[#F8F7F0] text-[#123B2A] border-[#DCE2D8]',
            };
            const canReport =
              (comm.farmerId === user.id || user.roleCode === 'super_admin') &&
              ['not_yet_due', 'payable', 'disputed'].includes(comm.status);

            return (
              <article
                key={comm.id}
                className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-bold text-[#16834B]">
                        {comm.commissionCode}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${meta.style}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#123B2A] mt-1">
                      Order {comm.orderCode} · {comm.productName}
                    </h3>
                    <p className="text-xs text-[#51635B] mt-0.5">
                      Gross Produce Sale: ${Number(comm.grossOrderValue).toFixed(2)} · Basis:{' '}
                      {comm.calculationBasis}
                    </p>
                  </div>

                  <div className="text-left md:text-right shrink-0">
                    <p className="text-lg font-bold font-mono tabular-nums text-[#123B2A]">
                      ${Number(comm.commissionAmount).toFixed(2)} {comm.currency}
                    </p>
                    <p className="text-[11px] text-[#51635B]">
                      Rate: {Number(comm.ratePercent).toFixed(2)}%
                    </p>
                  </div>
                </div>

                {comm.transactionReference && (
                  <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-xs text-[#1E40AF] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>Reported Transfer:</strong> {comm.merchantPaymentMethod} · Ref:{' '}
                      <span className="font-mono">{comm.transactionReference}</span> ({comm.paymentDate})
                    </span>
                    {comm.hasEvidence && (
                      <a
                        href={`/api/commissions/${comm.id}/evidence`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 underline font-semibold"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>View Proof</span>
                      </a>
                    )}
                  </div>
                )}

                {reportingCommId === comm.id && (
                  <div className="p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-3">
                    <p className="text-xs font-bold text-[#123B2A]">
                      Report Commission Transfer to AgriBridge Merchant Account
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Merchant Method
                        </label>
                        <select
                          value={method}
                          onChange={(e) => setMethod(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                        >
                          <option value="Orange Money Liberia">Orange Money Liberia</option>
                          <option value="MTN Mobile Money Liberia">MTN Mobile Money Liberia</option>
                          <option value="Bank Deposit">Bank Deposit</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Merchant Code / Receiver
                        </label>
                        <input
                          type="text"
                          placeholder="AgriBridge Merchant ID"
                          value={merchantRef}
                          onChange={(e) => setMerchantRef(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Transaction Reference
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. MOMO-COM-9914"
                          value={txRef}
                          onChange={(e) => setTxRef(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Payment Date
                        </label>
                        <input
                          type="date"
                          value={payDate}
                          onChange={(e) => setPayDate(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        placeholder="Sender phone or payment notes..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                      />
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[#DCE2D8] bg-white text-xs text-[#51635B] cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#16834B]" />
                        <span>
                          {evidenceDataUrl
                            ? 'Screenshot attached'
                            : 'Attach commission proof (optional)'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleFileSelect}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReportingCommId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] bg-white text-xs font-semibold text-[#51635B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyId === comm.id}
                        onClick={() => void submitCommissionPayment(comm.id)}
                        className="px-4 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                      >
                        Submit Commission Payment
                      </button>
                    </div>
                  </div>
                )}

                {canReport && reportingCommId !== comm.id && (
                  <div className="pt-2 border-t border-[#E6ECE3] flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setReportingCommId(comm.id);
                        const defaultProv = merchantProviders.find((p) => p.merchantCode);
                        if (defaultProv) {
                          setMethod(defaultProv.displayName);
                          setMerchantRef(defaultProv.merchantCode);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>Report Commission Payment</span>
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface ReceiptsPanelProps {
  receipts: ReceiptItem[];
  onViewReceipt: (receiptId: string) => Promise<void>;
}

export function ReceiptsPanel({ receipts, onViewReceipt }: ReceiptsPanelProps) {
  return (
    <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
      <div>
        <h2 className="font-display text-lg font-bold text-[#123B2A] flex items-center gap-2">
          <Receipt className="w-5 h-5 text-[#16834B]" />
          <span>Official Verified Receipts ({receipts.length})</span>
        </h2>
        <p className="text-xs text-[#51635B] mt-0.5">
          Only confirmed direct farmer payments, confirmed AgriBridge commission settlements, and
          completed verified orders generate official receipts.
        </p>
      </div>

      {receipts.length === 0 ? (
        <p className="text-sm text-[#51635B]">
          No official receipts issued on your account yet. Receipts appear automatically when a
          payment or commission settlement is explicitly confirmed.
        </p>
      ) : (
        <div className="divide-y divide-[#E6ECE3]">
          {receipts.map((rec) => (
            <div
              key={rec.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#16834B]">
                    {rec.receiptNumber}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md border bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]">
                    {rec.receiptType.replace(/_/g, ' ')} · {rec.verificationStatus}
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#123B2A] mt-1">{rec.description}</p>
                <p className="text-xs text-[#51635B]">
                  From: {rec.payerName} → To: {rec.payeeName} · Method: {rec.paymentMethod}
                  {rec.transactionReference ? ` · Ref: ${rec.transactionReference}` : ''} ·{' '}
                  {new Date(rec.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-base font-bold text-[#123B2A]">
                  ${Number(rec.amount).toFixed(2)} {rec.currency}
                </span>
                <button
                  type="button"
                  onClick={() => void onViewReceipt(rec.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#16834B]" />
                  <span>View / Print</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface ReceiptModalProps {
  receipt: ReceiptItem | null;
  onClose: () => void;
}

export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  if (!receipt) return null;
  const snap = receipt.snapshotJson || {};

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl bg-white border border-[#DCE2D8] rounded-2xl p-6 sm:p-8 space-y-5 print:border-0 print:rounded-none print:max-w-none">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#DCE2D8]">
          <div className="flex items-center gap-3">
            <AgriBridgeLogo size="sm" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#16834B]">
                AgriBridge Liberia · Official Transaction Record
              </p>
              <h3 className="font-display text-xl font-bold text-[#123B2A]">
                Receipt {receipt.receiptNumber}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="p-2 rounded-lg text-[#51635B] hover:bg-[#F8F7F0] cursor-pointer print:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#166534]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Verification Status:{' '}
              <strong className="uppercase">{receipt.verificationStatus}</strong> ·{' '}
              {receipt.receiptType.replace(/_/g, ' ').toUpperCase()}
            </span>
          </div>
          <span className="font-mono text-lg font-bold text-[#123B2A]">
            ${Number(receipt.amount).toFixed(2)} {receipt.currency}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-[#F8F7F0] border border-[#E6ECE3]">
            <p className="text-[#51635B]">Payer</p>
            <p className="font-bold text-[#123B2A] mt-0.5">{receipt.payerName}</p>
            {receipt.payerOrganization && (
              <p className="text-[#51635B]">{receipt.payerOrganization}</p>
            )}
          </div>
          <div className="p-3 rounded-lg bg-[#F8F7F0] border border-[#E6ECE3]">
            <p className="text-[#51635B]">Payee / Recipient</p>
            <p className="font-bold text-[#123B2A] mt-0.5">{receipt.payeeName}</p>
            {receipt.payeeOrganization && (
              <p className="text-[#51635B]">{receipt.payeeOrganization}</p>
            )}
          </div>
          <div className="p-3 rounded-lg bg-[#F8F7F0] border border-[#E6ECE3]">
            <p className="text-[#51635B]">Payment Method &amp; Reference</p>
            <p className="font-semibold text-[#123B2A] mt-0.5">{receipt.paymentMethod}</p>
            <p className="font-mono text-[#51635B]">
              {receipt.transactionReference || 'Direct Verification'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#F8F7F0] border border-[#E6ECE3]">
            <p className="text-[#51635B]">Payment &amp; Issue Date</p>
            <p className="font-semibold text-[#123B2A] mt-0.5">
              Payment Date: {receipt.paymentDate || new Date(receipt.createdAt).toLocaleDateString()}
            </p>
            <p className="font-mono text-[#51635B]">
              Issued: {new Date(receipt.createdAt).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-[#DCE2D8] text-xs space-y-1.5">
          <p className="font-bold text-[#123B2A]">Transaction Breakdown</p>
          <p className="text-[#202B27]">{receipt.description}</p>
          {Boolean(snap.orderCode) && (
            <p className="text-[#51635B]">
              Order Code: <span className="font-mono font-semibold">{String(snap.orderCode)}</span>
              {snap.productName ? ` · Product: ${String(snap.productName)}` : ''}
              {snap.quantity ? ` (${String(snap.quantity)} ${String(snap.unit || '')})` : ''}
            </p>
          )}
          {Boolean(snap.calculationBasis) && (
            <p className="text-[#51635B]">
              Commission Calculation: {String(snap.calculationBasis)}
            </p>
          )}
          {Boolean(snap.paymentModel) && (
            <p className="text-[#16834B] font-medium">Model: {String(snap.paymentModel)}</p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-[#E6ECE3] print:hidden">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#51635B] cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#0C261B] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Official Receipt</span>
          </button>
        </div>
      </div>
    </div>
  );
}
