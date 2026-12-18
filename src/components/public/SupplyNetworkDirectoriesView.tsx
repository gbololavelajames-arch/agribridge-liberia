import { useMemo, useState } from 'react';
import { Building2, Search, Sprout, Truck, Users } from 'lucide-react';
import type { CountyItem, DistrictItem, PublicDirectoriesData } from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

type DirectoryCategory = 'farmers' | 'cooperatives' | 'businesses' | 'transporters';

interface SupplyNetworkDirectoriesViewProps {
  directories: PublicDirectoriesData;
  counties: CountyItem[];
  districts: DistrictItem[];
  initialCategory?: DirectoryCategory;
  onOpenRegister: (roleCode?: 'farmer' | 'buyer' | 'transporter' | 'cooperative') => void;
}

export function SupplyNetworkDirectoriesView({
  directories,
  counties,
  districts,
  initialCategory = 'farmers',
  onOpenRegister,
}: SupplyNetworkDirectoriesViewProps) {
  const [activeCategory, setActiveCategory] = useState<DirectoryCategory>(initialCategory);
  const [selectedCountyId, setSelectedCountyId] = useState('all');
  const [selectedDistrictName, setSelectedDistrictName] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const availableDistricts = useMemo(() => {
    if (selectedCountyId === 'all') return districts;
    return districts.filter((d) => d.countyId === selectedCountyId);
  }, [districts, selectedCountyId]);

  const query = searchQuery.trim().toLowerCase();

  const filteredFarmers = useMemo(
    () =>
      directories.farmers.filter((f) => {
        if (selectedCountyId !== 'all' && f.countyId !== selectedCountyId) return false;
        if (
          selectedDistrictName !== 'all' &&
          f.districtName.toLowerCase() !== selectedDistrictName.toLowerCase()
        ) {
          return false;
        }
        if (!query) return true;
        return (
          f.fullName.toLowerCase().includes(query) ||
          f.organizationName.toLowerCase().includes(query) ||
          f.countyName.toLowerCase().includes(query) ||
          f.crops.some((c) => c.toLowerCase().includes(query))
        );
      }),
    [directories.farmers, selectedCountyId, selectedDistrictName, query]
  );

  const filteredCooperatives = useMemo(
    () =>
      directories.cooperatives.filter((c) => {
        if (selectedCountyId !== 'all' && c.countyId !== selectedCountyId) return false;
        if (
          selectedDistrictName !== 'all' &&
          c.districtName.toLowerCase() !== selectedDistrictName.toLowerCase()
        ) {
          return false;
        }
        if (!query) return true;
        return (
          c.name.toLowerCase().includes(query) ||
          c.focusCommodities.toLowerCase().includes(query) ||
          c.countyName.toLowerCase().includes(query) ||
          c.managerName.toLowerCase().includes(query)
        );
      }),
    [directories.cooperatives, selectedCountyId, selectedDistrictName, query]
  );

  const filteredBusinesses = useMemo(
    () =>
      directories.businesses.filter((b) => {
        if (selectedCountyId !== 'all' && b.countyId !== selectedCountyId) return false;
        if (
          selectedDistrictName !== 'all' &&
          b.districtName.toLowerCase() !== selectedDistrictName.toLowerCase()
        ) {
          return false;
        }
        if (!query) return true;
        return (
          b.displayName.toLowerCase().includes(query) ||
          b.businessCategory.toLowerCase().includes(query) ||
          b.countyName.toLowerCase().includes(query) ||
          b.bio.toLowerCase().includes(query)
        );
      }),
    [directories.businesses, selectedCountyId, selectedDistrictName, query]
  );

  const filteredTransporters = useMemo(
    () =>
      directories.transporters.filter((t) => {
        if (selectedCountyId !== 'all' && t.countyId !== selectedCountyId) return false;
        if (
          selectedDistrictName !== 'all' &&
          t.districtName.toLowerCase() !== selectedDistrictName.toLowerCase()
        ) {
          return false;
        }
        if (!query) return true;
        return (
          t.fullName.toLowerCase().includes(query) ||
          t.organizationName.toLowerCase().includes(query) ||
          t.countyName.toLowerCase().includes(query) ||
          t.vehicles.some(
            (v) =>
              v.vehicleType.toLowerCase().includes(query) ||
              v.operatingArea.toLowerCase().includes(query)
          )
        );
      }),
    [directories.transporters, selectedCountyId, selectedDistrictName, query]
  );

  const cards = [
    {
      id: 'farmers' as const,
      title: 'Farmers',
      subtitle: 'Verified smallholder & commercial growers',
      count: directories.farmers.length,
      icon: Sprout,
    },
    {
      id: 'cooperatives' as const,
      title: 'Cooperatives',
      subtitle: 'Farmer unions & harvest aggregators',
      count: directories.cooperatives.length,
      icon: Users,
    },
    {
      id: 'businesses' as const,
      title: 'Businesses',
      subtitle: 'Agribusiness buyers, suppliers & processors',
      count: directories.businesses.length,
      icon: Building2,
    },
    {
      id: 'transporters' as const,
      title: 'Transport Providers',
      subtitle: 'Freight trucks & county corridor fleets',
      count: directories.transporters.length,
      icon: Truck,
    },
  ];

  return (
    <section className="space-y-8">
      <div className="bg-[#123B2A] text-[#F8F7F0] rounded-2xl p-7 sm:p-10 border border-[#1E5B42]">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#E5AD42]">
          National Agricultural Supply Chain Network · All 15 Counties.
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mt-2">
          National Agricultural Directories
        </h1>
        <p className="text-sm sm:text-base text-[#D7E4DA] mt-3 max-w-2xl leading-relaxed">
          Browse approved farmers, farmer cooperatives, agribusinesses, and transport providers
          across all 15 counties of Liberia—prioritizing Nimba and Bong as initial launch
          corridors. Every profile shown here is verified in our database.
        </p>
      </div>

      {/* 4 Directory Category Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const isSelected = activeCategory === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setActiveCategory(card.id)}
              className={`text-left rounded-xl p-5 border transition-colors cursor-pointer min-h-[112px] flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16834B] ${
                isSelected
                  ? 'bg-[#123B2A] text-[#F8F7F0] border-[#123B2A]'
                  : 'bg-white text-[#202B27] border-[#DCE2D8] hover:border-[#16834B]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className={`w-5 h-5 ${isSelected ? 'text-[#E5AD42]' : 'text-[#16834B]'}`}
                />
                <span
                  className={`text-lg font-mono font-bold tabular-nums ${
                    isSelected ? 'text-[#F8F7F0]' : 'text-[#123B2A]'
                  }`}
                >
                  {card.count}
                </span>
              </div>
              <div className="mt-3">
                <h2 className="text-base font-bold">{card.title}</h2>
                <p
                  className={`text-xs mt-0.5 ${
                    isSelected ? 'text-[#C7D6CD]' : 'text-[#51635B]'
                  }`}
                >
                  {card.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-[#DCE2D8] rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-6 relative">
          <Search className="w-4 h-4 text-[#51635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search verified ${activeCategory}...`}
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#F8F7F0]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          />
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by county"
            value={selectedCountyId}
            onChange={(e) => {
              setSelectedCountyId(e.target.value);
              setSelectedDistrictName('all');
            }}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          >
            <option value="all">All 15 Counties</option>
            {counties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            aria-label="Filter by district"
            value={selectedDistrictName}
            onChange={(e) => setSelectedDistrictName(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          >
            <option value="all">All Districts</option>
            {availableDistricts.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Directory Listing Results */}
      {activeCategory === 'farmers' && (
        <>
          {filteredFarmers.length === 0 ? (
            <DirectoryEmptyState
              title="No approved farmer profiles match this filter yet"
              description="Verified farmers across Liberia's 15 counties appear here once approved by a County Administrator or Super Administrator."
              ctaLabel="Register as Farmer"
              onCta={() => onOpenRegister('farmer')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredFarmers.map((farmer) => (
                <article
                  key={farmer.id}
                  className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-3.5"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={farmer.fullName}
                      avatarUrl={farmer.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[#123B2A] truncate">
                        {farmer.fullName}
                      </h3>
                      <p className="text-xs text-[#51635B] truncate">
                        {farmer.countyName}
                        {farmer.districtName ? ` · ${farmer.districtName}` : ''}
                      </p>
                    </div>
                  </div>
                  {farmer.organizationName && (
                    <p className="text-xs font-semibold text-[#16834B]">
                      {farmer.organizationName}
                    </p>
                  )}
                  <p className="text-sm text-[#51635B] line-clamp-2">
                    {farmer.bio || 'Verified agricultural producer participating in AgriBridge Liberia.'}
                  </p>
                  <div className="pt-3 border-t border-[#E6ECE3] flex items-center justify-between text-xs font-mono tabular-nums text-[#202B27]">
                    <span>
                      {farmer.farmsCount} Farm{farmer.farmsCount === 1 ? '' : 's'} ·{' '}
                      {farmer.activeListingsCount} Active Lot{farmer.activeListingsCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  {farmer.crops.length > 0 && (
                    <p className="text-xs text-[#51635B]">
                      Crops: <span className="text-[#202B27] font-medium">{farmer.crops.slice(0, 4).join(', ')}</span>
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {activeCategory === 'cooperatives' && (
        <>
          {filteredCooperatives.length === 0 ? (
            <DirectoryEmptyState
              title="No approved farmer cooperatives match this filter yet"
              description="Approved cooperative unions and aggregation centers appear here once verified."
              ctaLabel="Register Cooperative"
              onCta={() => onOpenRegister('cooperative')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCooperatives.map((coop) => (
                <article
                  key={coop.id}
                  className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-3"
                >
                  <p className="text-xs text-[#16834B] font-semibold">
                    {coop.countyName}
                    {coop.districtName ? ` · ${coop.districtName}` : ''}
                  </p>
                  <h3 className="text-base font-bold text-[#123B2A]">{coop.name}</h3>
                  <p className="text-xs text-[#51635B]">
                    Commodities: <span className="font-medium text-[#202B27]">{coop.focusCommodities || 'Mixed agricultural crops'}</span>
                  </p>
                  {coop.description && (
                    <p className="text-sm text-[#51635B] line-clamp-2">{coop.description}</p>
                  )}
                  <div className="pt-3 border-t border-[#E6ECE3] flex items-center gap-2.5">
                    <UserAvatar
                      name={coop.managerName}
                      avatarUrl={coop.managerAvatarUrl}
                      size="xs"
                    />
                    <span className="text-xs font-medium text-[#202B27]">
                      Lead: {coop.managerName}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {activeCategory === 'businesses' && (
        <>
          {filteredBusinesses.length === 0 ? (
            <DirectoryEmptyState
              title="No approved agribusinesses match this filter yet"
              description="Verified buyers, processors, wholesalers, and input companies appear here once approved."
              ctaLabel="Register Business Account"
              onCta={() => onOpenRegister('buyer')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredBusinesses.map((biz) => (
                <article
                  key={biz.id}
                  className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      name={biz.displayName}
                      avatarUrl={biz.avatarUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#16834B] truncate">
                        {biz.businessCategory}
                      </p>
                      <h3 className="text-base font-bold text-[#123B2A] truncate">
                        {biz.displayName}
                      </h3>
                      <p className="text-xs text-[#51635B] truncate">
                        {biz.countyName}
                        {biz.districtName ? ` · ${biz.districtName}` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="text-sm text-[#51635B] line-clamp-2">
                    {biz.bio || 'Verified agribusiness buyer or agricultural service provider.'}
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {activeCategory === 'transporters' && (
        <>
          {filteredTransporters.length === 0 ? (
            <DirectoryEmptyState
              title="No approved transport providers match this filter yet"
              description="Verified haulage operators and cargo fleets appear here once approved by an administrator."
              ctaLabel="Register Transport Fleet"
              onCta={() => onOpenRegister('transporter')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredTransporters.map((tr) => (
                <article
                  key={tr.id}
                  className="bg-white border border-[#DCE2D8] rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar name={tr.fullName} avatarUrl={tr.avatarUrl} size="md" />
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-[#123B2A] truncate">
                        {tr.organizationName || tr.fullName}
                      </h3>
                      <p className="text-xs text-[#51635B] truncate">
                        {tr.countyName}
                        {tr.districtName ? ` · ${tr.districtName}` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs font-mono tabular-nums text-[#202B27]">
                    Registered Vehicles: {tr.vehicleCount}
                  </p>
                  {tr.vehicles.length > 0 && (
                    <div className="space-y-1 text-xs text-[#51635B] pt-2 border-t border-[#E6ECE3]">
                      {tr.vehicles.slice(0, 3).map((v) => (
                        <p key={v.id} className="truncate">
                          {v.vehicleType} ({v.carryingCapacity} {v.capacityUnit})
                          {v.operatingArea ? ` · ${v.operatingArea}` : ''}
                        </p>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function DirectoryEmptyState({
  title,
  description,
  ctaLabel,
  onCta,
}: {
  title: string;
  description: string;
  ctaLabel: string;
  onCta: () => void;
}) {
  return (
    <div className="bg-white border border-[#DCE2D8] rounded-xl p-10 text-center space-y-3">
      <h3 className="text-base font-bold text-[#123B2A]">{title}</h3>
      <p className="text-sm text-[#51635B] max-w-lg mx-auto">{description}</p>
      <div className="pt-1">
        <button
          type="button"
          onClick={onCta}
          className="px-5 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] transition-colors cursor-pointer min-h-[44px]"
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}
