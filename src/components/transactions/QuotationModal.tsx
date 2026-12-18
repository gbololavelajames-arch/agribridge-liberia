import { useEffect, useMemo, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  CountyItem,
  DistrictItem,
  LocalityItem,
  ProduceListingItem,
} from '../../types/agribridge.ts';

interface QuotationModalProps {
  listing: ProduceListingItem | null;
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function QuotationModal({
  listing,
  counties,
  districts,
  localities,
  onClose,
  onSuccess,
}: QuotationModalProps) {
  const [quantity, setQuantity] = useState('10');
  const [proposedUnitPrice, setProposedUnitPrice] = useState('');
  const [deliveryCountyId, setDeliveryCountyId] = useState('');
  const [deliveryDistrictId, setDeliveryDistrictId] = useState('');
  const [deliveryLocalityId, setDeliveryLocalityId] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!listing) return;
    const avail = Number(listing.quantity) || 1;
    setQuantity(String(Math.min(avail, 10)));
    setProposedUnitPrice(Number(listing.pricePerUnit).toFixed(2));
    setDeliveryCountyId(listing.countyId || '');
    setDeliveryDistrictId('');
    setDeliveryLocalityId('');
    setDeliveryAddress('');
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    setPreferredDeliveryDate(nextWeek);
    setExpiresAt(in14Days);
    setMessage('');
    setError(null);
  }, [listing]);

  const filteredDistricts = useMemo(
    () => districts.filter((d) => d.countyId === deliveryCountyId),
    [districts, deliveryCountyId]
  );

  const filteredLocalities = useMemo(
    () =>
      localities.filter(
        (l) =>
          l.countyId === deliveryCountyId &&
          (!deliveryDistrictId || l.districtId === deliveryDistrictId)
      ),
    [localities, deliveryCountyId, deliveryDistrictId]
  );

  if (!listing) return null;

  const totalEstimate = (Number(quantity) || 0) * (Number(proposedUnitPrice) || 0);

  async function submitQuotation(mode: 'draft' | 'submitted') {
    if (!listing) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ quotation: { referenceCode?: string } }>('/api/quotations', {
        method: 'POST',
        body: JSON.stringify({
          listingId: listing.id,
          quantity: Number(quantity),
          unit: listing.unit,
          proposedUnitPrice: Number(proposedUnitPrice),
          deliveryCountyId: deliveryCountyId || null,
          deliveryDistrictId: deliveryDistrictId || null,
          deliveryLocalityId: deliveryLocalityId || null,
          deliveryAddress,
          preferredDeliveryDate,
          expiresAt,
          message,
          mode,
        }),
      });
      const code = res.quotation?.referenceCode || 'Quotation';
      onSuccess(
        mode === 'draft'
          ? `${code} saved to your draft quotations.`
          : `${code} submitted to ${listing.sellerName || 'the farmer'} for response.`
      );
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save quotation.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-xl bg-white border border-[#DCE2D8] rounded-2xl p-6 space-y-5 my-6">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E6ECE3]">
          <div>
            <p className="text-xs font-semibold text-[#16834B] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Formal Produce Quotation Request</span>
            </p>
            <h3 className="font-display text-lg font-bold text-[#123B2A] mt-0.5">
              Request Quotation — {listing.cropName}
            </h3>
            <p className="text-xs text-[#51635B] mt-0.5">
              Seller: {listing.sellerName || 'Verified Grower'} · Asking $
              {Number(listing.pricePerUnit).toFixed(2)}/{listing.unit} · Available:{' '}
              {Number(listing.quantity).toLocaleString()} {listing.unit}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close quotation dialog"
            className="p-2 rounded-lg text-[#51635B] hover:bg-[#F8F7F0] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#991B1B]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Requested Quantity ({listing.unit})
            </label>
            <input
              type="number"
              min="1"
              step="any"
              max={Number(listing.quantity)}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Proposed Unit Price (USD / {listing.unit})
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={proposedUnitPrice}
              onChange={(e) => setProposedUnitPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Delivery County
            </label>
            <select
              value={deliveryCountyId}
              onChange={(e) => {
                setDeliveryCountyId(e.target.value);
                setDeliveryDistrictId('');
                setDeliveryLocalityId('');
              }}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
            >
              <option value="">Select county</option>
              {counties.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Delivery District
            </label>
            <select
              value={deliveryDistrictId}
              disabled={!deliveryCountyId}
              onChange={(e) => {
                setDeliveryDistrictId(e.target.value);
                setDeliveryLocalityId('');
              }}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B] disabled:opacity-60"
            >
              <option value="">Any / Select district</option>
              {filteredDistricts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Town / Market Locality
            </label>
            <select
              value={deliveryLocalityId}
              disabled={!deliveryCountyId}
              onChange={(e) => setDeliveryLocalityId(e.target.value)}
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B] disabled:opacity-60"
            >
              <option value="">Any / Select locality</option>
              {filteredLocalities.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.localityType})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Delivery Address / Market Point
            </label>
            <input
              type="text"
              placeholder="e.g. Red Light Wholesale Depot, Paynesville"
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Preferred Delivery / Pickup Date
            </label>
            <input
              type="date"
              value={preferredDeliveryDate}
              onChange={(e) => setPreferredDeliveryDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#123B2A] mb-1">
              Quotation Valid Until
            </label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#123B2A] mb-1">
            Quality, Packaging, or Payment Notes
          </label>
          <textarea
            rows={2}
            placeholder="Specify bag weight, moisture condition, inspection or pickup schedule..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
          />
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8F7F0] border border-[#E6ECE3] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-[#51635B]">
              Direct Buyer-to-Farmer Payment Model
            </p>
            <p className="text-base font-bold font-mono tabular-nums text-[#123B2A]">
              Proposed Total: ${totalEstimate.toFixed(2)} USD
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitQuotation('draft')}
              className="px-3.5 py-2 rounded-lg border border-[#DCE2D8] bg-white text-xs font-semibold text-[#123B2A] hover:bg-[#F2F5EF] cursor-pointer"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void submitQuotation('submitted')}
              className="px-4 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Submit Quotation'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
