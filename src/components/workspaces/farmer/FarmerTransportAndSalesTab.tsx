import { useEffect, useMemo, useState } from 'react';
import { Banknote, CheckCircle2, Phone, Truck } from 'lucide-react';
import { apiFetch } from '../../../lib/api.ts';
import type {
  AvailableTransporterItem,
  FarmerSalesSummary,
  OrderItem,
  PaymentItem,
  TransportJobItem,
  UserProfile,
} from '../../../types/agribridge.ts';
import { UserAvatar } from '../../UserAvatar.tsx';

interface FarmerTransportAndSalesTabProps {
  user: UserProfile;
  orders: OrderItem[];
  transportJobs: TransportJobItem[];
  availableTransporters: AvailableTransporterItem[];
  payments: PaymentItem[];
  salesSummary: FarmerSalesSummary | null;
  isApproved: boolean;
  preselectedOrder: OrderItem | null;
  onClearPreselectedOrder: () => void;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

const PAYMENT_METHODS = [
  'Mobile Money (MTN Lonestar)',
  'Orange Money Liberia',
  'Cash on Delivery',
  'Bank Transfer',
  'Cooperative Settlement',
];

export function FarmerTransportAndSalesTab({
  user,
  orders,
  transportJobs,
  availableTransporters,
  payments,
  salesSummary,
  isApproved,
  preselectedOrder,
  onClearPreselectedOrder,
  onRunAction,
}: FarmerTransportAndSalesTabProps) {
  const sellerOrders = useMemo(
    () => orders.filter((o) => o.sellerId === user.id && o.orderStatus !== 'cancelled'),
    [orders, user.id]
  );

  // Transport Request state
  const [linkedOrderId, setLinkedOrderId] = useState('');
  const [pickupLocation, setPickupLocation] = useState('');
  const [destination, setDestination] = useState('');
  const [produceType, setProduceType] = useState('');
  const [weightKg, setWeightKg] = useState('500');
  const [quotedFee, setQuotedFee] = useState('55');
  const [handlingNotes, setHandlingNotes] = useState('');

  // Payment Settlement Modal
  const [settlingPayment, setSettlingPayment] = useState<PaymentItem | null>(null);
  const [payStatus, setPayStatus] = useState<'settled' | 'pending'>('settled');
  const [payMethod, setPayMethod] = useState(PAYMENT_METHODS[0]);
  const [payNotes, setPayNotes] = useState('');

  useEffect(() => {
    if (!preselectedOrder) return;
    setLinkedOrderId(preselectedOrder.id);
    setPickupLocation(
      user.communityName || user.districtName || user.countyName || 'Farm Collection Point'
    );
    setDestination(preselectedOrder.deliveryLocation);
    setProduceType(
      `${preselectedOrder.quantity} ${preselectedOrder.unit} ${preselectedOrder.productName} (${preselectedOrder.orderCode})`
    );
    const estWeight = Math.max(25, Math.round(Number(preselectedOrder.quantity) || 500));
    setWeightKg(String(estWeight));
    onClearPreselectedOrder();
  }, [preselectedOrder, user, onClearPreselectedOrder]);

  const myTransportJobs = useMemo(
    () => transportJobs.filter((j) => j.requesterId === user.id),
    [transportJobs, user.id]
  );

  return (
    <div className="space-y-6">
      {/* Sales & Earnings KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E6DF] rounded-xl p-5">
          <p className="text-xs text-[#4A5D52]">Total Produce Sales</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            ${(salesSummary?.grossSalesUsd ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-[#4A5D52] mt-1">
            Avg Order ${(salesSummary?.averageOrderValueUsd ?? 0).toFixed(2)}
          </p>
        </div>

        <div className="bg-white border border-[#E2E6DF] rounded-xl p-5">
          <p className="text-xs text-[#4A5D52]">Confirmed Payments</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            ${(salesSummary?.settledEarningsUsd ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-[#4A5D52] mt-1">Verified received funds</p>
        </div>

        <div className="bg-white border border-[#E2E6DF] rounded-xl p-5">
          <p className="text-xs text-[#4A5D52]">Pending Payments &amp; Balances</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">
            ${(salesSummary?.outstandingPaymentsUsd ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-[#4A5D52] mt-1">Outstanding buyer balance</p>
        </div>

        <div className="bg-white border border-[#E2E6DF] rounded-xl p-5">
          <p className="text-xs text-[#4A5D52]">Completed / Active Orders</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {salesSummary?.completedOrdersCount ?? 0} / {salesSummary?.activeOrdersCount ?? 0}
          </p>
          <p className="text-xs text-[#4A5D52] mt-1">
            Cancelled: {salesSummary?.cancelledOrdersCount ?? 0}
          </p>
        </div>
      </section>

      {/* Sales History & Payments Ledger */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#111C16]">
              Sales History &amp; Payment Ledger ({payments.length})
            </h2>
            <p className="text-xs text-[#4A5D52]">
              Review completed orders, pending payments, confirmed settlements, and outstanding
              balances.
            </p>
          </div>
          <Banknote className="w-5 h-5 text-[#15803D] shrink-0" />
        </div>

        {payments.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No sales ledger entries yet. Orders placed on your listings or accepted offers appear
            here automatically.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E6DF] text-[#4A5D52]">
                  <th className="py-2.5 pr-3 font-semibold">Order &amp; Reference</th>
                  <th className="py-2.5 px-3 font-semibold">Buyer</th>
                  <th className="py-2.5 px-3 font-semibold">Order Status</th>
                  <th className="py-2.5 px-3 font-semibold">Method</th>
                  <th className="py-2.5 px-3 font-semibold">Payment</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6DF]">
                {payments.map((p) => (
                  <tr key={p.orderId}>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#111C16]">
                        {p.orderCode} · {p.productName}
                      </p>
                      <p className="font-mono text-[#4A5D52]">{p.reference}</p>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <UserAvatar
                          name={p.payerName}
                          avatarUrl={p.payerAvatarUrl}
                          size="xs"
                        />
                        <span className="font-medium text-[#111C16]">{p.payerName}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 capitalize text-[#111C16]">{p.orderStatus}</td>
                    <td className="py-3 px-3 text-[#4A5D52]">{p.method}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`font-semibold capitalize ${
                          p.status === 'settled'
                            ? 'text-[#15803D]'
                            : p.status === 'refunded'
                              ? 'text-[#991B1B]'
                              : 'text-[#B45309]'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#111C16]">
                      ${Number(p.amount).toFixed(2)}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {p.orderStatus !== 'cancelled' && isApproved && (
                        <button
                          type="button"
                          onClick={() => {
                            setSettlingPayment(p);
                            setPayStatus('settled');
                            setPayMethod(
                              p.method && p.method !== 'Pending Settlement'
                                ? p.method
                                : PAYMENT_METHODS[0]
                            );
                            setPayNotes(p.notes || '');
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
                        >
                          {p.status === 'settled' ? 'Update Payment' : 'Record Settlement'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Transport Request + Delivery Tracking + Quotations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onRunAction(async () => {
              await apiFetch('/api/transport-jobs', {
                method: 'POST',
                body: JSON.stringify({
                  orderId: linkedOrderId || undefined,
                  pickupLocation,
                  destination,
                  produceType,
                  weightKg: Number(weightKg) || 500,
                  quotedFee: Number(quotedFee) || 50,
                  handlingNotes,
                }),
              });
              setLinkedOrderId('');
              setPickupLocation('');
              setDestination('');
              setProduceType('');
              setHandlingNotes('');
            }, 'Transport request posted to AgriBridge Freight Dispatch.');
          }}
          className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#111C16]">Request Produce Transport</h2>
              <p className="text-xs text-[#4A5D52]">
                Specify pickup, destination, and produce weight to receive transporter quotes.
              </p>
            </div>
            <Truck className="w-5 h-5 text-[#15803D] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Link to Sales Order (Optional)
              </label>
              <select
                value={linkedOrderId}
                onChange={(e) => {
                  const oid = e.target.value;
                  setLinkedOrderId(oid);
                  const ord = sellerOrders.find((o) => o.id === oid);
                  if (ord) {
                    if (!pickupLocation) {
                      setPickupLocation(
                        user.communityName || user.districtName || user.countyName || 'Farm Depot'
                      );
                    }
                    setDestination(ord.deliveryLocation);
                    setProduceType(`${ord.quantity} ${ord.unit} ${ord.productName} (${ord.orderCode})`);
                    setWeightKg(String(Math.max(25, Math.round(Number(ord.quantity) || 500))));
                  }
                }}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                <option value="">Standalone freight request</option>
                {sellerOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} — {o.productName} ({o.quantity} {o.unit}) → {o.deliveryLocation}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Pickup Location
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ganta Cooperative Store, Nimba"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Destination</label>
              <input
                type="text"
                required
                placeholder="e.g. Red Light Market, Paynesville"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Cargo Description
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 15 bags Country Rice"
                value={produceType}
                onChange={(e) => setProduceType(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Est. Weight (kg)
              </label>
              <input
                type="number"
                min="10"
                required
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Target Freight Fee (USD)
              </label>
              <input
                type="number"
                min="5"
                step="0.5"
                required
                value={quotedFee}
                onChange={(e) => setQuotedFee(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Handling / Road Notes
              </label>
              <input
                type="text"
                placeholder="Tarpaulin needed, morning loading preferred"
                value={handlingNotes}
                onChange={(e) => setHandlingNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isApproved}
            className="px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
          >
            Dispatch Transport Request
          </button>
        </form>

        {/* Delivery Tracking & Quotations Board */}
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#111C16]">
              Delivery Tracking &amp; Quotes ({myTransportJobs.length})
            </h2>
            <p className="text-xs text-[#4A5D52]">
              Compare transporter quotations, select a carrier, track transit, and confirm delivery.
            </p>
          </div>

          {myTransportJobs.length === 0 ? (
            <p className="text-sm text-[#4A5D52]">
              No transport requests posted yet. Submit a freight request on the left to match with
              verified AgriBridge transporters.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E6DF]">
              {myTransportJobs.map((job) => {
                const quotes = job.quotations ?? [];
                const canConfirmDelivery =
                  isApproved && (job.status === 'claimed' || job.status === 'in_transit');

                return (
                  <div key={job.id} className="py-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[#111C16]">
                          {job.pickupLocation} → {job.destination}
                        </p>
                        <p className="text-xs text-[#4A5D52]">
                          {job.produceType} ·{' '}
                          <span className="font-mono tabular-nums">{job.weightKg} kg</span> ·
                          Status:{' '}
                          <span
                            className={`font-semibold capitalize ${
                              job.status === 'delivered' ? 'text-[#15803D]' : 'text-[#111C16]'
                            }`}
                          >
                            {job.status.replace('_', ' ')}
                          </span>
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-xs font-bold text-[#15803D] shrink-0">
                        ${Number(job.quotedFee).toFixed(2)}
                      </span>
                    </div>

                    {job.transporterName && (
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-[#4A5D52]">
                          <UserAvatar
                            name={job.transporterName}
                            avatarUrl={job.transporterAvatarUrl}
                            size="xs"
                          />
                          <span>Assigned Transporter: {job.transporterName}</span>
                        </div>
                        {canConfirmDelivery && (
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  apiFetch(`/api/transport-jobs/${job.id}/confirm-delivery`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({
                                      note: 'Delivery confirmed by farmer',
                                    }),
                                  }),
                                'Transport delivery confirmed.'
                              )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Confirm Delivery</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Compare Transporter Quotations */}
                    {job.status === 'requested' && quotes.length > 0 && (
                      <div className="p-3 rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] space-y-2">
                        <p className="text-[11px] font-bold text-[#111C16]">
                          Transporter Quotations ({quotes.length})
                        </p>
                        <div className="divide-y divide-[#E2E6DF]">
                          {quotes.map((q) => (
                            <div
                              key={q.id}
                              className="py-2 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <UserAvatar
                                  name={q.transporterName}
                                  avatarUrl={q.transporterAvatarUrl}
                                  size="xs"
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#111C16] truncate">
                                    {q.transporterName} ·{' '}
                                    <span className="font-mono text-[#15803D]">
                                      ${Number(q.quotedFee).toFixed(2)}
                                    </span>
                                  </p>
                                  <p className="text-[11px] text-[#4A5D52] truncate">
                                    {q.vehicleLabel} · Est: {q.estimatedHours}
                                    {q.notes ? ` · ${q.notes}` : ''}
                                  </p>
                                </div>
                              </div>
                              {isApproved && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onRunAction(
                                      () =>
                                        apiFetch(`/api/transport-jobs/${job.id}/select-quote`, {
                                          method: 'POST',
                                          body: JSON.stringify({ quoteId: q.id }),
                                        }),
                                      `Accepted quotation from ${q.transporterName}.`
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-md bg-[#15803D] text-white text-[11px] font-semibold hover:bg-[#166534] shrink-0 cursor-pointer"
                                >
                                  Accept Quote
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {Array.isArray(job.statusHistory) && job.statusHistory.length > 0 && (
                      <div className="space-y-0.5 pl-1">
                        {job.statusHistory.slice(-3).map((entry, idx) => (
                          <p key={`${job.id}-hist-${idx}`} className="text-[11px] text-[#4A5D52]">
                            <span className="font-mono font-semibold text-[#111C16]">
                              {entry.status}
                            </span>{' '}
                            · {entry.note} ({new Date(entry.at).toLocaleString()})
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Available Verified Transporters & Fleet Directory */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111C16]">
            Available Verified Transporters ({availableTransporters.length})
          </h3>
          <p className="text-xs text-[#4A5D52]">
            Approved AgriBridge freight carriers and registered vehicles operating across Liberian
            corridors.
          </p>
        </div>

        {availableTransporters.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No approved transporters listed yet. Post a transport request above and county
            transporters will see it on the open dispatch board once verified.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableTransporters.map((tr) => (
              <div
                key={tr.id}
                className="p-4 rounded-xl border border-[#E2E6DF] bg-[#FAFBF9] space-y-2.5"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar name={tr.fullName} avatarUrl={tr.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111C16] truncate">{tr.fullName}</p>
                    <p className="text-xs text-[#4A5D52] truncate">
                      {tr.countyName}
                      {tr.organizationName ? ` · ${tr.organizationName}` : ''}
                    </p>
                  </div>
                </div>
                {tr.phone && (
                  <p className="text-xs font-mono text-[#111C16] flex items-center gap-1.5">
                    <Phone className="w-3 h-3 text-[#15803D]" />
                    <span>{tr.phone}</span>
                  </p>
                )}
                <div className="pt-2 border-t border-[#E2E6DF] space-y-1">
                  {tr.vehicles.length === 0 ? (
                    <p className="text-[11px] text-[#4A5D52]">
                      Verified carrier · Vehicle details on request
                    </p>
                  ) : (
                    tr.vehicles.map((v) => (
                      <p key={v.id} className="text-[11px] text-[#111C16]">
                        {v.vehicleName} ({v.carryingCapacity} {v.capacityUnit}) ·{' '}
                        <span className="text-[#4A5D52]">
                          {v.operatingArea || 'National routes'}
                        </span>
                      </p>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Payment Settlement Modal */}
      {settlingPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/orders/${settlingPayment.orderId}/payment`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    paymentStatus: payStatus,
                    method: payMethod,
                    notes: payNotes,
                  }),
                });
                setSettlingPayment(null);
              }, `Payment ledger updated for ${settlingPayment.orderCode}.`);
            }}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#4A5D52]">
                {settlingPayment.orderCode} · ${Number(settlingPayment.amount).toFixed(2)} · Buyer:{' '}
                {settlingPayment.payerName}
              </p>
              <h3 className="text-lg font-bold text-[#111C16]">Record Payment Settlement</h3>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Payment Status</label>
                <select
                  value={payStatus}
                  onChange={(e) => setPayStatus(e.target.value as 'settled' | 'pending')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  <option value="settled">Settled (Payment Received)</option>
                  <option value="pending">Pending Settlement</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Transaction Reference / Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. MTN MoMo TXN #994182"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSettlingPayment(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Save Settlement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
