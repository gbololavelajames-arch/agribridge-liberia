import { useMemo, useState } from 'react';
import { CheckCircle2, LineChart, Plus, Search } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { MARKET_PRICE_CATEGORIES } from '../../shared/liberiaData.ts';
import type {
  CountyItem,
  MarketPriceObservationItem,
  UserProfile,
} from '../../types/agribridge.ts';

interface MarketPricesViewProps {
  user: UserProfile | null;
  counties: CountyItem[];
  observations: MarketPriceObservationItem[];
  onRefreshPrices: () => Promise<void>;
  onOpenAuth: (mode: 'login' | 'register') => void;
}

export function MarketPricesView({
  user,
  counties,
  observations,
  onRefreshPrices,
  onOpenAuth,
}: MarketPricesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedCountyId, setSelectedCountyId] = useState('all');
  const [showSubmitForm, setShowSubmitForm] = useState(false);

  const [productName, setProductName] = useState('');
  const [categorySlug, setCategorySlug] = useState<string>(MARKET_PRICE_CATEGORIES[0].slug);
  const [countyId, setCountyId] = useState('');
  const [marketLocation, setMarketLocation] = useState('');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [unit, setUnit] = useState('kg');
  const [currency, setCurrency] = useState<'USD' | 'LRD'>('USD');
  const [observationDate, setObservationDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [sourceName, setSourceName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const isVerifier = Boolean(
    user &&
      user.approvalStatus === 'approved' &&
      ['super_admin', 'county_admin', 'extension_officer'].includes(user.roleCode)
  );

  const filteredObservations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return observations.filter((obs) => {
      if (selectedCategory !== 'all' && obs.categorySlug !== selectedCategory) return false;
      if (selectedCountyId !== 'all' && obs.countyId !== selectedCountyId) return false;
      if (!q) return true;
      return (
        obs.productName.toLowerCase().includes(q) ||
        obs.marketLocation.toLowerCase().includes(q) ||
        obs.countyName.toLowerCase().includes(q) ||
        obs.sourceName.toLowerCase().includes(q)
      );
    });
  }, [observations, searchQuery, selectedCategory, selectedCountyId]);

  async function handleSubmitPrice(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch('/api/market-prices', {
        method: 'POST',
        body: JSON.stringify({
          productName,
          categorySlug,
          countyId: countyId || null,
          marketLocation,
          pricePerUnit: Number(pricePerUnit),
          unit,
          currency,
          observationDate,
          sourceName,
          notes,
        }),
      });
      setProductName('');
      setMarketLocation('');
      setPricePerUnit('');
      setNotes('');
      setShowSubmitForm(false);
      setFeedback({
        type: 'success',
        text: 'Market price observation recorded in Neon PostgreSQL.',
      });
      await onRefreshPrices();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save price observation.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerify(id: string) {
    try {
      await apiFetch(`/api/market-prices/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus: 'verified' }),
      });
      await onRefreshPrices();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to verify price observation.',
      });
    }
  }

  return (
    <section className="space-y-8">
      <div className="bg-white border border-[#DCE2D8] rounded-2xl p-7 sm:p-10 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#16834B]">
            National Commodity Reporting
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#123B2A]">
            Market Price Intelligence
          </h1>
          <p className="text-sm sm:text-base text-[#51635B] leading-relaxed">
            Real commodity price observations across Liberian regional markets—showing verified unit
            pricing, market hubs, observation dates, and reporting sources without synthetic
            estimates.
          </p>
        </div>

        {user?.approvalStatus === 'approved' ? (
          <button
            type="button"
            onClick={() => setShowSubmitForm((prev) => !prev)}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>{showSubmitForm ? 'Close Form' : 'Record Market Price'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onOpenAuth(user ? 'login' : 'register')}
            className="px-5 py-3 rounded-lg border border-[#123B2A] text-[#123B2A] text-sm font-semibold hover:bg-[#F8F7F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            Sign In to Report Prices
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-4 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showSubmitForm && user?.approvalStatus === 'approved' && (
        <form
          onSubmit={handleSubmitPrice}
          className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
        >
          <h2 className="text-lg font-bold text-[#123B2A]">
            Submit Verified Commodity Price Observation
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Product Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Parboiled Country Rice"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Crop Category
              </label>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                {MARKET_PRICE_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B27] mb-1">County</label>
              <select
                value={countyId}
                onChange={(e) => setCountyId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                <option value="">National / Multi-County</option>
                {counties.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Market Location
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ganta Central Market"
                value={marketLocation}
                onChange={(e) => setMarketLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-1">
                <label className="block text-xs font-semibold text-[#202B27] mb-1">Currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as 'USD' | 'LRD')}
                  className="w-full px-2.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  <option value="USD">USD</option>
                  <option value="LRD">LRD</option>
                </select>
              </div>
              <div className="col-span-1">
                <label className="block text-xs font-semibold text-[#202B27] mb-1">Price</label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={pricePerUnit}
                  onChange={(e) => setPricePerUnit(e.target.value)}
                  className="w-full px-2.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div className="col-span-1">
                <label className="block text-xs font-semibold text-[#202B27] mb-1">Unit</label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="kg / bag"
                  className="w-full px-2.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Observation Date
              </label>
              <input
                type="date"
                required
                value={observationDate}
                onChange={(e) => setObservationDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Reporting Source
              </label>
              <input
                type="text"
                placeholder="e.g. Nimba Extension Field Desk"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Market Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. 50kg bag farm-gate wholesale rate"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowSubmitForm(false)}
              className="px-4 py-2 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#51635B] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
            >
              {submitting ? 'Saving...' : 'Submit Observation'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white border border-[#DCE2D8] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-6 relative">
          <Search className="w-4 h-4 text-[#51635B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search crop, market hub, county, or reporting source..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#F8F7F0]/60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          />
        </div>

        <div className="lg:col-span-3">
          <select
            aria-label="Filter by crop category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
          >
            <option value="all">All Crop Categories</option>
            {MARKET_PRICE_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3">
          <select
            aria-label="Filter by county"
            value={selectedCountyId}
            onChange={(e) => setSelectedCountyId(e.target.value)}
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
      </div>

      {/* Results Table / Mobile Cards */}
      {filteredObservations.length === 0 ? (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-10 text-center space-y-3">
          <LineChart className="w-8 h-8 text-[#16834B] mx-auto" />
          <h2 className="text-base font-bold text-[#123B2A]">
            No market price observations recorded for this filter yet
          </h2>
          <p className="text-sm text-[#51635B] max-w-lg mx-auto">
            AgriBridge Liberia only publishes real, verified commodity observations submitted from
            county markets and agricultural extension desks—never simulated prices.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden md:block bg-white border border-[#DCE2D8] rounded-xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE2D8] bg-[#F8F7F0] text-xs font-semibold text-[#51635B]">
                  <th className="py-3.5 px-4">Product</th>
                  <th className="py-3.5 px-4">Market Location &amp; County</th>
                  <th className="py-3.5 px-4">Price / Unit</th>
                  <th className="py-3.5 px-4">Observation Date</th>
                  <th className="py-3.5 px-4">Source</th>
                  <th className="py-3.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE3] text-sm">
                {filteredObservations.map((obs) => (
                  <tr key={obs.id} className="hover:bg-[#F8F7F0]/60">
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-[#123B2A]">{obs.productName}</p>
                      <p className="text-xs text-[#51635B] capitalize">
                        {obs.categorySlug.replace('-', ' ')}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-[#202B27]">
                      {obs.marketLocation} · {obs.countyName}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold tabular-nums text-[#16834B]">
                      {obs.currency} {Number(obs.pricePerUnit).toFixed(2)} / {obs.unit}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-[#51635B]">
                      {obs.observationDate}
                    </td>
                    <td className="py-3.5 px-4 text-[#51635B]">{obs.sourceName || obs.submitterName}</td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            obs.verificationStatus === 'verified'
                              ? 'text-[#16834B]'
                              : 'text-[#B45309]'
                          }`}
                        >
                          {obs.verificationStatus === 'verified' ? 'Verified' : 'Submitted'}
                        </span>
                        {isVerifier && obs.verificationStatus !== 'verified' && (
                          <button
                            type="button"
                            onClick={() => void handleVerify(obs.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#123B2A] underline cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Verify</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden grid grid-cols-1 gap-4">
            {filteredObservations.map((obs) => (
              <article
                key={obs.id}
                className="bg-white border border-[#DCE2D8] rounded-xl p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#123B2A]">{obs.productName}</h3>
                    <p className="text-xs text-[#51635B]">
                      {obs.marketLocation} · {obs.countyName}
                    </p>
                  </div>
                  <p className="text-sm font-mono font-bold tabular-nums text-[#16834B]">
                    {obs.currency} {Number(obs.pricePerUnit).toFixed(2)}/{obs.unit}
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs text-[#51635B] pt-2 border-t border-[#E6ECE3]">
                  <span className="font-mono tabular-nums">{obs.observationDate}</span>
                  <span>
                    {obs.verificationStatus === 'verified' ? 'Verified' : 'Submitted'} ·{' '}
                    {obs.sourceName || obs.submitterName}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
