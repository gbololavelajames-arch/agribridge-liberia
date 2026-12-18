import { useMemo, useState } from 'react';
import type {
  AvailableTransporterItem,
  CommissionPolicyItem,
  CountyItem,
  DistrictItem,
  FarmCropItem,
  FarmerSalesSummary,
  FarmItem,
  LocalityItem,
  NotificationItem,
  OfferItem,
  OrderItem,
  PaymentItem,
  ProduceListingItem,
  SupplyOrderItem,
  TransportJobItem,
  UserProfile,
} from '../../types/agribridge.ts';
import { FarmerDashboardTab, type FarmerDashboardJumpTab } from './farmer/FarmerDashboardTab.tsx';
import { FarmerFarmsAndCropsTab } from './farmer/FarmerFarmsAndCropsTab.tsx';
import { FarmerListingsAndPhotosTab } from './farmer/FarmerListingsAndPhotosTab.tsx';
import { FarmerOffersAndOrdersTab } from './farmer/FarmerOffersAndOrdersTab.tsx';
import { FarmerProductionAndHarvestTab } from './farmer/FarmerProductionAndHarvestTab.tsx';
import { FarmerReportsTab } from './farmer/FarmerReportsTab.tsx';
import { FarmerTransportAndSalesTab } from './farmer/FarmerTransportAndSalesTab.tsx';

type FarmerTab = FarmerDashboardJumpTab;

interface FarmerWorkspaceSectionProps {
  user: UserProfile;
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
  farms: FarmItem[];
  farmCrops: FarmCropItem[];
  myListings: ProduceListingItem[];
  offers: OfferItem[];
  quotations?: OfferItem[];
  activePolicy?: CommissionPolicyItem | null;
  orders: OrderItem[];
  supplyOrders: SupplyOrderItem[];
  transportJobs: TransportJobItem[];
  availableTransporters: AvailableTransporterItem[];
  payments: PaymentItem[];
  salesSummary: FarmerSalesSummary | null;
  notifications: NotificationItem[];
  isApproved: boolean;
  activeSection?: string;
  onSelectSection?: (sectionId: string) => void;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
  onRefresh?: () => Promise<void>;
  onFeedback?: (type: 'success' | 'error', text: string) => void;
  onOpenMessage?: (contextType: 'quotation' | 'order', contextId: string) => Promise<void>;
  onViewReceipt?: (receiptId: string) => Promise<void>;
}

function mapSidebarToFarmerTab(section?: string): FarmerTab {
  switch (section) {
    case 'farms':
    case 'crops':
      return 'farms_crops';
    case 'harvest':
      return 'production_harvest';
    case 'listings':
      return 'listings_photos';
    case 'offers_orders':
      return 'offers_orders';
    case 'transport':
    case 'earnings':
      return 'transport_sales';
    case 'reports':
      return 'reports';
    case 'dashboard':
    default:
      return 'dashboard';
  }
}

function mapFarmerTabToSidebar(tab: FarmerTab): string {
  switch (tab) {
    case 'farms_crops':
      return 'farms';
    case 'production_harvest':
      return 'harvest';
    case 'listings_photos':
      return 'listings';
    case 'offers_orders':
      return 'offers_orders';
    case 'transport_sales':
      return 'transport';
    case 'reports':
      return 'reports';
    case 'dashboard':
    default:
      return 'dashboard';
  }
}

export function FarmerWorkspaceSection({
  user,
  counties,
  districts,
  localities,
  farms,
  farmCrops,
  myListings,
  offers,
  quotations,
  activePolicy = null,
  orders,
  supplyOrders,
  transportJobs,
  availableTransporters,
  payments,
  salesSummary,
  notifications,
  isApproved,
  activeSection,
  onSelectSection,
  onRunAction,
  onRefresh,
  onFeedback,
  onOpenMessage,
  onViewReceipt,
}: FarmerWorkspaceSectionProps) {
  const [internalTab, setInternalTab] = useState<FarmerTab>('dashboard');
  const [prefillListingCrop, setPrefillListingCrop] = useState<FarmCropItem | null>(null);
  const [preselectedTransportOrder, setPreselectedTransportOrder] = useState<OrderItem | null>(
    null
  );

  const activeTab: FarmerTab = activeSection ? mapSidebarToFarmerTab(activeSection) : internalTab;

  function setActiveTab(next: FarmerTab) {
    setInternalTab(next);
    if (onSelectSection) {
      onSelectSection(mapFarmerTabToSidebar(next));
    }
  }

  const metrics = useMemo(() => {
    const activeFarmsCount = farms.filter((f) => f.status === 'active').length;
    const totalAvailableStock = farmCrops.reduce(
      (sum, c) => sum + (Number(c.availableQuantity) || 0),
      0
    );
    const pendingOffersCount = (quotations ?? offers).filter(
      (o) =>
        o.sellerId === user.id &&
        ['pending', 'submitted', 'awaiting_farmer_response', 'countered', 'counteroffer_received'].includes(
          o.status
        )
    ).length;
    const activeSalesOrders = orders.filter(
      (o) => o.sellerId === user.id && o.orderStatus !== 'completed' && o.orderStatus !== 'cancelled'
    ).length;
    const activeListingsCount = myListings.filter((l) => l.status === 'active').length;

    return {
      activeFarmsCount,
      totalAvailableStock,
      pendingOffersCount,
      activeSalesOrders,
      activeListingsCount,
    };
  }, [farms, farmCrops, offers, orders, myListings, user.id]);

  const tabs: Array<{ id: FarmerTab; label: string }> = [
    { id: 'dashboard', label: 'Farmer Dashboard' },
    { id: 'farms_crops', label: `My Farm & Crops (${farms.length}/${farmCrops.length})` },
    { id: 'production_harvest', label: 'Harvest & Production' },
    { id: 'listings_photos', label: `Produce Listings (${myListings.length})` },
    {
      id: 'offers_orders',
      label: `Offers & Orders (${metrics.pendingOffersCount + metrics.activeSalesOrders})`,
    },
    { id: 'transport_sales', label: 'Transport & Earnings' },
    { id: 'reports', label: 'Reports & Print' },
  ];

  return (
    <div className="space-y-6">
      {!activeSection && (
        <nav
          aria-label="Farmer workspace modules"
          className="flex items-center gap-1 p-1 bg-[#EAEFE7] rounded-xl overflow-x-auto print:hidden"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-white text-[#111C16] shadow-xs'
                  : 'text-[#4A5D52] hover:text-[#111C16]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      )}

      {activeTab === 'dashboard' && (
        <FarmerDashboardTab
          user={user}
          farms={farms}
          farmCrops={farmCrops}
          myListings={myListings}
          offers={offers}
          orders={orders}
          salesSummary={salesSummary}
          notifications={notifications}
          onNavigateTab={setActiveTab}
          onRunAction={onRunAction}
        />
      )}

      {activeTab === 'farms_crops' && (
        <FarmerFarmsAndCropsTab
          user={user}
          counties={counties}
          districts={districts}
          localities={localities}
          farms={farms}
          farmCrops={farmCrops}
          isApproved={isApproved}
          onRunAction={onRunAction}
        />
      )}

      {activeTab === 'production_harvest' && (
        <FarmerProductionAndHarvestTab
          farmCrops={farmCrops}
          isApproved={isApproved}
          onRunAction={onRunAction}
          onPublishCropToListing={(crop) => {
            setPrefillListingCrop(crop);
            setActiveTab('listings_photos');
          }}
        />
      )}

      {activeTab === 'listings_photos' && (
        <FarmerListingsAndPhotosTab
          user={user}
          counties={counties}
          farms={farms}
          farmCrops={farmCrops}
          myListings={myListings}
          isApproved={isApproved}
          prefillCrop={prefillListingCrop}
          onClearPrefill={() => setPrefillListingCrop(null)}
          onRunAction={onRunAction}
        />
      )}

      {activeTab === 'offers_orders' && (
        <FarmerOffersAndOrdersTab
          user={user}
          offers={offers}
          quotations={quotations}
          activePolicy={activePolicy}
          orders={orders}
          supplyOrders={supplyOrders}
          isApproved={isApproved}
          onRunAction={onRunAction}
          onRefresh={onRefresh}
          onFeedback={onFeedback}
          onOpenMessage={onOpenMessage}
          onViewReceipt={onViewReceipt}
          onRequestTransportForOrder={(order) => {
            setPreselectedTransportOrder(order);
            setActiveTab('transport_sales');
          }}
        />
      )}

      {activeTab === 'transport_sales' && (
        <FarmerTransportAndSalesTab
          user={user}
          orders={orders}
          transportJobs={transportJobs}
          availableTransporters={availableTransporters}
          payments={payments}
          salesSummary={salesSummary}
          isApproved={isApproved}
          preselectedOrder={preselectedTransportOrder}
          onClearPreselectedOrder={() => setPreselectedTransportOrder(null)}
          onRunAction={onRunAction}
        />
      )}

      {activeTab === 'reports' && (
        <FarmerReportsTab
          user={user}
          farms={farms}
          farmCrops={farmCrops}
          myListings={myListings}
          orders={orders}
          payments={payments}
          salesSummary={salesSummary}
        />
      )}
    </div>
  );
}
