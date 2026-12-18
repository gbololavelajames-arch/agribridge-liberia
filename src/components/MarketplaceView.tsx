import { useMemo, useState } from 'react';
import { ArrowRight, Handshake, Search, ShoppingBag, Sprout, Warehouse } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { RoleCode } from '../shared/liberiaData.ts';
import type {
  AdvisoryItem,
  CooperativeItem,
  CountyItem,
  DistrictItem,
  InputSupplyItem,
  LocalityItem,
  ProduceListingItem,
  UserProfile,
} from '../types/agribridge.ts';
import { QuotationModal } from './transactions/QuotationModal.tsx';
import { UserAvatar } from './UserAvatar.tsx';

const HERO_IMAGE = '/src/assets/images/hero_liberia_market_harvest_1797546082058.jpg';
const COCOA_IMAGE = '/src/assets/images/crop_cocoa_nimba_1796487079951.jpg';
const RICE_IMAGE = '/src/assets/images/crop_rice_bong_1796487079437.jpg';
const LOGISTICS_IMAGE = '/src/assets/images/liberia_freight_depot_1797546083008.jpg';

interface MarketplaceViewProps {
  user: UserProfile | null;
  counties: CountyItem[];
  districts?: DistrictItem[];
  localities?: LocalityItem[];
  listings: ProduceListingItem[];
  supplies: InputSupplyItem[];
  advisories: AdvisoryItem[];
  cooperatives: CooperativeItem[];
  databaseConnected: boolean;
  onOpenAuth: (mode: 'login' | 'register', roleCode?: RoleCode) => void;
  onGoToWorkspace: () => void;
  onRefreshMarketplace: () => Promise<void>;
}

export function MarketplaceView({
  user,
  counties,
  districts = [],
  localities = [],
  listings,
  supplies,
  advisories,
  cooperatives,
  databaseConnected,
  onOpenAuth,
  onGoToWorkspace,
  onRefreshMarketplace,
}: MarketplaceViewProps) {
  const [activeFeed, setActiveFeed] = useState<'produce' | 'supplies' | 'advisories' | 'coops'>(
    'produce'
  );
  const [selectedCountyId, setSelectedCountyId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [orderingListing, setOrderingListing] = useState<ProduceListingItem | null>(null);
  const [orderQty, setOrderQty] = useState('10');
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  const [orderingSupply, setOrderingSupply] = useState<InputSupplyItem | null>(null);
  const [supplyOrderQty, setSupplyOrderQty] = useState('2');
  const [supplyDeliveryLocation, setSupplyDeliveryLocation] = useState('');
  const [placingSupplyOrder, setPlacingSupplyOrder] = useState(false);

  const [quotingListing, setQuotingListing] = useState<ProduceListingItem | null>(null);
  const [offeringListing, setOfferingListing] = useState<ProduceListingItem | null>(null);
  const [offerQty, setOfferQty] = useState('10');
  const [offerPrice, setOfferPrice] = useState('');
  const [offerExpiresAt, setOfferExpiresAt] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [submittingOffer, setSubmittingOffer] = useState(false);

  function trackListingView(listingId: string) {
    void apiFetch(`/api/marketplace/listings/${listingId}/view`, {
      method: 'POST',
      body: JSON.stringify({}),
    }).catch(() => {});
  }

  const [failedLotImages, setFailedLotImages] = useState<Record<string, boolean>>({});
  const [selectedLotImageIdx, setSelectedLotImageIdx] = useState<Record<string, number>>({});

  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const filteredListings = useMemo(() => {
    return listings.filter((l) => {
      const matchesCounty = selectedCountyId === 'all' || l.countyId === selectedCountyId;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        l.cropName.toLowerCase().includes(q) ||
        l.countyName.toLowerCase().includes(q) ||
        (l.sellerName ?? '').toLowerCase().includes(q);
      return matchesCounty && matchesQuery;
    });
  }, [listings, selectedCountyId, searchQuery]);

  const filteredSupplies = useMemo(() => {
    return supplies.filter((s) => {
      const q = searchQuery.trim().toLowerCase();
      return (
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.countyName ?? '').toLowerCase().includes(q)
      );
    });
  }, [supplies, searchQuery]);

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!orderingListing) return;
    setPlacingOrder(true);
    setOrderFeedback(null);
    try {
      const res = await apiFetch<{ order: { orderCode: string; totalValue: string } }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          listingId: orderingListing.id,
          quantity: Number(orderQty),
          deliveryLocation,
        }),
      });
      setOrderFeedback({
        type: 'success',
        text: `Order ${res.order.orderCode} confirmed ($${res.order.totalValue}). Track it in your Workspace.`,
      });
      setOrderingListing(null);
      setDeliveryLocation('');
      await onRefreshMarketplace();
    } catch (err: unknown) {
      setOrderFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to place order.',
      });
    } finally {
      setPlacingOrder(false);
    }
  }

  async function handlePlaceSupplyOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!orderingSupply) return;
    setPlacingSupplyOrder(true);
    setOrderFeedback(null);
    try {
      const res = await apiFetch<{ supplyOrder: { id: string; totalAmount: string } }>(
        '/api/supply-orders',
        {
          method: 'POST',
          body: JSON.stringify({
            productId: orderingSupply.id,
            quantity: Number(supplyOrderQty),
            deliveryLocation: supplyDeliveryLocation,
          }),
        }
      );
      setOrderFeedback({
        type: 'success',
        text: `Input order confirmed ($${res.supplyOrder.totalAmount}) for ${orderingSupply.name}. Track status in your Workspace.`,
      });
      setOrderingSupply(null);
      setSupplyDeliveryLocation('');
      await onRefreshMarketplace();
    } catch (err: unknown) {
      setOrderFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to place input order.',
      });
    } finally {
      setPlacingSupplyOrder(false);
    }
  }

  async function handleSubmitOffer(e: React.FormEvent) {
    e.preventDefault();
    if (!offeringListing) return;
    setSubmittingOffer(true);
    setOrderFeedback(null);
    try {
      await apiFetch('/api/offers', {
        method: 'POST',
        body: JSON.stringify({
          listingId: offeringListing.id,
          offeredQuantity: Number(offerQty),
          offeredPricePerUnit: Number(offerPrice),
          expiresAt: offerExpiresAt,
          message: offerMessage,
        }),
      });
      setOrderFeedback({
        type: 'success',
        text: `Offer sent to ${offeringListing.sellerName ?? 'Farmer'} for ${offeringListing.cropName}. Track responses in your Workspace.`,
      });
      setOfferingListing(null);
      setOfferMessage('');
      setOfferExpiresAt('');
    } catch (err: unknown) {
      setOrderFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit offer.',
      });
    } finally {
      setSubmittingOffer(false);
    }
  }

  return (
    <div className="space-y-12">
      <section className="relative rounded-2xl overflow-hidden border border-[#1E5B42] bg-[#123B2A]">
        <img
          src={HERO_IMAGE}
          alt="Liberian farmers and women traders gathering country rice, plantains, cassava, and cocoa pods along a rural farm road in Liberia"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div className="relative z-10 bg-gradient-to-r from-[#123B2A]/95 via-[#123B2A]/84 to-[#123B2A]/50 p-7 sm:p-12 lg:p-14 text-[#F8F7F0]">
          <div className="max-w-2xl space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#E5AD42]">
              National Agricultural Supply Chain Network · All 15 Counties.
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-white">
              From Our Farms to Every Market.
            </h1>
            <p className="text-sm sm:text-base text-[#E4EDE7] leading-relaxed">
              AgriBridge Liberia connects verified farmers, buyers, transporters, cooperatives,
              input suppliers, warehouses, and county administrators on one national digital
              agricultural trade infrastructure—prioritizing Nimba and Bong as initial launch
              corridors while supporting all 15 counties.
            </p>

            <div className="pt-4 flex flex-wrap items-center gap-3">
              {user ? (
                <button
                  type="button"
                  onClick={onGoToWorkspace}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#16834B] hover:bg-[#1C9959] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <span>Open My Workspace</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', 'farmer')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#16834B] hover:bg-[#1C9959] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  <span>Register Account</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <a
                href="#live-marketplace"
                className="inline-flex items-center px-4 py-3 rounded-lg border border-white/30 bg-[#123B2A]/55 text-sm font-semibold text-[#F8F7F0] hover:bg-white/15 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
              >
                Explore Produce Lots
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
          <p className="text-xs text-[#51635B]">Geographic Coverage</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
            {counties.length} Counties
          </p>
          <p className="text-xs text-[#51635B] mt-1">
            Nimba &amp; Bong launch corridors; nationwide structure
          </p>
        </div>
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
          <p className="text-xs text-[#51635B]">Ecosystem Architecture</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
            9 Roles
          </p>
          <p className="text-xs text-[#51635B] mt-1">Admin-verified accounts &amp; audit logs</p>
        </div>
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
          <p className="text-xs text-[#51635B]">Active Produce Lots</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
            {listings.length}
          </p>
          <p className="text-xs text-[#51635B] mt-1">Approved live produce listings</p>
        </div>
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
          <p className="text-xs text-[#51635B]">Registered Cooperatives</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
            {cooperatives.length}
          </p>
          <p className="text-xs text-[#51635B] mt-1">Approved county farmer unions</p>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <article className="bg-white border border-[#DCE2D8] rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-[4/3] bg-[#E8EFE6] overflow-hidden">
            <img
              src={COCOA_IMAGE}
              alt="Liberian women sorting and drying harvested cocoa pods and beans in Nimba County"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-5 space-y-1.5">
            <p className="text-xs font-medium text-[#16834B]">
              Nimba Launch Corridor · Cocoa &amp; Plantain
            </p>
            <h3 className="text-base font-bold text-[#123B2A]">
              Direct Cooperative Aggregation
            </h3>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Fermented cocoa lots, plantain, and cassava tracked from Sanniquellie and Ganta
              collection centers to Monrovia buyers.
            </p>
          </div>
        </article>

        <article className="bg-white border border-[#DCE2D8] rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-[4/3] bg-[#E8EFE6] overflow-hidden">
            <img
              src={RICE_IMAGE}
              alt="Liberian country paddy rice in hand-woven baskets at a Bong County market"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-5 space-y-1.5">
            <p className="text-xs font-medium text-[#16834B]">
              Bong Launch Corridor · Rice &amp; Vegetables
            </p>
            <h3 className="text-base font-bold text-[#123B2A]">
              Verified Seed-to-Grain Supply
            </h3>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Upland and lowland country rice growers in Suakoko and Gbarnga paired with certified
              inputs and extension advisories.
            </p>
          </div>
        </article>

        <article className="bg-white border border-[#DCE2D8] rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-[4/3] bg-[#E8EFE6] overflow-hidden">
            <img
              src={LOGISTICS_IMAGE}
              alt="Liberian agricultural depot workers loading unmarked produce sacks onto a pickup truck"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-5 space-y-1.5">
            <p className="text-xs font-medium text-[#16834B]">
              All 15 Counties · Freight &amp; Warehousing
            </p>
            <h3 className="text-base font-bold text-[#123B2A]">
              Corridor Freight &amp; Dry Storage
            </h3>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Moisture-checked warehouse lots and scheduled pickup trucks connecting rural
              depots with Red Light and Buchanan ports.
            </p>
          </div>
        </article>
      </section>

      <section id="live-marketplace" className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#123B2A]">Live Agricultural Exchange</h2>
            <p className="text-sm text-[#51635B] mt-1">
              Explore produce listings, farm inputs, extension advisories, and cooperatives from
              verified database accounts across Liberia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAEFE7] rounded-lg">
            {(
              [
                { id: 'produce', label: 'Produce Lots' },
                { id: 'supplies', label: 'Farm Inputs' },
                { id: 'advisories', label: 'Advisories' },
                { id: 'coops', label: 'Cooperatives' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFeed(tab.id)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeFeed === tab.id
                    ? 'bg-white text-[#123B2A] shadow-xs'
                    : 'text-[#51635B] hover:text-[#123B2A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#51635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search crops, counties, or sellers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
            />
          </div>

          <select
            aria-label="Filter by county"
            value={selectedCountyId}
            onChange={(e) => setSelectedCountyId(e.target.value)}
            className="sm:w-64 px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          >
            <option value="all">All 15 Counties</option>
            {counties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.isInitialFocus ? '(Launch Corridor)' : ''}
              </option>
            ))}
          </select>
        </div>

        {orderFeedback && (
          <div
            role="status"
            className={`p-4 rounded-lg border text-sm font-medium ${
              orderFeedback.type === 'success'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
            }`}
          >
            {orderFeedback.text}
          </div>
        )}

        {activeFeed === 'produce' && (
          <>
            {filteredListings.length === 0 ? (
              <div className="bg-white border border-[#DCE2D8] rounded-xl p-8 sm:p-10 text-center space-y-4">
                <Sprout className="w-8 h-8 text-[#16834B] mx-auto" />
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-[#123B2A]">
                    {databaseConnected
                      ? 'No approved produce lots match this view yet'
                      : 'Database connection required to view live produce lots'}
                  </h3>
                  <p className="text-sm text-[#51635B] max-w-lg mx-auto leading-relaxed">
                    Every listing on AgriBridge Liberia comes directly from an approved farmer,
                    cooperative, or warehouse account—prioritizing Nimba and Bong corridors while
                    serving all 15 counties.
                  </p>
                </div>

                <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                  {user ? (
                    <button
                      type="button"
                      onClick={onGoToWorkspace}
                      className="px-5 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] transition-colors cursor-pointer min-h-[44px]"
                    >
                      Open My Workspace
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('register', 'farmer')}
                        className="px-5 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] transition-colors cursor-pointer min-h-[44px]"
                      >
                        Register as a Farmer
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('register', 'buyer')}
                        className="px-5 py-2.5 rounded-lg border border-[#123B2A] bg-white text-[#123B2A] text-xs font-semibold hover:bg-[#F8F7F0] transition-colors cursor-pointer min-h-[44px]"
                      >
                        Join as a Buyer
                      </button>
                    </>
                  )}
                  {(selectedCountyId !== 'all' || searchQuery.trim() !== '') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCountyId('all');
                        setSearchQuery('');
                      }}
                      className="px-4 py-2.5 rounded-lg border border-[#DCE2D8] text-[#51635B] text-xs font-semibold hover:text-[#123B2A] hover:bg-[#F8F7F0] transition-colors cursor-pointer min-h-[44px]"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredListings.map((lot) => {
                  const lotImages = lot.images ?? [];
                  const activeImgIndex = selectedLotImageIdx[lot.id] ?? 0;
                  const activeImgUrl =
                    lotImages[activeImgIndex]?.url ?? lot.primaryImageUrl ?? null;
                  const showPhoto = Boolean(activeImgUrl) && !failedLotImages[lot.id];
                  const isOwnLot = Boolean(user && user.id === lot.sellerId);

                  return (
                    <article
                      key={lot.id}
                      className="bg-white border border-[#E2E6DF] rounded-xl overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        {showPhoto && activeImgUrl ? (
                          <div className="relative aspect-[16/10] bg-[#E8EFE6] overflow-hidden border-b border-[#E2E6DF]">
                            <img
                              src={activeImgUrl}
                              alt={`${lot.cropName} from ${lot.countyName}`}
                              onError={() =>
                                setFailedLotImages((prev) => ({ ...prev, [lot.id]: true }))
                              }
                              className="w-full h-full object-cover"
                            />
                            {lotImages.length > 1 && (
                              <div className="absolute bottom-2 right-2 flex items-center gap-1 bg-black/65 px-2 py-1 rounded-md">
                                {lotImages.map((img, idx) => (
                                  <button
                                    key={img.id}
                                    type="button"
                                    onClick={() =>
                                      setSelectedLotImageIdx((prev) => ({
                                        ...prev,
                                        [lot.id]: idx,
                                      }))
                                    }
                                    aria-label={`View photo ${idx + 1}`}
                                    className={`w-2 h-2 rounded-full cursor-pointer ${
                                      idx === activeImgIndex ? 'bg-white' : 'bg-white/45'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="h-24 bg-[#F3F6F1] border-b border-[#E2E6DF] flex items-center justify-center gap-2 text-xs text-[#4A5D52]">
                            <Sprout className="w-4 h-4 text-[#15803D]" />
                            <span>Verified Harvest Lot · {lot.countyName}</span>
                          </div>
                        )}

                        <div className="p-5 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs text-[#4A5D52]">
                                {lot.countyName} · {lot.qualityGrade}
                                {lot.negotiable !== false ? ' · Negotiable' : ''}
                              </p>
                              <h3 className="text-lg font-bold text-[#111C16] mt-0.5">
                                {lot.cropName}
                              </h3>
                            </div>
                            <p className="text-base font-bold font-mono tabular-nums text-[#15803D] whitespace-nowrap">
                              ${Number(lot.pricePerUnit).toFixed(2)}/{lot.unit}
                            </p>
                          </div>

                          <p className="text-sm text-[#4A5D52] line-clamp-2">
                            {lot.description || 'Harvest ready for direct farm-gate or depot pickup.'}
                          </p>

                          <div className="text-xs font-mono tabular-nums text-[#111C16] pt-1">
                            Available: {Number(lot.quantity).toLocaleString()} {lot.unit}
                            {lot.harvestDate ? ` · Harvested ${lot.harvestDate}` : ''}
                            {lot.pickupLocation ? ` · Pickup: ${lot.pickupLocation}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-4 border-t border-[#E2E6DF] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            name={lot.sellerName ?? 'Verified Grower'}
                            avatarUrl={lot.sellerAvatarUrl ?? null}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#111C16] truncate">
                              {lot.sellerName ?? 'Verified Grower'}
                            </p>
                            <p className="text-[11px] text-[#4A5D52] truncate">
                              {lot.sellerOrg || (lot.sellerRole ?? 'farmer').replace('_', ' ')}
                            </p>
                          </div>
                        </div>

                        {isOwnLot ? (
                          <button
                            type="button"
                            onClick={onGoToWorkspace}
                            className="px-3 py-2 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Manage Lot
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 shrink-0">
                            {lot.negotiable !== false && (
                              <button
                                type="button"
                                onClick={() => {
                                  trackListingView(lot.id);
                                  if (!user) {
                                    onOpenAuth('login');
                                    return;
                                  }
                                  setQuotingListing(lot);
                                  setOrderFeedback(null);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#D4DDD0] text-[#111C16] text-xs font-semibold hover:bg-[#FAFBF9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Handshake className="w-3.5 h-3.5 text-[#15803D]" />
                                <span>Request Quotation</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                trackListingView(lot.id);
                                if (!user) {
                                  onOpenAuth('login');
                                  return;
                                }
                                setOrderingListing(lot);
                                setOrderQty(String(Math.min(Number(lot.quantity) || 10, 10)));
                                setOrderFeedback(null);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              <span>Order</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {activeFeed === 'supplies' && (
          <>
            {filteredSupplies.length === 0 ? (
              <div className="bg-white border border-[#E2E6DF] rounded-xl p-10 text-center space-y-2">
                <p className="text-base font-bold text-[#111C16]">No farm input supplies listed</p>
                <p className="text-sm text-[#4A5D52]">
                  Approved Agricultural Suppliers can publish seeds, fertilizers, and tools from
                  their workspace.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredSupplies.map((item) => (
                  <article
                    key={item.id}
                    className="bg-white border border-[#E2E6DF] rounded-xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-[#4A5D52]">
                          {item.countyName} · {item.category}
                        </p>
                        <h3 className="text-base font-bold text-[#111C16] mt-0.5">{item.name}</h3>
                      </div>
                      <span className="text-sm font-bold font-mono tabular-nums text-[#15803D]">
                        ${Number(item.pricePerUnit).toFixed(2)}/{item.unit}
                      </span>
                    </div>
                    <p className="text-sm text-[#4A5D52]">
                      {item.description || 'Certified agricultural input.'}
                    </p>
                    <div className="pt-3 border-t border-[#E2E6DF] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <UserAvatar
                          name={item.supplierName ?? 'Agri Supplier'}
                          avatarUrl={item.supplierAvatarUrl ?? null}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#111C16] truncate">
                            {item.supplierName ?? 'Agri Supplier'}
                          </p>
                          <p className="text-[11px] font-mono tabular-nums text-[#4A5D52]">
                            {item.stockQuantity} {item.unit}(s) left
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={item.stockQuantity <= 0}
                        onClick={() => {
                          if (!user) {
                            onOpenAuth('login');
                            return;
                          }
                          setOrderingSupply(item);
                          setSupplyOrderQty('1');
                          setOrderFeedback(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{item.stockQuantity > 0 ? 'Order Input' : 'Out of Stock'}</span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {activeFeed === 'advisories' && (
          <>
            {advisories.length === 0 ? (
              <div className="bg-white border border-[#E2E6DF] rounded-xl p-10 text-center space-y-2">
                <p className="text-base font-bold text-[#111C16]">No field advisories published</p>
                <p className="text-sm text-[#4A5D52]">
                  Extension Officers publish seasonal planting, pest, and post-harvest drying
                  guidance here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {advisories.map((adv) => (
                  <article
                    key={adv.id}
                    className="bg-white border border-[#E2E6DF] rounded-xl p-5 space-y-3"
                  >
                    <p className="text-xs text-[#4A5D52] capitalize">
                      {(adv.recordType ?? 'advisory').replace('_', ' ')} · {adv.countyName}
                      {adv.districtName ? ` · ${adv.districtName}` : ''} · {adv.cropOrTopic} ·{' '}
                      {adv.severity}
                    </p>
                    <h3 className="text-base font-bold text-[#111C16]">{adv.subjectName}</h3>
                    <p className="text-sm text-[#4A5D52] leading-relaxed">{adv.notes}</p>
                    <div className="pt-3 border-t border-[#E2E6DF] flex items-center gap-2.5">
                      <UserAvatar
                        name={adv.authorName ?? 'Extension Officer'}
                        avatarUrl={adv.authorAvatarUrl ?? null}
                        size="xs"
                      />
                      <span className="text-xs font-medium text-[#111C16]">
                        {adv.authorName ?? 'Extension Officer'} {adv.authorOrg ? `· ${adv.authorOrg}` : ''}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {activeFeed === 'coops' && (
          <>
            {cooperatives.length === 0 ? (
              <div className="bg-white border border-[#DCE2D8] rounded-xl p-10 text-center space-y-2">
                <Warehouse className="w-7 h-7 text-[#16834B] mx-auto" />
                <p className="text-base font-bold text-[#123B2A]">
                  No registered cooperatives listed yet
                </p>
                <p className="text-sm text-[#51635B]">
                  Approved cooperative leaders can register their farmer union and pooled crops in
                  their workspace.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {cooperatives.map((coop) => (
                  <article
                    key={coop.id}
                    className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-3"
                  >
                    <p className="text-xs font-medium text-[#16834B]">{coop.countyName}</p>
                    <h3 className="text-base font-bold text-[#123B2A]">{coop.name}</h3>
                    <p className="text-sm text-[#51635B]">
                      Focus commodities: {coop.focusCommodities}
                    </p>
                    <div className="pt-3 border-t border-[#E6ECE3] flex items-center gap-2.5">
                      <UserAvatar
                        name={coop.managerName ?? 'Cooperative Lead'}
                        avatarUrl={coop.managerAvatarUrl ?? null}
                        size="xs"
                      />
                      <span className="text-xs font-medium text-[#123B2A]">
                        Managed by {coop.managerName ?? 'Cooperative Lead'}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <section className="bg-white border border-[#DCE2D8] rounded-2xl p-6 sm:p-8 lg:p-10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 border-b border-[#E6ECE3] pb-5">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
              Platform Architecture &amp; Trade Process
            </p>
            <h2 className="text-2xl font-bold text-[#123B2A]">
              How Verification &amp; Agricultural Trade Work
            </h2>
            <p className="text-sm text-[#51635B]">
              Every public profile and marketplace listing passes through account registration,
              administrative review, and county-scoped trade workflows.
            </p>
          </div>
          {!user && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenAuth('register', 'farmer')}
                className="px-4 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] transition-colors cursor-pointer min-h-[40px]"
              >
                Register as a Farmer
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register', 'buyer')}
                className="px-4 py-2.5 rounded-lg border border-[#DCE2D8] text-[#123B2A] text-xs font-semibold hover:bg-[#F8F7F0] transition-colors cursor-pointer min-h-[40px]"
              >
                Join as a Buyer
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <article className="p-5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3] space-y-2">
            <p className="text-xs font-mono font-semibold text-[#16834B]">01. Farmer Registration</p>
            <h3 className="text-base font-bold text-[#123B2A]">Create Your Role Account</h3>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Farmers register with their name, contact number, county, district, town, primary
              crops, and optional cooperative or farm name—starting in Nimba and Bong across all 15
              county directories.
            </p>
          </article>

          <article className="p-5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3] space-y-2">
            <p className="text-xs font-mono font-semibold text-[#16834B]">
              02. Account Verification
            </p>
            <h3 className="text-base font-bold text-[#123B2A]">Admin &amp; Org Approval</h3>
            <p className="text-sm text-[#51635B] leading-relaxed">
              County Administrators or the National Super Administrator review every farm,
              cooperative, buyer, supplier, and transporter application before public listings or
              directory profiles go live.
            </p>
          </article>

          <article className="p-5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3] space-y-2">
            <p className="text-xs font-mono font-semibold text-[#16834B]">
              03. Marketplace Listings
            </p>
            <h3 className="text-base font-bold text-[#123B2A]">Publish Verified Lots</h3>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Approved growers, cooperatives, and warehouses publish harvest quantities, unit
              prices, quality grades, pickup locations, and real produce photos straight from their
              workplace.
            </p>
          </article>

          <article className="p-5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3] space-y-2">
            <p className="text-xs font-mono font-semibold text-[#16834B]">
              04. Buyer–Seller Trade
            </p>
            <h3 className="text-base font-bold text-[#123B2A]">Offers, Orders &amp; Freight</h3>
            <p className="text-sm text-[#51635B] leading-relaxed">
              Verified buyers submit direct orders or negotiated price offers, sellers manage
              preparation through dispatch, and approved haulage operators coordinate delivery to
              market.
            </p>
          </article>
        </div>
      </section>

      {orderingListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePlaceOrder}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#4A5D52]">
                {orderingListing.countyName} · ${Number(orderingListing.pricePerUnit).toFixed(2)}/
                {orderingListing.unit}
              </p>
              <h3 className="text-lg font-bold text-[#111C16] mt-0.5">
                Order {orderingListing.cropName}
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Quantity ({orderingListing.unit}) — Max {orderingListing.quantity}
              </label>
              <input
                type="number"
                min="1"
                max={Number(orderingListing.quantity)}
                required
                value={orderQty}
                onChange={(e) => setOrderQty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Delivery Destination
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Red Light Market Stall 14, Paynesville"
                value={deliveryLocation}
                onChange={(e) => setDeliveryLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-[#E2E6DF]">
              <span className="text-sm font-bold font-mono tabular-nums text-[#111C16]">
                Total: $
                {((Number(orderQty) || 0) * Number(orderingListing.pricePerUnit)).toFixed(2)}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOrderingListing(null)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={placingOrder}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-[#166534] cursor-pointer"
                >
                  {placingOrder ? 'Placing...' : 'Confirm Order'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {orderingSupply && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePlaceSupplyOrder}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#4A5D52]">
                {orderingSupply.category} · ${Number(orderingSupply.pricePerUnit).toFixed(2)}/
                {orderingSupply.unit}
              </p>
              <h3 className="text-lg font-bold text-[#111C16] mt-0.5">
                Order {orderingSupply.name}
              </h3>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Quantity ({orderingSupply.unit}) — Max {orderingSupply.stockQuantity}
              </label>
              <input
                type="number"
                min="1"
                max={orderingSupply.stockQuantity}
                required
                value={supplyOrderQty}
                onChange={(e) => setSupplyOrderQty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Delivery Destination / Farm Location
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Gbarnga Central Depot, Bong County"
                value={supplyDeliveryLocation}
                onChange={(e) => setSupplyDeliveryLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-[#E2E6DF]">
              <span className="text-sm font-bold font-mono tabular-nums text-[#111C16]">
                Total: $
                {((Number(supplyOrderQty) || 0) * Number(orderingSupply.pricePerUnit)).toFixed(2)}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOrderingSupply(null)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={placingSupplyOrder}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-[#166534] cursor-pointer"
                >
                  {placingSupplyOrder ? 'Ordering...' : 'Confirm Input Order'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {offeringListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitOffer}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#4A5D52]">
                {offeringListing.countyName} · Asking ${Number(offeringListing.pricePerUnit).toFixed(2)}/
                {offeringListing.unit}
              </p>
              <h3 className="text-lg font-bold text-[#111C16] mt-0.5">
                Make Offer — {offeringListing.cropName}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1">
                  Quantity ({offeringListing.unit})
                </label>
                <input
                  type="number"
                  min="1"
                  max={Number(offeringListing.quantity)}
                  step="0.1"
                  required
                  value={offerQty}
                  onChange={(e) => setOfferQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111C16] mb-1">
                  Offer USD / {offeringListing.unit}
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="0.01"
                  required
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Valid Until (Optional)
              </label>
              <input
                type="date"
                value={offerExpiresAt}
                onChange={(e) => setOfferExpiresAt(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Message to Farmer
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Ready to pay via MTN MoMo at Ganta collection depot"
                value={offerMessage}
                onChange={(e) => setOfferMessage(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-[#E2E6DF]">
              <span className="text-sm font-bold font-mono tabular-nums text-[#111C16]">
                Offer Total: $
                {((Number(offerQty) || 0) * (Number(offerPrice) || 0)).toFixed(2)}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOfferingListing(null)}
                  className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingOffer}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-[#166534] cursor-pointer"
                >
                  {submittingOffer ? 'Sending...' : 'Send Offer'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
      <QuotationModal
        listing={quotingListing}
        counties={counties}
        districts={districts}
        localities={localities}
        onClose={() => setQuotingListing(null)}
        onSuccess={(msg) => setOrderFeedback({ type: 'success', text: msg })}
      />
    </div>
  );
}
