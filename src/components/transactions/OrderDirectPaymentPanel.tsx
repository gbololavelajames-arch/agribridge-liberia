import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  MessageSquare,
  Printer,
  ShoppingBag,
  Upload,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { OrderItem, UserProfile } from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

interface OrderDirectPaymentPanelProps {
  user: UserProfile;
  orders: OrderItem[];
  onRefresh: () => Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
  onOpenMessage: (contextType: 'order', contextId: string) => Promise<void>;
  onViewReceipt: (receiptId: string) => Promise<void>;
  onRequestTransportForOrder?: (order: OrderItem) => void;
}

const ORDER_STATUS_META: Record<string, { label: string; badge: string }> = {
  awaiting_payment: {
    label: 'Awaiting Direct Payment',
    badge: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  payment_reported: {
    label: 'Payment Reported (Awaiting Farmer Confirmation)',
    badge: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  payment_confirmed: {
    label: 'Direct Payment Confirmed',
    badge: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  },
  confirmed: {
    label: 'Confirmed',
    badge: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  },
  preparing: {
    label: 'Preparing Harvest',
    badge: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  processing: {
    label: 'Processing / Packing',
    badge: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  awaiting_pickup: {
    label: 'Awaiting Pickup',
    badge: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  dispatched: {
    label: 'In Transit',
    badge: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  in_transit: {
    label: 'In Transit',
    badge: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  delivered: {
    label: 'Delivered',
    badge: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]',
  },
  completed: {
    label: 'Completed & Verified',
    badge: 'bg-[#123B2A] text-white border-[#123B2A]',
  },
  disputed: {
    label: 'Disputed',
    badge: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
  cancelled: {
    label: 'Cancelled',
    badge: 'bg-[#F3F4F6] text-[#4B5563] border-[#E5E7EB]',
  },
};

export function OrderDirectPaymentPanel({
  user,
  orders,
  onRefresh,
  onFeedback,
  onOpenMessage,
  onViewReceipt,
  onRequestTransportForOrder,
}: OrderDirectPaymentPanelProps) {
  const [reportingOrderId, setReportingOrderId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Orange Money Liberia');
  const [payRef, setPayRef] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');
  const [payEvidenceUrl, setPayEvidenceUrl] = useState<string | null>(null);

  const [disputingOrderId, setDisputingOrderId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  function handleEvidenceSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      onFeedback('error', 'Evidence image must be smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPayEvidenceUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function submitDirectPaymentReport(orderId: string) {
    setBusyId(orderId);
    try {
      await apiFetch(`/api/orders/${orderId}/report-payment`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payAmount),
          method: payMethod,
          transactionReference: payRef,
          paymentDate: payDate,
          notes: payNotes,
          evidenceDataUrl: payEvidenceUrl,
        }),
      });
      setReportingOrderId(null);
      setPayRef('');
      setPayNotes('');
      setPayEvidenceUrl(null);
      onFeedback(
        'success',
        'Direct payment details reported. Awaiting explicit confirmation from the receiving farmer.'
      );
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to report payment.');
    } finally {
      setBusyId(null);
    }
  }

  async function submitPaymentDecision(
    orderId: string,
    decision: 'confirm' | 'dispute',
    reason?: string
  ) {
    setBusyId(orderId);
    try {
      const confirmRes = await apiFetch<{ commission?: { commissionAmount?: string | number } | null }>(
        `/api/orders/${orderId}/confirm-payment`,
        {
          method: 'POST',
          body: JSON.stringify({ decision, reason }),
        }
      );
      setDisputingOrderId(null);
      setDisputeReason('');
      const hasFee = Number(confirmRes.commission?.commissionAmount ?? 0) > 0;
      onFeedback(
        'success',
        decision === 'confirm'
          ? hasFee
            ? 'Direct payment confirmed! Official receipt issued and commission ledger recorded.'
            : 'Direct payment confirmed! Official receipt issued (0% free-launch marketplace fee).'
          : 'Payment disputed and flagged for resolution.'
      );
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to update payment status.');
    } finally {
      setBusyId(null);
    }
  }

  async function transitionOrder(orderId: string, nextStatus: string, note?: string) {
    setBusyId(orderId);
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ orderStatus: nextStatus, note }),
      });
      onFeedback('success', `Order moved to ${nextStatus.replace(/_/g, ' ')}.`);
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to transition order.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
        <h3 className="font-display text-lg font-bold text-[#123B2A] flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-[#16834B]" />
          <span>Shared Trade Orders &amp; Direct Farmer Payments</span>
        </h3>
        <p className="text-xs text-[#51635B] mt-0.5">
          Buyers pay farmers directly via Orange Money Liberia or MTN Mobile Money Liberia. Farmers
          explicitly verify receipt before order fulfillment and completion.
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-8 text-center space-y-2">
          <ShoppingBag className="w-8 h-8 text-[#16834B] mx-auto" />
          <p className="text-sm font-bold text-[#123B2A]">No produce orders recorded yet</p>
          <p className="text-xs text-[#51635B]">
            Accepted quotations converted to orders or direct marketplace orders appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const isBuyer = order.buyerId === user.id;
            const isSeller = order.sellerId === user.id;
            const meta = ORDER_STATUS_META[order.orderStatus] ?? {
              label: order.orderStatus.replace(/_/g, ' '),
              badge: 'bg-[#F8F7F0] text-[#123B2A] border-[#DCE2D8]',
            };
            const payConfirmed =
              order.paymentStatus === 'confirmed' || order.paymentStatus === 'settled';
            const payReported = order.paymentStatus === 'reported';
            const payDisputed = order.paymentStatus === 'disputed';
            const isBusy = busyId === order.id;

            return (
              <article
                key={order.id}
                className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-4"
              >
                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <UserAvatar
                      name={isBuyer ? order.sellerName : order.buyerName}
                      avatarUrl={isBuyer ? order.sellerAvatarUrl : order.buyerAvatarUrl}
                      size="sm"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#16834B]">
                          {order.orderCode}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${meta.badge}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <h4 className="text-base font-bold text-[#123B2A] mt-1">
                        {order.productName} — {Number(order.quantity).toLocaleString()} {order.unit}{' '}
                        @ ${Number(order.agreedPricePerUnit).toFixed(2)}/{order.unit}
                      </h4>
                      <p className="text-xs text-[#51635B] mt-0.5">
                        {isBuyer ? `Farmer: ${order.sellerName}` : `Buyer: ${order.buyerName}`} ·
                        Delivery: {order.deliveryLocation}
                        {order.agreedDeliveryDate ? ` · Target: ${order.agreedDeliveryDate}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-left md:text-right shrink-0">
                    <p className="text-lg font-bold font-mono tabular-nums text-[#123B2A]">
                      ${Number(order.totalValue).toFixed(2)} {order.currency}
                    </p>
                    <p className="text-[11px] font-semibold text-[#51635B]">
                      Payment:{' '}
                      <span
                        className={
                          payConfirmed
                            ? 'text-[#16834B]'
                            : payDisputed
                              ? 'text-[#991B1B]'
                              : payReported
                                ? 'text-[#1E40AF]'
                                : 'text-[#D97706]'
                        }
                      >
                        {order.paymentStatus.replace(/_/g, ' ')}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Direct Farmer Mobile Money Payout Instructions */}
                {order.sellerMomo && order.orderStatus !== 'cancelled' && (
                  <div className="p-3.5 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-1">
                    <p className="text-xs font-bold text-[#123B2A] flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-[#16834B]" />
                      <span>Direct Farmer Payout Destination</span>
                    </p>
                    {order.sellerMomo.provider && order.sellerMomo.number ? (
                      <div className="text-xs text-[#202B27] flex flex-wrap items-center gap-x-4 gap-y-1">
                        <span>
                          <strong>Provider:</strong> {order.sellerMomo.provider}
                        </span>
                        <span className="font-mono">
                          <strong>Number:</strong> {order.sellerMomo.number}
                        </span>
                        <span>
                          <strong>Account Name:</strong> {order.sellerMomo.accountName}
                        </span>
                        {order.sellerMomo.instructions && (
                          <span className="text-[#51635B]">({order.sellerMomo.instructions})</span>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-[#92400E]">
                        Farmer has not added Mobile Money payout details in Profile Settings yet.
                        Message farmer before sending payment.
                      </p>
                    )}
                  </div>
                )}

                {/* Reported / Confirmed Payment Detail */}
                {order.paymentDetail &&
                  order.paymentDetail.status !== 'not_reported' &&
                  order.paymentDetail.status !== 'pending' && (
                    <div
                      className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                        payConfirmed
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                          : payDisputed
                            ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                            : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E40AF]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          Reported Direct Payment: ${Number(order.paymentDetail.amount).toFixed(2)}{' '}
                          via {order.paymentDetail.method}
                        </span>
                        <span className="font-mono">
                          Ref: {order.paymentDetail.transactionReference} ·{' '}
                          {order.paymentDetail.paymentDate}
                        </span>
                      </div>
                      {order.paymentDetail.notes && <p>Note: {order.paymentDetail.notes}</p>}
                      {order.paymentDetail.disputedReason && (
                        <p className="font-semibold">
                          Dispute Reason: {order.paymentDetail.disputedReason}
                        </p>
                      )}
                      {order.paymentDetail.hasEvidence && (
                        <a
                          href={`/api/payments/${order.paymentDetail.id}/evidence`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 underline font-semibold"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>View Uploaded Payment Evidence</span>
                        </a>
                      )}
                    </div>
                  )}

                {/* Commission Ledger Summary (Only displayed when an active >$0.00 commission exists) */}
                {order.commissionDetail &&
                  Number(order.commissionDetail.commissionAmount) > 0 &&
                  (isSeller || user.roleCode === 'super_admin') && (
                    <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong>AgriBridge Commission ({order.commissionDetail.commissionCode}):</strong>{' '}
                        {order.commissionDetail.calculationBasis}
                      </span>
                      <span className="font-mono font-bold">
                        ${Number(order.commissionDetail.commissionAmount).toFixed(2)} (
                        {order.commissionDetail.status.replace(/_/g, ' ')})
                      </span>
                    </div>
                  )}

                {/* Buyer Report Direct Payment Form */}
                {reportingOrderId === order.id && (
                  <div className="p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-3">
                    <p className="text-xs font-bold text-[#123B2A]">
                      Report Direct Payment Sent to {order.sellerName}
                    </p>
                    <p className="text-[11px] text-[#51635B]">
                      Reporting marks payment as <strong>Awaiting Farmer Confirmation</strong>.
                      Payment is only verified once the farmer confirms receipt. Never share any PIN.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Payment Channel
                        </label>
                        <select
                          value={payMethod}
                          onChange={(e) => setPayMethod(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                        >
                          <option value="Orange Money Liberia">Orange Money Liberia</option>
                          <option value="MTN Mobile Money Liberia">MTN Mobile Money Liberia</option>
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Direct Cash on Delivery">Direct Cash on Delivery</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Amount Paid (USD)
                        </label>
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#DCE2D8] bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#51635B] mb-1">
                          Transaction Reference
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. OM-2026-88412"
                          value={payRef}
                          onChange={(e) => setPayRef(e.target.value)}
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
                        placeholder="Optional payer note / phone used..."
                        value={payNotes}
                        onChange={(e) => setPayNotes(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                      />
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-[#DCE2D8] bg-white text-xs text-[#51635B] cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#16834B]" />
                        <span>
                          {payEvidenceUrl ? 'Screenshot attached' : 'Attach receipt screenshot (optional)'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleEvidenceSelect}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReportingOrderId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] bg-white text-xs font-semibold text-[#51635B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void submitDirectPaymentReport(order.id)}
                        className="px-4 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                      >
                        Submit Payment Report
                      </button>
                    </div>
                  </div>
                )}

                {/* Dispute Form */}
                {disputingOrderId === order.id && (
                  <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] space-y-2">
                    <label className="block text-xs font-bold text-[#991B1B]">
                      Reason for Payment / Order Dispute
                    </label>
                    <input
                      type="text"
                      placeholder="Explain why receipt cannot be confirmed or issue with delivery..."
                      value={disputeReason}
                      onChange={(e) => setDisputeReason(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-[#FECACA] bg-white"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setDisputingOrderId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] bg-white text-xs font-semibold text-[#51635B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          isSeller && payReported
                            ? void submitPaymentDecision(order.id, 'dispute', disputeReason)
                            : void transitionOrder(order.id, 'disputed', disputeReason)
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                      >
                        Submit Dispute
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E6ECE3]">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onOpenMessage('order', order.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-[#16834B]" />
                      <span>Message {isBuyer ? 'Farmer' : 'Buyer'}</span>
                    </button>

                    {order.receipts &&
                      order.receipts.map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => void onViewReceipt(rec.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#16834B]" />
                          <span>Receipt {rec.receiptNumber}</span>
                        </button>
                      ))}

                    {onRequestTransportForOrder &&
                      isSeller &&
                      payConfirmed &&
                      !['cancelled', 'completed'].includes(order.orderStatus) && (
                        <button
                          type="button"
                          onClick={() => onRequestTransportForOrder(order)}
                          className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                        >
                          Book Transport
                        </button>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Buyer Report Payment */}
                    {isBuyer &&
                      !payConfirmed &&
                      order.orderStatus !== 'cancelled' &&
                      reportingOrderId !== order.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setReportingOrderId(order.id);
                            setPayAmount(Number(order.totalValue).toFixed(2));
                            if (order.sellerMomo?.provider) {
                              setPayMethod(order.sellerMomo.provider);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>{payReported ? 'Update Payment Report' : 'Report Direct Payment'}</span>
                        </button>
                      )}

                    {/* Farmer Confirm / Dispute Direct Payment */}
                    {isSeller && (payReported || payDisputed) && !payConfirmed && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDisputingOrderId(order.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#FECACA] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Dispute Payment</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void submitPaymentDecision(order.id, 'confirm')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm Payment Received</span>
                        </button>
                      </>
                    )}

                    {/* Seller Fulfillment Steps (only after payment confirmed) */}
                    {isSeller && payConfirmed && order.orderStatus === 'payment_confirmed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void transitionOrder(order.id, 'processing')}
                        className="px-3.5 py-1.5 rounded-lg bg-[#123B2A] text-white text-xs font-semibold cursor-pointer"
                      >
                        Start Preparing Order
                      </button>
                    )}

                    {isSeller &&
                      payConfirmed &&
                      ['processing', 'preparing', 'confirmed'].includes(order.orderStatus) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void transitionOrder(order.id, 'in_transit')}
                          className="px-3.5 py-1.5 rounded-lg bg-[#123B2A] text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark In Transit
                        </button>
                      )}

                    {isSeller &&
                      payConfirmed &&
                      ['awaiting_pickup', 'in_transit', 'dispatched'].includes(order.orderStatus) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void transitionOrder(order.id, 'delivered')}
                          className="px-3.5 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark Delivered
                        </button>
                      )}

                    {/* Buyer / Seller Complete Order (requires confirmed payment) */}
                    {(isBuyer || isSeller) &&
                      payConfirmed &&
                      ['in_transit', 'dispatched', 'delivered'].includes(order.orderStatus) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void transitionOrder(order.id, 'completed')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#123B2A] text-white text-xs font-semibold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Confirm Completed</span>
                        </button>
                      )}

                    {/* Cancel before fulfillment */}
                    {(isBuyer || isSeller) &&
                      ['awaiting_payment', 'confirmed'].includes(order.orderStatus) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void transitionOrder(order.id, 'cancelled')}
                          className="px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#51635B] hover:bg-[#F8F7F0] cursor-pointer"
                        >
                          Cancel Order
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
