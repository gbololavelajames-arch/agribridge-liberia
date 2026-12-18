import { useMemo } from 'react';
import { apiFetch } from '../../../lib/api.ts';
import type {
  CommissionPolicyItem,
  OfferItem,
  OrderItem,
  SupplyOrderItem,
  UserProfile,
} from '../../../types/agribridge.ts';
import { UserAvatar } from '../../UserAvatar.tsx';
import { OrderDirectPaymentPanel } from '../../transactions/OrderDirectPaymentPanel.tsx';
import { QuotationsPanel } from '../../transactions/QuotationsPanel.tsx';

interface FarmerOffersAndOrdersTabProps {
  user: UserProfile;
  offers: OfferItem[];
  quotations?: OfferItem[];
  activePolicy?: CommissionPolicyItem | null;
  orders: OrderItem[];
  supplyOrders: SupplyOrderItem[];
  isApproved: boolean;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
  onFeedback?: (type: 'success' | 'error', text: string) => void;
  onOpenMessage?: (contextType: 'quotation' | 'order', contextId: string) => Promise<void>;
  onViewReceipt?: (receiptId: string) => Promise<void>;
  onRequestTransportForOrder: (order: OrderItem) => void;
}

export function FarmerOffersAndOrdersTab({
  user,
  offers,
  quotations,
  activePolicy = null,
  orders,
  supplyOrders,
  onRunAction,
  onRefresh,
  onFeedback,
  onOpenMessage,
  onViewReceipt,
  onRequestTransportForOrder,
}: FarmerOffersAndOrdersTabProps) {
  const effectiveQuotations = useMemo(
    () => (quotations ?? offers).filter((o) => o.sellerId === user.id || o.buyerId === user.id),
    [quotations, offers, user.id]
  );
  const myTradeOrders = useMemo(
    () => orders.filter((o) => o.sellerId === user.id || o.buyerId === user.id),
    [orders, user.id]
  );
  const myInputOrders = useMemo(
    () => supplyOrders.filter((so) => so.buyerId === user.id),
    [supplyOrders, user.id]
  );

  const safeRefresh = onRefresh ?? (async () => {});
  const safeFeedback = onFeedback ?? (() => {});
  const safeOpenMessage = onOpenMessage ?? (async () => {});
  const safeViewReceipt = onViewReceipt ?? (async () => {});

  return (
    <div className="space-y-6">
      <QuotationsPanel
        user={user}
        quotations={effectiveQuotations}
        activePolicy={activePolicy}
        onRefresh={safeRefresh}
        onFeedback={safeFeedback}
        onOpenMessage={safeOpenMessage}
      />

      <OrderDirectPaymentPanel
        user={user}
        orders={myTradeOrders}
        onRefresh={safeRefresh}
        onFeedback={safeFeedback}
        onOpenMessage={safeOpenMessage}
        onViewReceipt={safeViewReceipt}
        onRequestTransportForOrder={onRequestTransportForOrder}
      />

      {/* Farmer's Agricultural Input Orders */}
      {myInputOrders.length > 0 && (
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[#111C16]">
              My Agricultural Input Orders ({myInputOrders.length})
            </h3>
            <p className="text-xs text-[#4A5D52]">
              Seeds, fertilizers, and tools ordered from AgriBridge Agricultural Suppliers.
            </p>
          </div>
          <div className="divide-y divide-[#E2E6DF]">
            {myInputOrders.map((so) => (
              <div key={so.id} className="py-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      name={so.supplierName}
                      avatarUrl={so.supplierAvatarUrl}
                      size="xs"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111C16] truncate">
                        {so.productName}
                      </p>
                      <p className="text-xs text-[#4A5D52] truncate">
                        {so.quantity} {so.unit}(s) · {so.supplierName} · Status:{' '}
                        <span className="font-semibold text-[#111C16]">{so.deliveryStatus}</span>
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-bold text-[#15803D] shrink-0">
                    ${Number(so.totalAmount).toFixed(2)}
                  </span>
                </div>
                {so.deliveryStatus !== 'delivered' && so.deliveryStatus !== 'cancelled' && (
                  <div className="flex flex-wrap gap-2 pl-9">
                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () =>
                            apiFetch(`/api/supply-orders/${so.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ deliveryStatus: 'delivered' }),
                            }),
                          'Input supply order marked as Delivered.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm Delivery
                    </button>
                    {so.deliveryStatus === 'pending' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onRunAction(
                            () =>
                              apiFetch(`/api/supply-orders/${so.id}/status`, {
                                method: 'PATCH',
                                body: JSON.stringify({ deliveryStatus: 'cancelled' }),
                              }),
                            'Pending input order cancelled.'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#E5D3D0] text-xs font-semibold text-[#991B1B] cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
