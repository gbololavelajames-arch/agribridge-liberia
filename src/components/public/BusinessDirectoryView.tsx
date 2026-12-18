import { useMemo, useState } from 'react';
import { Building2, MapPin, Search, X } from 'lucide-react';
import { AGRIBUSINESS_CATEGORIES } from '../../shared/liberiaData.ts';
import type {
  CountyItem,
  DirectoryBusinessItem,
  DistrictItem,
} from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

interface BusinessDirectoryViewProps {
  businesses: DirectoryBusinessItem[];
  counties: CountyItem[];
  districts: DistrictItem[];
  onRegisterBusiness: () => void;
}

export function BusinessDirectoryView({
  businesses,
  counties,
  districts,
  onRegisterBusiness,
}: BusinessDirectoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedCountyId, setSelectedCountyId] = useState('all');
  const [selectedDistrict, setSelectedDistrict] = useState('all');
  const [activeBusiness, setActiveBusiness] = useState<DirectoryBusinessItem | null>(null);

  const availableDistricts = useMemo(() => {
    if (selectedCountyId === 'all') return districts;
    return districts.filter((d) => d.countyId === selectedCountyId);
  }, [districts, selectedCountyId]);

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return businesses.filter((b) => {
      if (selectedCategory !== 'all' && b.businessCategory !== selectedCategory) return false;
      if (selectedCountyId !== 'all' && b.countyId !== selectedCountyId) return false;
      if (
        selectedDistrict !== 'all' &&
        b.districtName.toLowerCase() !== selectedDistrict.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        b.displayName.toLowerCase().includes(q) ||
        b.contactName.toLowerCase().includes(q) ||
        b.businessCategory.toLowerCase().includes(q) ||
        b.countyName.toLowerCase().includes(q) ||
        b.bio.toLowerCase().includes(q)
      );
    });
  }, [businesses, searchQuery, selectedCategory, selectedCountyId, selectedDistrict]);

  return (
    <section className="space-y-8">
      <div className="bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
            National Agribusiness Directory
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#123B2A]">
            Verified Agribusinesses &amp; Institutional Buyers
          </h1>
          <p className="text-sm sm:text-base text-[#51635B] leading-relaxed">
            Browse verified agricultural buyers, produce wholesalers, food processors, agricultural
            retailers, institutional kitchens, and agricultural service companies across Liberia.
          </p>
        </div>

        <button
          type="button"
          onClick={onRegisterBusiness}
          className="px-5 py-3 rounded-lg bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
        >
          Register Agribusiness
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#DCE2D8] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-4 relative">
          <Search className="w-4 h-4 text-[#51635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search businesses, crops, or towns..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#F8F7F0]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          />
        </div>

        <div className="lg:col-span-4">
          <select
            aria-label="Filter by agribusiness category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          >
            <option value="all">All Agribusiness Categories</option>
            {AGRIBUSINESS_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <select
            aria-label="Filter by county"
            value={selectedCountyId}
            onChange={(e) => {
              setSelectedCountyId(e.target.value);
              setSelectedDistrict('all');
            }}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          >
            <option value="all">All Counties</option>
            {counties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <select
            aria-label="Filter by district"
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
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

      {filteredBusinesses.length === 0 ? (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-10 text-center space-y-3">
          <Building2 className="w-8 h-8 text-[#16834B] mx-auto" />
          <h2 className="text-base font-bold text-[#123B2A]">
            No approved agribusiness listings match this filter yet
          </h2>
          <p className="text-sm text-[#51635B] max-w-lg mx-auto">
            Approved institutional buyers, processors, wholesalers, and agricultural service
            companies appear in this directory automatically upon account verification.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBusinesses.map((biz) => (
            <article
              key={biz.id}
              className="bg-white border border-[#DCE2D8] rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <UserAvatar name={biz.displayName} avatarUrl={biz.avatarUrl} size="md" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#16834B] truncate">
                      {biz.businessCategory}
                    </p>
                    <h2 className="text-base font-bold text-[#123B2A] truncate">
                      {biz.displayName}
                    </h2>
                    <p className="text-xs text-[#51635B] flex items-center gap-1 mt-0.5 truncate">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {biz.countyName}
                        {biz.districtName ? ` · ${biz.districtName}` : ''}
                      </span>
                    </p>
                  </div>
                </div>

                <p className="text-sm text-[#51635B] line-clamp-2">
                  {biz.bio || 'Verified agribusiness operating on AgriBridge Liberia.'}
                </p>
              </div>

              <div className="pt-3 border-t border-[#E6ECE3] flex items-center justify-between gap-2">
                <span className="text-xs text-[#51635B] truncate">
                  Contact: {biz.contactName}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveBusiness(biz)}
                  className="px-3 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer whitespace-nowrap shrink-0"
                >
                  View Profile
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {activeBusiness && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={activeBusiness.displayName}
                  avatarUrl={activeBusiness.avatarUrl}
                  size="lg"
                />
                <div>
                  <p className="text-xs font-semibold text-[#16834B]">
                    {activeBusiness.businessCategory}
                  </p>
                  <h3 className="text-xl font-bold text-[#123B2A]">
                    {activeBusiness.displayName}
                  </h3>
                  <p className="text-xs text-[#51635B]">
                    {activeBusiness.countyName}
                    {activeBusiness.districtName ? ` · ${activeBusiness.districtName}` : ''}
                    {activeBusiness.communityName ? ` · ${activeBusiness.communityName}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveBusiness(null)}
                aria-label="Close business profile"
                className="p-2 rounded-lg text-[#51635B] hover:bg-[#F8F7F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#F8F7F0] border border-[#E6ECE3] space-y-2 text-sm text-[#202B27]">
              <p>
                <span className="font-semibold">Representative:</span> {activeBusiness.contactName}
              </p>
              <p className="leading-relaxed">
                {activeBusiness.bio ||
                  'Verified agricultural enterprise registered on AgriBridge Liberia.'}
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveBusiness(null)}
                className="px-4 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
