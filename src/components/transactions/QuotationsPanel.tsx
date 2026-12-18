import { useState } from 'react';
import { CheckCircle2, FileText, Handshake, MessageSquare, ShoppingBag, XCircle } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { CommissionPolicyItem, OfferItem, UserProfile } from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

interface QuotationsPanelProps {
  user: UserProfile;
  quotations: OfferItem[];
  activePolicy: CommissionPolicyItem | null;
  onRefresh: () => Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
  onOpenMessage: (contextType: 'quotation' | 'order', contextId: string) => Promise<void>;
  onNavigateOrders?: () => void;
}

const STATUS_LABELS: Record<string, { label: string; style: string }> = {
  draft: { label: 'Draft', style: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]' },
  submitted: { label: 'Submitted', style: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' },
  pending: {
    label: 'Awaiting Farmer',
    style: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  awaiting_farmer_response: {
    label: 'Awaiting Farmer',
    style: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  counteroffer_received: {
    label: 'Counter-Offer Received',
    style: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  countered: {
    label: 'Counter-Offer Received',
    style: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  accepted: {
    label: 'Accepted — Ready for Order',
    style: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  },
  converted_to_order: {
    label: 'Converted to Order',
    style: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  rejected: { label: 'Declined', style: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]' },
  withdrawn: { label: 'Withdrawn', style: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]' },
  cancelled: { label: 'Withdrawn', style: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]' },
  expired: { label: 'Expired', style: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]' },
};

export function QuotationsPanel({
  user,
  quotations,
  activePolicy,
  onRefresh,
  onFeedback,
  onOpenMessage,
  onNavigateOrders,
}: QuotationsPanelProps) {
  const [counterQuoteId, setCounterQuoteId] = useState<string | null>(null);
  const [counterQty, setCounterQty] = useState('');
  const [counterPrice, setCounterPrice] = useState('');
  const [counterNote, setCounterNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleAction(
    id: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setBusyId(id);
    try {
      await apiFetch(`/api/quotations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setCounterQuoteId(null);
      onFeedback('success', successMsg);
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to update quotation.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleConvertToOrder(id: string) {
    setBusyId(id);
    try {
      const res = await apiFetch<{ order: { orderCode: string } }>(
        `/api/quotations/${id}/convert-to-order`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      onFeedback(
        'success',
        `Order ${res.order.orderCode} created cleanly. Proceed to direct buyer-to-farmer payment.`
      );
      await onRefresh();
      if (onNavigateOrders) onNavigateOrders();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Could not convert quotation.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="bg-white border border-[#DCE2D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-[#123B2A] flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#16834B]" />
            <span>Produce Quotations &amp; Price Negotiation</span>
          </h3>
          <p className="text-xs text-[#51635B] mt-0.5">
            Structured quotations, counter-offers, and duplicate-safe conversion into shared trade
            orders.
          </p>
        </div>

        {!activePolicy || Number(activePolicy.ratePercent) === 0 ? (
          <div className="px-3.5 py-2 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46]">
            <span className="font-bold">AgriBridge Marketplace — Currently Free:</span>{' '}
            <span className="font-mono font-bold">0% Commission</span> (100% paid directly to
            farmer)
          </div>
        ) : (
          <div className="px-3.5 py-2 rounded-lg bg-[#F8F7F0] border border-[#DCE2D8] text-xs text-[#123B2A]">
            <span className="font-semibold">Active Platform Commission:</span>{' '}
            <span className="font-mono font-bold text-[#16834B]">
              {Number(activePolicy.ratePercent).toFixed(2)}%
            </span>{' '}
            ({activePolicy.name})
          </div>
        )}
      </div>

      {quotations.length === 0 ? (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-8 text-center space-y-2">
          <Handshake className="w-8 h-8 text-[#16834B] mx-auto" />
          <p className="text-sm font-bold text-[#123B2A]">No quotations on your account yet</p>
          <p className="text-xs text-[#51635B]">
            Buyers can click &ldquo;Request a Quotation&rdquo; on any active marketplace listing to
            negotiate volume, delivery county, and pricing before converting to an order.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {quotations.map((q) => {
            const isBuyer = q.buyerId === user.id;
            const isSeller = q.sellerId === user.id;
            const statusMeta = STATUS_LABELS[q.status] ?? {
              label: q.status,
              style: 'bg-[#F8F7F0] text-[#123B2A] border-[#DCE2D8]',
            };
            const effQty = Number(q.counterQuantity ?? q.offeredQuantity) || 0;
            const effPrice = Number(q.counterPricePerUnit ?? q.offeredPricePerUnit) || 0;
            const totalUsd = effQty * effPrice;
            const isNegotiableOpen = [
              'submitted',
              'pending',
              'awaiting_farmer_response',
            ].includes(q.status);
            const hasCounter = ['counteroffer_received', 'countered'].includes(q.status);
            const isBusy = busyId === q.id;

            return (
              <article
                key={q.id}
                className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <UserAvatar
                      name={isBuyer ? q.sellerName : q.buyerName}
                      avatarUrl={isBuyer ? q.sellerAvatarUrl : q.buyerAvatarUrl}
                      size="sm"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#16834B]">
                          {q.referenceCode || `QT-${q.id.slice(0, 6).toUpperCase()}`}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${statusMeta.style}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-[#123B2A] mt-1">
                        {q.cropName} — {effQty.toLocaleString()} {q.unit} @ ${effPrice.toFixed(2)}/
                        {q.unit}
                      </h4>
                      <p className="text-xs text-[#51635B] mt-0.5">
                        {isBuyer ? `Farmer: ${q.sellerName}` : `Buyer: ${q.buyerName}`}
                        {q.deliveryCountyName ? ` · Delivery: ${q.deliveryCountyName}` : ''}
                        {q.deliveryDistrictName ? `, ${q.deliveryDistrictName}` : ''}
                        {q.deliveryAddress ? ` (${q.deliveryAddress})` : ''}
                        {q.preferredDeliveryDate ? ` · Target: ${q.preferredDeliveryDate}` : ''}
                        {q.expiresAt ? ` · Valid thru: ${q.expiresAt}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-left md:text-right shrink-0">
                    <p className="text-lg font-bold font-mono tabular-nums text-[#123B2A]">
                      ${totalUsd.toFixed(2)} USD
                    </p>
                    <p className="text-[11px] text-[#51635B]">
                      Listing ask: ${Number(q.askingPricePerUnit).toFixed(2)}/{q.unit}
                    </p>
                  </div>
                </div>

                {/* Farmer Payout Transparency Box before acceptance */}
                {isSeller && !['rejected', 'withdrawn', 'cancelled', 'expired'].includes(q.status) && (
                  (q.estimatedCommissionUsd ?? 0) > 0 ? (
                    <div className="p-3 rounded-lg bg-[#F8F7F0] border border-[#E6ECE3] text-xs text-[#202B27] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <span className="font-semibold text-[#123B2A]">
                          Farmer Commission Preview:
                        </span>{' '}
                        {q.commissionBasisPreview || 'Configured upon payment confirmation'}
                      </div>
                      <div className="font-mono font-semibold text-[#123B2A] whitespace-nowrap">
                        Est. Fee: ${(q.estimatedCommissionUsd ?? 0).toFixed(2)} · Net: $
                        {(q.estimatedNetAfterCommissionUsd ?? totalUsd).toFixed(2)}
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#166534] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <span>
                        <strong>Direct Farmer Payment (0% Marketplace Fee):</strong> Buyers pay
                        farmers directly with zero AgriBridge commission deducted.
                      </span>
                      <span className="font-mono font-bold whitespace-nowrap">
                        100% Farmer Payout: ${totalUsd.toFixed(2)}
                      </span>
                    </div>
                  )
                )}

                {q.message && (
                  <p className="text-xs text-[#202B27] bg-[#FAFBF9] border border-[#E6ECE3] rounded-lg px-3.5 py-2">
                    <span className="font-semibold">Buyer Note:</span> {q.message}
                  </p>
                )}

                {q.sellerResponse && (
                  <p className="text-xs text-[#202B27] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg px-3.5 py-2">
                    <span className="font-semibold">Farmer Response:</span> {q.sellerResponse}
                  </p>
                )}

                {/* Counter-offer inline form for farmer */}
                {counterQuoteId === q.id && (
                  <div className="p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-3">
                    <p className="text-xs font-bold text-[#123B2A]">
                      Submit Counter-Offer to {q.buyerName}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Counter Quantity ({q.unit})
                        </label>
                        <input
                          type="number"
                          min="1"
                          step="any"
                          value={counterQty}
                          onChange={(e) => setCounterQty(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Counter Price ($/{q.unit})
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={counterPrice}
                          onChange={(e) => setCounterPrice(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Message to Buyer
                        </label>
                        <input
                          type="text"
                          placeholder="Reason / terms..."
                          value={counterNote}
                          onChange={(e) => setCounterNote(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => setCounterQuoteId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] bg-white text-xs font-semibold text-[#51635B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(
                            q.id,
                            {
                              action: 'counter',
                              counterQuantity: Number(counterQty),
                              counterPricePerUnit: Number(counterPrice),
                              sellerResponse: counterNote,
                            },
                            'Counter-offer sent to buyer.'
                          )
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Send Counter-Offer
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6ECE3]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onOpenMessage('quotation', q.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#16834B]" />
                      <span>Message {isBuyer ? 'Farmer' : 'Buyer'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Buyer Draft Submit */}
                    {isBuyer && q.status === 'draft' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(
                            q.id,
                            { action: 'submit', submitNow: true },
                            'Draft quotation submitted to farmer.'
                          )
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                      >
                        Submit Draft Now
                      </button>
                    )}

                    {/* Buyer Withdraw */}
                    {isBuyer && (q.status === 'draft' || isNegotiableOpen || hasCounter) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleAction(
                            q.id,
                            { action: 'withdraw' },
                            'Quotation withdrawn.'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#51635B] hover:bg-[#F8F7F0] cursor-pointer"
                      >
                        Withdraw
                      </button>
                    )}

                    {/* Farmer Actions on Incoming Quotation */}
                    {isSeller && isNegotiableOpen && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setCounterQuoteId(q.id);
                            setCounterQty(String(q.offeredQuantity));
                            setCounterPrice(Number(q.offeredPricePerUnit).toFixed(2));
                            setCounterNote('');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                        >
                          Counter-Offer
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleAction(
                              q.id,
                              { action: 'reject' },
                              'Quotation declined.'
                            )
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#FECACA] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleAction(
                              q.id,
                              { action: 'accept' },
                              'Quotation accepted! Ready to convert to an order.'
                            )
                          }
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Accept Quotation</span>
                        </button>
                      </>
                    )}

                    {/* Buyer Actions on Farmer Counter-Offer */}
                    {isBuyer && hasCounter && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleAction(
                              q.id,
                              { action: 'reject_counter' },
                              'Counter-offer declined.'
                            )
                          }
                          className="px-3 py-1.5 rounded-lg border border-[#FECACA] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          Decline Counter
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleAction(
                              q.id,
                              { action: 'accept_counter' },
                              'Counter-offer accepted! Ready to convert to order.'
                            )
                          }
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Accept Counter-Offer</span>
                        </button>
                      </>
                    )}

                    {/* Convert Accepted Quotation to Shared Order */}
                    {q.status === 'accepted' && !q.convertedOrderId && (isBuyer || isSeller) && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConvertToOrder(q.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#0D2B1F] cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Convert to Order</span>
                      </button>
                    )}

                    {q.status === 'converted_to_order' && onNavigateOrders && (
                      <button
                        type="button"
                        onClick={onNavigateOrders}
                        className="px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#065F46] cursor-pointer"
                      >
                        Open Linked Order →
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
