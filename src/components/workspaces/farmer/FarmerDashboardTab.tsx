import { useMemo } from 'react';
import {
  ArrowRight,
  Banknote,
  Bell,
  ClipboardList,
  Handshake,
  MapPin,
  Package,
  ShoppingBag,
  Sprout,
} from 'lucide-react';
import { apiFetch } from '../../../lib/api.ts';
import type {
  FarmCropItem,
  FarmerSalesSummary,
  FarmItem,
  NotificationItem,
  OfferItem,
  OrderItem,
  ProduceListingItem,
  UserProfile,
} from '../../../types/agribridge.ts';
import { UserAvatar } from '../../UserAvatar.tsx';

export type FarmerDashboardJumpTab =
  | 'dashboard'
  | 'farms_crops'
  | 'production_harvest'
  | 'listings_photos'
  | 'offers_orders'
  | 'transport_sales'
  | 'reports';

interface FarmerDashboardTabProps {
  user: UserProfile;
  farms: FarmItem[];
  farmCrops: FarmCropItem[];
  myListings: ProduceListingItem[];
  offers: OfferItem[];
  orders: OrderItem[];
  salesSummary: FarmerSalesSummary | null;
  notifications: NotificationItem[];
  onNavigateTab: (tab: FarmerDashboardJumpTab) => void;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

export function FarmerDashboardTab({
  user,
  farms,
  farmCrops,
  myListings,
  offers,
  orders,
  salesSummary,
  notifications,
  onNavigateTab,
  onRunAction,
}: FarmerDashboardTabProps) {
  const stats = useMemo(() => {
    const activeFarms = farms.filter((f) => f.status === 'active').length;
    const activeHarvests = farmCrops.filter(
      (c) => c.status === 'harvested' || Number(c.actualHarvestedQuantity || 0) > 0
    ).length;
    const totalAvailableProduce = farmCrops.reduce(
      (sum, c) => sum + (Number(c.availableQuantity) || 0),
      0
    );
    const activeListings = myListings.filter((l) => l.status === 'active').length;
    const pendingOffers = offers.filter(
      (o) => o.sellerId === user.id && (o.status === 'pending' || o.status === 'countered')
    ).length;
    const sellerOrders = orders.filter((o) => o.sellerId === user.id);
    const activeOrders = sellerOrders.filter(
      (o) => o.orderStatus !== 'completed' && o.orderStatus !== 'cancelled'
    ).length;
    const completedSales = sellerOrders.filter((o) => o.orderStatus === 'completed').length;
    const unreadNotifications = notifications.filter((n) => !n.isRead).length;

    const orderBreakdown = {
      newConfirmed: sellerOrders.filter((o) => o.orderStatus === 'confirmed').length,
      preparing: sellerOrders.filter((o) => o.orderStatus === 'preparing').length,
      dispatched: sellerOrders.filter((o) => o.orderStatus === 'dispatched').length,
      completed: completedSales,
    };

    return {
      activeFarms,
      activeHarvests,
      totalAvailableProduce,
      activeListings,
      pendingOffers,
      activeOrders,
      completedSales,
      unreadNotifications,
      orderBreakdown,
    };
  }, [farms, farmCrops, myListings, offers, orders, notifications, user.id]);

  const maxCropMetric = useMemo(() => {
    let maxVal = 0;
    for (const c of farmCrops) {
      maxVal = Math.max(
        maxVal,
        Number(c.estimatedProduction) || 0,
        Number(c.producedQuantity) || 0,
        Number(c.actualHarvestedQuantity) || 0,
        Number(c.availableQuantity) || 0
      );
    }
    return maxVal;
  }, [farmCrops]);

  const grossSales = salesSummary?.grossSalesUsd ?? 0;
  const settledEarnings = salesSummary?.settledEarningsUsd ?? 0;
  const outstandingPayments = salesSummary?.outstandingPaymentsUsd ?? 0;

  return (
    <div className="space-y-6">
      {/* Farmer Welcome Banner */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="flex items-center gap-4">
          <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="lg" />
          <div>
            <p className="text-xs font-medium text-[#15803D]">
              Approved Farmer Workspace · {user.countyName || 'Liberia'}
              {user.districtName ? ` · ${user.districtName}` : ''}
            </p>
            <h2 className="text-2xl font-bold text-[#111C16]">
              Welcome back, {user.fullName}
            </h2>
            <p className="text-xs text-[#4A5D52] mt-0.5">
              {user.organizationName || 'Registered AgriBridge Liberia Producer'} · Live Neon
              PostgreSQL operations overview
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateTab('farms_crops')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Manage Farms</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('production_harvest')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#15803D]" />
            <span>Record Harvest</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('listings_photos')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Publish Produce</span>
          </button>
        </div>
      </section>

      {/* 10 Live Farmer KPI Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => onNavigateTab('farms_crops')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Registered Farms</span>
            <MapPin className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {farms.length}
          </p>
          <p className="text-[11px] text-[#4A5D52]">{stats.activeFarms} active plots</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('farms_crops')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Total Crops</span>
            <Sprout className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {farmCrops.length}
          </p>
          <p className="text-[11px] text-[#4A5D52]">Planting &amp; growing cycles</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('production_harvest')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Active Harvests</span>
            <ClipboardList className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {stats.activeHarvests}
          </p>
          <p className="text-[11px] text-[#4A5D52]">Harvested crop lots</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('production_harvest')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Available Produce</span>
            <Package className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            {stats.totalAvailableProduce.toLocaleString()}
          </p>
          <p className="text-[11px] text-[#4A5D52]">Unsold harvested units</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('listings_photos')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Active Listings</span>
            <ShoppingBag className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {stats.activeListings}
          </p>
          <p className="text-[11px] text-[#4A5D52]">{myListings.length} total market lots</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('offers_orders')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Pending Offers</span>
            <Handshake className="w-3.5 h-3.5 text-[#B45309]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {stats.pendingOffers}
          </p>
          <p className="text-[11px] text-[#4A5D52]">Awaiting response</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('offers_orders')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Active Orders</span>
            <Package className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {stats.activeOrders}
          </p>
          <p className="text-[11px] text-[#4A5D52]">In fulfillment pipeline</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('transport_sales')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Completed Sales</span>
            <Banknote className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {stats.completedSales}
          </p>
          <p className="text-[11px] text-[#4A5D52]">Delivered &amp; finalized</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('transport_sales')}
          className="text-left bg-white border border-[#E2E6DF] rounded-xl p-4 hover:border-[#15803D]/50 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Total Earnings</span>
            <Banknote className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">
            ${settledEarnings.toFixed(2)}
          </p>
          <p className="text-[11px] text-[#4A5D52]">
            Gross ${grossSales.toFixed(2)}
          </p>
        </button>

        <div className="bg-white border border-[#E2E6DF] rounded-xl p-4">
          <div className="flex items-center justify-between text-[#4A5D52]">
            <span className="text-[11px] font-medium">Notifications</span>
            <Bell className="w-3.5 h-3.5 text-[#15803D]" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-1">
            {stats.unreadNotifications}
          </p>
          <p className="text-[11px] text-[#4A5D52]">{notifications.length} total alerts</p>
        </div>
      </section>

      {/* Real-Data Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Crop Yield Comparison Chart */}
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#111C16]">
                Crop Production vs. Available Stock
              </h3>
              <p className="text-xs text-[#4A5D52]">
                Computed directly from your farm crop records in Neon PostgreSQL.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('reports')}
              className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
            >
              Full Report
            </button>
          </div>

          {farmCrops.length === 0 ? (
            <div className="p-6 rounded-lg bg-[#F8F7F0] text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#111C16]">No Crop Yield Data Yet</p>
              <p className="text-xs text-[#4A5D52] max-w-md mx-auto">
                Register a farm plot and add crop cycles to see real yield and stock analytics.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('farms_crops')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
              >
                <span>Add Farm &amp; Crop</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {farmCrops.slice(0, 6).map((crop) => {
                const harvested = Number(crop.actualHarvestedQuantity) || 0;
                const available = Number(crop.availableQuantity) || 0;
                const sold = Number(crop.soldQuantity) || 0;
                const target = Math.max(
                  Number(crop.estimatedProduction) || 0,
                  Number(crop.producedQuantity) || 0,
                  harvested,
                  1
                );
                const scaleBase = maxCropMetric > 0 ? maxCropMetric : target;
                const harvestedPct = Math.min(100, Math.round((harvested / scaleBase) * 100));
                const availPct = Math.min(100, Math.round((available / scaleBase) * 100));

                return (
                  <div key={crop.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#111C16] truncate">
                        {crop.cropName}{' '}
                        <span className="font-normal text-[#4A5D52]">({crop.farmName})</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#4A5D52] shrink-0">
                        Harvested {harvested.toLocaleString()} · Avail {available.toLocaleString()} ·
                        Sold {sold.toLocaleString()} {crop.unit}
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-[#EAEFE7] rounded-full overflow-hidden relative">
                      <div
                        className="h-full bg-[#86EFAC] rounded-full"
                        style={{ width: `${harvestedPct}%` }}
                      />
                      <div
                        className="h-full bg-[#15803D] rounded-full absolute top-0 left-0"
                        style={{ width: `${availPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <div className="flex items-center gap-4 text-[11px] text-[#4A5D52] pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#15803D]" />
                  Available Stock
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#86EFAC]" />
                  Total Harvested
                </span>
              </div>
            </div>
          )}
        </section>

        {/* Financial & Order Fulfillment Pipeline */}
        <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[#111C16]">
                Sales Earnings &amp; Order Pipeline
              </h3>
              <p className="text-xs text-[#4A5D52]">
                Real-time settlement totals and order stage counts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('transport_sales')}
              className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
            >
              Sales Ledger
            </button>
          </div>

          {grossSales <= 0 && stats.activeOrders === 0 && stats.completedSales === 0 ? (
            <div className="p-6 rounded-lg bg-[#F8F7F0] text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#111C16]">No Sales Orders Recorded Yet</p>
              <p className="text-xs text-[#4A5D52] max-w-md mx-auto">
                Publish your harvested produce to the AgriBridge Marketplace so verified buyers can
                submit offers or place orders.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('listings_photos')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
              >
                <span>Create Produce Listing</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#4A5D52]">Confirmed / Settled Payments</span>
                  <span className="font-mono font-bold text-[#15803D]">
                    ${settledEarnings.toFixed(2)}
                  </span>
                </div>
                <div className="h-3 w-full bg-[#EAEFE7] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#15803D] rounded-full"
                    style={{
                      width: `${grossSales > 0 ? Math.round((settledEarnings / grossSales) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#4A5D52]">Pending / Outstanding Balances</span>
                  <span className="font-mono font-bold text-[#B45309]">
                    ${outstandingPayments.toFixed(2)}
                  </span>
                </div>
                <div className="h-3 w-full bg-[#EAEFE7] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#D97706] rounded-full"
                    style={{
                      width: `${grossSales > 0 ? Math.round((outstandingPayments / grossSales) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-[#E2E6DF]">
                <div className="p-2.5 rounded-lg bg-[#FAFBF9] border border-[#E2E6DF]">
                  <p className="text-[11px] text-[#4A5D52]">New</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#111C16]">
                    {stats.orderBreakdown.newConfirmed}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAFBF9] border border-[#E2E6DF]">
                  <p className="text-[11px] text-[#4A5D52]">Preparing</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#111C16]">
                    {stats.orderBreakdown.preparing}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAFBF9] border border-[#E2E6DF]">
                  <p className="text-[11px] text-[#4A5D52]">Dispatched</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#111C16]">
                    {stats.orderBreakdown.dispatched}
                  </p>
                </div>
                <div className="p-2.5 rounded-lg bg-[#FAFBF9] border border-[#E2E6DF]">
                  <p className="text-[11px] text-[#4A5D52]">Completed</p>
                  <p className="text-base font-bold font-mono tabular-nums text-[#15803D]">
                    {stats.orderBreakdown.completed}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Live Notifications Feed */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-[#111C16]">Recent Farmer Notifications</h3>
            <p className="text-xs text-[#4A5D52]">
              Real-time alerts for buyer offers, incoming orders, transport quotes, and settlements.
            </p>
          </div>
          {stats.unreadNotifications > 0 && (
            <button
              type="button"
              onClick={() =>
                void onRunAction(
                  () => apiFetch('/api/notifications/mark-read', { method: 'POST' }),
                  'All notifications marked as read.'
                )
              }
              className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer"
            >
              Mark all read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No notifications yet. Buyer offers, orders, and transport updates will appear here.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6DF]">
            {notifications.slice(0, 6).map((n) => (
              <div key={n.id} className="py-2.5 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[#111C16]">{n.title}</p>
                  <p className="text-xs text-[#4A5D52]">{n.body}</p>
                </div>
                <span
                  className={`text-[11px] font-semibold whitespace-nowrap ${
                    n.isRead ? 'text-[#4A5D52]' : 'text-[#15803D]'
                  }`}
                >
                  {n.isRead ? 'Read' : 'New'}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
