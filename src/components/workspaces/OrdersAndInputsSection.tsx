import { useState } from 'react';
import { apiFetch } from '../../lib/api.ts';
import type { OfferItem, OrderItem, SupplyOrderItem, UserProfile } from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

interface OrdersAndInputsSectionProps {
  user: UserProfile;
  orders: OrderItem[];
  supplyOrders: SupplyOrderItem[];
  offers?: OfferItem[];
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

export function OrdersAndInputsSection({
  user,
  orders,
  supplyOrders,
  offers = [],
  onRunAction,
}: OrdersAndInputsSectionProps) {
  const [acceptingCounter, setAcceptingCounter] = useState<OfferItem | null>(null);
  const [counterDeliveryLocation, setCounterDeliveryLocation] = useState('');
  const [expandedOfferId, setExpandedOfferId] = useState<string | null>(null);
  const buyerOffers = offers.filter((o) => o.buyerId === user.id);

  return (
    <div className="space-y-6">
      {buyerOffers.length > 0 && (
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#111C16]">
              My Produce Offers &amp; Counter-Offers ({buyerOffers.length})
            </h2>
            <p className="text-xs text-[#4A5D52]">
              Track price offers sent to farmers and respond to counter-offers.
            </p>
          </div>
          <div className="divide-y divide-[#E2E6DF]">
            {buyerOffers.map((off) => {
              const history = off.negotiationHistory ?? [];
              const showHistory = expandedOfferId === off.id;
              return (
                <div key={off.id} className="py-3.5 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <UserAvatar
                        name={off.sellerName}
                        avatarUrl={off.sellerAvatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111C16]">
                          {off.cropName} · Offered ${Number(off.offeredPricePerUnit).toFixed(2)}/
                          {off.unit} × {off.offeredQuantity} {off.unit}
                        </p>
                        <p className="text-xs text-[#4A5D52]">
                          Farmer: {off.sellerName} · Status:{' '}
                          <span className="font-semibold capitalize text-[#111C16]">{off.status}</span>
                        </p>
                        {off.status === 'countered' && off.counterPricePerUnit && (
                          <p className="text-xs font-medium text-[#15803D]">
                            Farmer Counter-Offer: ${Number(off.counterPricePerUnit).toFixed(2)}/
                            {off.unit} for {off.counterQuantity || off.offeredQuantity} {off.unit}
                            {off.sellerResponse ? ` — ${off.sellerResponse}` : ''}
                          </p>
                        )}
                        {history.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedOfferId(showHistory ? null : off.id)}
                            className="text-[11px] font-semibold text-[#15803D] hover:underline pt-0.5 cursor-pointer"
                          >
                            {showHistory
                              ? 'Hide Negotiation History'
                              : `Negotiation History (${history.length})`}
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {off.status === 'countered' && (
                        <button
                          type="button"
                          onClick={() => {
                            setAcceptingCounter(off);
                            setCounterDeliveryLocation('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                        >
                          Accept Counter-Offer
                        </button>
                      )}
                      {(off.status === 'pending' || off.status === 'countered') && (
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/offers/${off.id}/respond`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ action: 'withdraw' }),
                                }),
                              'Offer withdrawn.'
                            )
                          }
                          className="px-3 py-1.5 rounded-lg border border-[#E5D3D0] text-xs font-semibold text-[#991B1B] cursor-pointer"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                  {showHistory && history.length > 0 && (
                    <div className="ml-11 p-3 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9] space-y-1">
                      {history.map((entry) => (
                        <p key={entry.id} className="text-xs text-[#111C16]">
                          <span className="font-semibold capitalize">
                            {entry.action.replace('_', ' ')}
                          </span>{' '}
                          by {entry.actorName} · ${Number(entry.pricePerUnit).toFixed(2)}/{off.unit} ×{' '}
                          {entry.quantity} {off.unit}
                          {entry.note ? ` — "${entry.note}"` : ''}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {acceptingCounter && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/offers/${acceptingCounter.id}/respond`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    action: 'accept_counter',
                    deliveryLocation: counterDeliveryLocation,
                  }),
                });
                setAcceptingCounter(null);
              }, `Accepted counter-offer for ${acceptingCounter.cropName}.`);
            }}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#111C16]">
              Accept Counter-Offer — {acceptingCounter.cropName}
            </h3>
            <p className="text-xs text-[#4A5D52]">
              Confirm ${Number(acceptingCounter.counterPricePerUnit).toFixed(2)}/
              {acceptingCounter.unit} ×{' '}
              {acceptingCounter.counterQuantity || acceptingCounter.offeredQuantity}{' '}
              {acceptingCounter.unit}
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Delivery Destination</label>
              <input
                type="text"
                required
                placeholder="e.g. Red Light Market, Paynesville"
                value={counterDeliveryLocation}
                onChange={(e) => setCounterDeliveryLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAcceptingCounter(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Confirm Order
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Produce Trade Orders */}
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-[#111C16]">
              {user.roleCode === 'buyer' ? 'My Purchase Orders' : 'Produce Trade Orders'} (
              {orders.length})
            </h2>
          <p className="text-xs text-[#4A5D52]">
            {user.roleCode === 'buyer'
              ? 'Confirm delivery upon receipt or cancel pending orders to restore lot stock.'
              : 'Update fulfillment progress (Preparing, Dispatched, Completed) for your buyers.'}
          </p>
        </div>

        {orders.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No produce orders recorded yet. Orders placed on the Marketplace appear here.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6DF]">
            {orders.map((o) => {
              const isSeller = o.sellerId === user.id;
              const isBuyer = o.buyerId === user.id;

              return (
                <div key={o.id} className="py-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={isBuyer ? o.sellerName : o.buyerName}
                        avatarUrl={isBuyer ? o.sellerAvatarUrl : o.buyerAvatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111C16] truncate">
                          {o.orderCode} · {o.productName}
                        </p>
                        <p className="text-xs text-[#4A5D52] truncate">
                          {o.quantity} {o.unit} · {o.deliveryLocation}
                        </p>
                        <p className="text-[11px] text-[#4A5D52]">
                          Status:{' '}
                          <span className="font-semibold text-[#111C16]">{o.orderStatus}</span> ·
                          Payment: {o.paymentStatus}
                        </p>
                        {o.notes && <p className="text-[11px] text-[#4A5D52]">Note: {o.notes}</p>}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-bold text-[#15803D] shrink-0">
                      ${Number(o.totalValue).toFixed(2)}
                    </span>
                  </div>

                  {/* Action Controls */}
                  {o.orderStatus !== 'completed' && o.orderStatus !== 'cancelled' && (
                    <div className="flex flex-wrap items-center gap-2 pl-12">
                      {isSeller && o.orderStatus === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/orders/${o.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ orderStatus: 'preparing' }),
                                }),
                              `Order ${o.orderCode} marked as Preparing.`
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#132A1E] text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark Preparing
                        </button>
                      )}
                      {isSeller &&
                        (o.orderStatus === 'confirmed' || o.orderStatus === 'preparing') && (
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  apiFetch(`/api/orders/${o.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ orderStatus: 'dispatched' }),
                                  }),
                                `Order ${o.orderCode} marked as Dispatched.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                          >
                            Mark Dispatched
                          </button>
                        )}
                      {(isSeller || isBuyer) &&
                        (o.orderStatus === 'dispatched' ||
                          o.orderStatus === 'preparing' ||
                          (isBuyer && o.orderStatus === 'confirmed')) && (
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  apiFetch(`/api/orders/${o.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ orderStatus: 'completed' }),
                                  }),
                                `Order ${o.orderCode} completed.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                          >
                            {isBuyer ? 'Confirm Delivery' : 'Mark Completed'}
                          </button>
                        )}
                      {isBuyer &&
                        (o.orderStatus === 'confirmed' || o.orderStatus === 'preparing') && (
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  apiFetch(`/api/orders/${o.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ orderStatus: 'cancelled' }),
                                  }),
                                `Order ${o.orderCode} cancelled and stock restored.`
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-[#E5D3D0] text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            Cancel Order
                          </button>
                        )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Agricultural Input Orders */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-[#111C16]">
            Agricultural Input Orders ({supplyOrders.length})
          </h2>
          <p className="text-xs text-[#4A5D52]">
            Seeds, fertilizers, and tools ordered from Agricultural Suppliers.
          </p>
        </div>

        {supplyOrders.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No agricultural input orders yet. Browse the Farm Inputs tab on the Marketplace to
            order inputs.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6DF]">
            {supplyOrders.map((so) => {
              const isSupplier = so.supplierId === user.id;
              const isBuyer = so.buyerId === user.id;

              return (
                <div key={so.id} className="py-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={isSupplier ? so.buyerName : so.supplierName}
                        avatarUrl={isSupplier ? so.buyerAvatarUrl : so.supplierAvatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#111C16] truncate">
                          {so.productName}
                        </p>
                        <p className="text-xs text-[#4A5D52] truncate">
                          {so.quantity} {so.unit}(s) ·{' '}
                          {isSupplier ? `Buyer: ${so.buyerName}` : `Supplier: ${so.supplierName}`}
                        </p>
                        <p className="text-[11px] text-[#4A5D52] truncate">
                          {so.deliveryLocation || 'Farm-gate / Depot pickup'} · Status:{' '}
                          <span className="font-semibold text-[#111C16]">{so.deliveryStatus}</span>
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-bold text-[#15803D] shrink-0">
                      ${Number(so.totalAmount).toFixed(2)}
                    </span>
                  </div>

                  {so.deliveryStatus !== 'delivered' && so.deliveryStatus !== 'cancelled' && (
                    <div className="flex flex-wrap items-center gap-2 pl-12">
                      {isSupplier && so.deliveryStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/supply-orders/${so.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ deliveryStatus: 'preparing' }),
                                }),
                              'Input order marked as Preparing.'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#132A1E] text-white text-xs font-semibold cursor-pointer"
                        >
                          Prepare
                        </button>
                      )}
                      {isSupplier &&
                        (so.deliveryStatus === 'pending' || so.deliveryStatus === 'preparing') && (
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  apiFetch(`/api/supply-orders/${so.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ deliveryStatus: 'dispatched' }),
                                  }),
                                'Input order marked as Dispatched.'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                          >
                            Dispatch
                          </button>
                        )}
                      {(isBuyer || isSupplier) && (
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/supply-orders/${so.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ deliveryStatus: 'delivered' }),
                                }),
                              'Input order marked as Delivered.'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                        >
                          Confirm Delivery
                        </button>
                      )}
                      {isBuyer && so.deliveryStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/supply-orders/${so.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ deliveryStatus: 'cancelled' }),
                                }),
                              'Pending input order cancelled and stock restored.'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-[#E5D3D0] text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
