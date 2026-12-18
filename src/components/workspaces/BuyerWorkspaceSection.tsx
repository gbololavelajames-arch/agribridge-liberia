import { useMemo, useState } from 'react';
import { DollarSign, MessageSquare, ShoppingBag, Store, Truck } from 'lucide-react';
import type {
  CommissionPolicyItem,
  OfferItem,
  OrderItem,
  PaymentItem,
  PublicDirectoriesData,
  SupplyOrderItem,
  TransportJobItem,
  UserProfile,
} from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';
import { OrderDirectPaymentPanel } from '../transactions/OrderDirectPaymentPanel.tsx';
import { QuotationsPanel } from '../transactions/QuotationsPanel.tsx';
import { OrdersAndInputsSection } from './OrdersAndInputsSection.tsx';
import { TransporterWorkspaceSection } from './TransporterWorkspaceSection.tsx';

export type BuyerSectionId =
  | 'dashboard'
  | 'offers'
  | 'orders'
  | 'saved_suppliers'
  | 'transport'
  | 'payments';

interface BuyerWorkspaceSectionProps {
  user: UserProfile;
  activeSection: BuyerSectionId;
  orders: OrderItem[];
  supplyOrders: SupplyOrderItem[];
  offers: OfferItem[];
  quotations?: OfferItem[];
  activePolicy?: CommissionPolicyItem | null;
  payments: PaymentItem[];
  transportJobs: TransportJobItem[];
  directories: PublicDirectoriesData;
  searchQuery?: string;
  onNavigateMarketplace: () => void;
  onSelectSection: (section: BuyerSectionId) => void;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
  onFeedback?: (type: 'success' | 'error', text: string) => void;
  onOpenMessage?: (contextType: 'quotation' | 'order' | 'transport_job', contextId: string) => Promise<void>;
  onViewReceipt?: (receiptId: string) => Promise<void>;
}

const SAVED_SUPPLIERS_KEY = 'agribridge_saved_suppliers';

export function BuyerWorkspaceSection({
  user,
  activeSection,
  orders,
  supplyOrders,
  offers,
  quotations,
  activePolicy = null,
  payments,
  transportJobs,
  directories,
  searchQuery = '',
  onNavigateMarketplace,
  onSelectSection,
  onRunAction,
  onRefresh,
  onFeedback,
  onOpenMessage,
  onViewReceipt,
}: BuyerWorkspaceSectionProps) {
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_SUPPLIERS_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  function toggleSavedSupplier(id: string) {
    setSavedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(SAVED_SUPPLIERS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  }

  const myOrders = useMemo(
    () => orders.filter((o) => o.buyerId === user.id),
    [orders, user.id]
  );
  const myOffers = useMemo(
    () => (quotations ?? offers).filter((o) => o.buyerId === user.id),
    [quotations, offers, user.id]
  );
  const myPayments = useMemo(
    () => payments.filter((p) => p.payerId === user.id || p.payeeId === user.id),
    [payments, user.id]
  );
  const myTransportJobs = useMemo(
    () => transportJobs.filter((j) => j.requesterId === user.id),
    [transportJobs, user.id]
  );

  const metrics = useMemo(() => {
    const activeOrders = myOrders.filter(
      (o) => o.orderStatus !== 'completed' && o.orderStatus !== 'cancelled'
    ).length;
    const completedOrders = myOrders.filter((o) => o.orderStatus === 'completed').length;
    const pendingOffers = myOffers.filter((o) =>
      ['pending', 'submitted', 'awaiting_farmer_response', 'countered', 'counteroffer_received'].includes(
        o.status
      )
    ).length;
    const totalSpend = myOrders
      .filter((o) => o.orderStatus !== 'cancelled')
      .reduce((sum, o) => sum + (Number(o.totalValue) || 0), 0);

    return { activeOrders, completedOrders, pendingOffers, totalSpend };
  }, [myOrders, myOffers]);

  const safeRefresh = onRefresh ?? (async () => {});
  const safeFeedback = onFeedback ?? (() => {});
  const safeOpenMessage = onOpenMessage ?? (async () => {});
  const safeViewReceipt = onViewReceipt ?? (async () => {});

  const supplierList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const combined = [
      ...directories.farmers.map((f) => ({
        id: f.id,
        name: f.fullName,
        org: f.organizationName,
        roleLabel: 'Verified Farmer',
        countyName: f.countyName,
        focus: f.crops.join(', ') || 'Produce supplier',
        avatarUrl: f.avatarUrl,
      })),
      ...directories.cooperatives.map((c) => ({
        id: c.id,
        name: c.name,
        org: c.managerName,
        roleLabel: 'Cooperative',
        countyName: c.countyName,
        focus: c.focusCommodities,
        avatarUrl: c.managerAvatarUrl,
      })),
    ];

    const filtered = q
      ? combined.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.countyName.toLowerCase().includes(q) ||
            item.focus.toLowerCase().includes(q)
        )
      : combined;

    // Pinned suppliers appear first
    return [...filtered].sort((a, b) => {
      const aSaved = savedIds.includes(a.id) ? 0 : 1;
      const bSaved = savedIds.includes(b.id) ? 0 : 1;
      return aSaved - bSaved;
    });
  }, [directories, searchQuery, savedIds]);

  return (
    <div className="space-y-6">
      {activeSection === 'dashboard' && (
        <div className="space-y-6">
          {/* Welcome Header */}
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-4">
              <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="md" />
              <div>
                <p className="text-xs font-medium text-[#16834B]">Verified Buyer Workplace</p>
                <h2 className="font-display text-xl font-bold text-[#123B2A]">
                  Welcome back, {user.fullName}
                </h2>
                <p className="text-xs text-[#51635B] mt-0.5">
                  {user.organizationName || 'Wholesale & Institutional Procurement'} ·{' '}
                  {user.countyName || 'Liberia'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onNavigateMarketplace}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] transition-colors cursor-pointer min-h-[44px]"
            >
              <Store className="w-4 h-4" />
              <span>Browse Live Marketplace</span>
            </button>
          </div>

          {/* Buyer KPI Strip (100% live Neon data) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => onSelectSection('offers')}
              className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#51635B]">
                <span className="text-xs font-medium">Open Offers</span>
                <MessageSquare className="w-4 h-4 text-[#D97706]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-2">
                {metrics.pendingOffers}
              </p>
              <p className="text-[11px] text-[#51635B] mt-1">{myOffers.length} total submitted</p>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('orders')}
              className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#51635B]">
                <span className="text-xs font-medium">Active Orders</span>
                <ShoppingBag className="w-4 h-4 text-[#16834B]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-2">
                {metrics.activeOrders}
              </p>
              <p className="text-[11px] text-[#51635B] mt-1">
                {metrics.completedOrders} completed
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('transport')}
              className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#51635B]">
                <span className="text-xs font-medium">Transport Requests</span>
                <Truck className="w-4 h-4 text-[#123B2A]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-2">
                {myTransportJobs.length}
              </p>
              <p className="text-[11px] text-[#51635B] mt-1">County freight coordination</p>
            </button>

            <button
              type="button"
              onClick={() => onSelectSection('payments')}
              className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-[#51635B]">
                <span className="text-xs font-medium">Procurement Value</span>
                <DollarSign className="w-4 h-4 text-[#16834B]" />
              </div>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#16834B] mt-2">
                ${metrics.totalSpend.toFixed(2)}
              </p>
              <p className="text-[11px] text-[#51635B] mt-1">Active &amp; completed orders</p>
            </button>
          </div>

          <QuotationsPanel
            user={user}
            quotations={myOffers}
            activePolicy={activePolicy}
            onRefresh={safeRefresh}
            onFeedback={safeFeedback}
            onOpenMessage={safeOpenMessage}
            onNavigateOrders={() => onSelectSection('orders')}
          />

          <OrderDirectPaymentPanel
            user={user}
            orders={myOrders}
            onRefresh={safeRefresh}
            onFeedback={safeFeedback}
            onOpenMessage={safeOpenMessage}
            onViewReceipt={safeViewReceipt}
          />
        </div>
      )}

      {activeSection === 'offers' && (
        <QuotationsPanel
          user={user}
          quotations={myOffers}
          activePolicy={activePolicy}
          onRefresh={safeRefresh}
          onFeedback={safeFeedback}
          onOpenMessage={safeOpenMessage}
          onNavigateOrders={() => onSelectSection('orders')}
        />
      )}

      {activeSection === 'orders' && (
        <div className="space-y-6">
          <OrderDirectPaymentPanel
            user={user}
            orders={myOrders}
            onRefresh={safeRefresh}
            onFeedback={safeFeedback}
            onOpenMessage={safeOpenMessage}
            onViewReceipt={safeViewReceipt}
          />
          {supplyOrders.length > 0 && (
            <OrdersAndInputsSection
              user={user}
              orders={[]}
              supplyOrders={supplyOrders}
              offers={[]}
              onRunAction={onRunAction}
            />
          )}
        </div>
      )}

      {activeSection === 'saved_suppliers' && (
        <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#123B2A]">
                Verified Farmers &amp; Saved Suppliers ({supplierList.length})
              </h2>
              <p className="text-xs text-[#51635B] mt-0.5">
                Pin trusted Liberian farmers and cooperatives for recurring wholesale sourcing.
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateMarketplace}
              className="px-3.5 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
            >
              View Available Lots
            </button>
          </div>

          {supplierList.length === 0 ? (
            <p className="text-sm text-[#51635B]">
              No verified farmers or cooperatives match your filter yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E6ECE3]">
              {supplierList.map((sup) => {
                const isSaved = savedIds.includes(sup.id);
                return (
                  <div
                    key={sup.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar name={sup.name} avatarUrl={sup.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#123B2A] truncate">
                          {sup.name} ·{' '}
                          <span className="text-xs font-normal text-[#51635B]">
                            {sup.roleLabel}
                          </span>
                        </p>
                        <p className="text-xs text-[#51635B] truncate">
                          {sup.countyName} · {sup.focus}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleSavedSupplier(sup.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          isSaved
                            ? 'bg-[#ECFDF5] border-[#16834B] text-[#123B2A]'
                            : 'border-[#DCE2D8] text-[#51635B] hover:text-[#123B2A]'
                        }`}
                      >
                        {isSaved ? 'Saved Supplier' : 'Save Supplier'}
                      </button>
                      <button
                        type="button"
                        onClick={onNavigateMarketplace}
                        className="px-3 py-1.5 rounded-lg bg-[#123B2A] text-white text-xs font-semibold cursor-pointer"
                      >
                        Source Lots
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeSection === 'transport' && (
        <TransporterWorkspaceSection
          user={user}
          isApproved={user.approvalStatus === 'approved'}
          transportJobs={transportJobs}
          vehicles={[]}
          onOpenMessage={onOpenMessage}
          onRunAction={onRunAction}
        />
      )}

      {activeSection === 'payments' && (
        <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4 overflow-x-auto">
          <div>
            <h2 className="font-display text-lg font-bold text-[#123B2A]">
              Payment &amp; Settlement Ledger ({myPayments.length})
            </h2>
            <p className="text-xs text-[#51635B] mt-0.5">
              Live payment references generated from your produce orders.
            </p>
          </div>
          {myPayments.length === 0 ? (
            <p className="text-sm text-[#51635B]">
              No order payment records yet. Place a produce order on the Marketplace to track
              settlements here.
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E6ECE3] text-xs text-[#51635B]">
                  <th className="py-2 pr-4">Reference</th>
                  <th className="py-2 pr-4">Order &amp; Product</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE3]">
                {myPayments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="py-3 pr-4 font-mono text-xs text-[#123B2A]">{pay.reference}</td>
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-[#123B2A]">{pay.productName}</p>
                      <p className="text-xs text-[#51635B]">Order {pay.orderCode}</p>
                    </td>
                    <td className="py-3 pr-4 text-xs text-[#51635B]">{pay.method}</td>
                    <td className="py-3 pr-4 text-xs font-semibold capitalize text-[#16834B]">
                      {pay.status}
                    </td>
                    <td className="py-3 text-right font-mono tabular-nums font-bold text-[#123B2A]">
                      ${Number(pay.amount).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
