import { useEffect, useState } from 'react';
import { Camera, ImagePlus, Pencil, Plus, Sprout, Trash2, X } from 'lucide-react';
import { apiFetch } from '../../../lib/api.ts';
import { processProductImageFile } from '../../../lib/imageUtils.ts';
import type {
  CountyItem,
  FarmCropItem,
  FarmItem,
  ProduceListingItem,
  UserProfile,
} from '../../../types/agribridge.ts';

interface FarmerListingsAndPhotosTabProps {
  user: UserProfile;
  counties: CountyItem[];
  farms: FarmItem[];
  farmCrops: FarmCropItem[];
  myListings: ProduceListingItem[];
  isApproved: boolean;
  prefillCrop: FarmCropItem | null;
  onClearPrefill: () => void;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

interface PendingPhotoDraft {
  id: string;
  imageDataUrl: string;
  caption: string;
}

export function FarmerListingsAndPhotosTab({
  user,
  counties,
  farms,
  farmCrops,
  myListings,
  isApproved,
  prefillCrop,
  onClearPrefill,
  onRunAction,
}: FarmerListingsAndPhotosTabProps) {
  const defaultCountyId = user.countyId ?? counties[0]?.id ?? '';

  // Create Listing state
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [selectedCropId, setSelectedCropId] = useState('');
  const [cropName, setCropName] = useState('');
  const [cropCategory, setCropCategory] = useState('cash-crops');
  const [cropQty, setCropQty] = useState('250');
  const [cropUnit, setCropUnit] = useState('kg');
  const [cropPrice, setCropPrice] = useState('2.40');
  const [cropGrade, setCropGrade] = useState('Grade A');
  const [cropCountyId, setCropCountyId] = useState(defaultCountyId);
  const [harvestDate, setHarvestDate] = useState('');
  const [pickupLocation, setPickupLocation] = useState(
    user.communityName || user.districtName || ''
  );
  const [negotiable, setNegotiable] = useState(true);
  const [cropDescription, setCropDescription] = useState('');
  const [initialPhotos, setInitialPhotos] = useState<PendingPhotoDraft[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);

  // Edit Listing modal state
  const [editingListing, setEditingListing] = useState<ProduceListingItem | null>(null);
  const [editCropName, setEditCropName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editPickupLocation, setEditPickupLocation] = useState('');
  const [editNegotiable, setEditNegotiable] = useState(true);
  const [editDescription, setEditDescription] = useState('');

  // Photo Gallery modal state
  const [photoModalListingId, setPhotoModalListingId] = useState<string | null>(null);
  const [newPhotoCaption, setNewPhotoCaption] = useState('');
  const [uploadingModalPhoto, setUploadingModalPhoto] = useState(false);
  const [modalPhotoError, setModalPhotoError] = useState<string | null>(null);

  const photoModalListing =
    myListings.find((l) => l.id === photoModalListingId) ?? null;

  useEffect(() => {
    if (!prefillCrop) return;
    setSelectedFarmId(prefillCrop.farmId);
    setSelectedCropId(prefillCrop.id);
    setCropName(prefillCrop.cropName);
    setCropCategory(prefillCrop.categorySlug || 'grains-cereals');
    const avail = Number(prefillCrop.availableQuantity || 0);
    setCropQty(avail > 0 ? String(avail) : '100');
    setCropUnit(prefillCrop.unit || 'kg');
    setHarvestDate(prefillCrop.harvestDate || '');
    const linkedFarm = farms.find((f) => f.id === prefillCrop.farmId);
    if (linkedFarm?.countyId) setCropCountyId(linkedFarm.countyId);
    if (prefillCrop.farmLocation || linkedFarm?.communityName) {
      setPickupLocation(prefillCrop.farmLocation || linkedFarm?.communityName || '');
    }
    onClearPrefill();
  }, [prefillCrop, farms, onClearPrefill]);

  async function handleAddDraftPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setPhotoError(null);
    const remainingSlots = 4 - initialPhotos.length;
    if (remainingSlots <= 0) {
      setPhotoError('Maximum 4 photographs per produce listing.');
      return;
    }

    const picked = Array.from(files).slice(0, remainingSlots);
    const processed: PendingPhotoDraft[] = [];
    try {
      for (const f of picked) {
        const imageDataUrl = await processProductImageFile(f);
        processed.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          imageDataUrl,
          caption: f.name.replace(/\.[^.]+$/, '').slice(0, 60),
        });
      }
      setInitialPhotos((prev) => [...prev, ...processed].slice(0, 4));
    } catch (err: unknown) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to process selected image.');
    }
  }

  async function handleUploadModalPhoto(files: FileList | null) {
    if (!files || files.length === 0 || !photoModalListing) return;
    setModalPhotoError(null);
    setUploadingModalPhoto(true);
    try {
      const imageDataUrl = await processProductImageFile(files[0]);
      await onRunAction(async () => {
        await apiFetch(`/api/listings/${photoModalListing.id}/images`, {
          method: 'POST',
          body: JSON.stringify({
            imageDataUrl,
            caption: newPhotoCaption.trim(),
          }),
        });
        setNewPhotoCaption('');
      }, `Added photograph to ${photoModalListing.cropName}.`);
    } catch (err: unknown) {
      setModalPhotoError(err instanceof Error ? err.message : 'Unable to upload produce photo.');
    } finally {
      setUploadingModalPhoto(false);
    }
  }

  function openEditListing(l: ProduceListingItem) {
    setEditingListing(l);
    setEditCropName(l.cropName);
    setEditQty(String(l.quantity));
    setEditPrice(String(l.pricePerUnit));
    setEditGrade(l.qualityGrade);
    setEditPickupLocation(l.pickupLocation || l.communityName || '');
    setEditNegotiable(l.negotiable ?? true);
    setEditDescription(l.description);
  }

  return (
    <div className="space-y-6">
      {/* Publish Harvest Lot + Product Photos */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void onRunAction(async () => {
            await apiFetch('/api/listings', {
              method: 'POST',
              body: JSON.stringify({
                countyId: cropCountyId || counties[0]?.id,
                farmId: selectedFarmId || null,
                farmCropId: selectedCropId || null,
                cropName,
                categorySlug: cropCategory,
                quantity: Number(cropQty),
                unit: cropUnit,
                pricePerUnit: Number(cropPrice),
                negotiable,
                qualityGrade: cropGrade,
                harvestDate,
                pickupLocation,
                description: cropDescription,
                initialImages: initialPhotos.map((p) => ({
                  imageDataUrl: p.imageDataUrl,
                  caption: p.caption,
                })),
              }),
            });
            setCropName('');
            setCropDescription('');
            setSelectedCropId('');
            setInitialPhotos([]);
          }, 'Harvest listing and photographs published to Marketplace.');
        }}
        className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#111C16]">Publish Produce Listing</h2>
            <p className="text-xs text-[#4A5D52]">
              Publish a harvest lot with up to 4 real produce photographs, negotiable pricing, and
              optional link to your farm crop inventory.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Link Farm Plot (Optional)
            </label>
            <select
              value={selectedFarmId}
              onChange={(e) => {
                const nextFarmId = e.target.value;
                setSelectedFarmId(nextFarmId);
                const farm = farms.find((f) => f.id === nextFarmId);
                if (farm?.countyId) setCropCountyId(farm.countyId);
                if (farm) {
                  setPickupLocation(
                    [farm.communityName, farm.districtName].filter(Boolean).join(', ') || farm.name
                  );
                }
              }}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
            >
              <option value="">Independent / Unlinked</option>
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Link Crop Stock (Optional)
            </label>
            <select
              value={selectedCropId}
              onChange={(e) => {
                const cid = e.target.value;
                setSelectedCropId(cid);
                const crop = farmCrops.find((c) => c.id === cid);
                if (crop) {
                  setSelectedFarmId(crop.farmId);
                  setCropName(crop.cropName);
                  setCropCategory(crop.categorySlug || 'grains-cereals');
                  setCropUnit(crop.unit || 'kg');
                  if (Number(crop.availableQuantity) > 0) {
                    setCropQty(crop.availableQuantity);
                  }
                  if (crop.harvestDate) setHarvestDate(crop.harvestDate);
                  const farm = farms.find((f) => f.id === crop.farmId);
                  if (farm?.countyId) setCropCountyId(farm.countyId);
                }
              }}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
            >
              <option value="">No linked crop record</option>
              {farmCrops.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.cropName} ({Number(c.availableQuantity || 0)} {c.unit} avail)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">County</label>
            <select
              value={cropCountyId}
              onChange={(e) => setCropCountyId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
            >
              {counties.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Produce / Crop Title
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Fermented Grade A Cocoa Beans"
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">Category</label>
            <select
              value={cropCategory}
              onChange={(e) => setCropCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
            >
              <option value="cash-crops">Cash Crops (Cocoa/Coffee)</option>
              <option value="grains-cereals">Grains &amp; Cereals</option>
              <option value="roots-tubers">Roots &amp; Tubers</option>
              <option value="vegetables">Vegetables &amp; Greens</option>
              <option value="palm-oil">Palm Oil &amp; Derivatives</option>
            </select>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Quantity</label>
              <input
                type="number"
                min="1"
                step="0.1"
                required
                value={cropQty}
                onChange={(e) => setCropQty(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>
            <div className="w-24">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Unit</label>
              <select
                value={cropUnit}
                onChange={(e) => setCropUnit(e.target.value)}
                className="w-full px-2.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                <option value="kg">kg</option>
                <option value="bag">bag</option>
                <option value="ton">ton</option>
                <option value="gallon">gallon</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Asking Price (USD / {cropUnit})
            </label>
            <input
              type="number"
              step="0.01"
              min="0.1"
              required
              value={cropPrice}
              onChange={(e) => setCropPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Quality Grade
            </label>
            <input
              type="text"
              placeholder="Grade A"
              value={cropGrade}
              onChange={(e) => setCropGrade(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Harvest Date (Optional)
            </label>
            <input
              type="date"
              value={harvestDate}
              onChange={(e) => setHarvestDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Pickup Location / Depot
            </label>
            <input
              type="text"
              placeholder="e.g. Ganta Cooperative Store, Nimba"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-2">
            <label className="block text-xs font-semibold text-[#111C16] mb-1">
              Lot Description &amp; Quality Notes
            </label>
            <input
              type="text"
              placeholder="Moisture content, packaging (e.g. 50kg jute sacks), and road access"
              value={cropDescription}
              onChange={(e) => setCropDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
            />
          </div>
        </div>

        {/* Product Image Picker */}
        <div className="p-4 rounded-xl border border-dashed border-[#C7D3C2] bg-[#FAFBF9] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#111C16]">
                Produce Photographs ({initialPhotos.length}/4)
              </p>
              <p className="text-[11px] text-[#4A5D52]">
                Upload real JPG, PNG, or WebP photos of your harvest lot so buyers can inspect
                quality before ordering.
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#D4DDD0] bg-white text-xs font-semibold text-[#111C16] hover:bg-[#F3F6F1] cursor-pointer self-start">
              <ImagePlus className="w-3.5 h-3.5 text-[#15803D]" />
              <span>Add Photo</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => {
                  void handleAddDraftPhotos(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          {photoError && <p className="text-xs text-[#991B1B] font-medium">{photoError}</p>}

          {initialPhotos.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {initialPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="bg-white border border-[#E2E6DF] rounded-lg overflow-hidden"
                >
                  <div className="relative aspect-[4/3] bg-[#EAEFE7]">
                    <img
                      src={photo.imageDataUrl}
                      alt={photo.caption || 'Draft produce preview'}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setInitialPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                      }
                      aria-label="Remove photograph"
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Caption..."
                    value={photo.caption}
                    onChange={(e) =>
                      setInitialPhotos((prev) =>
                        prev.map((p) =>
                          p.id === photo.id ? { ...p, caption: e.target.value } : p
                        )
                      )
                    }
                    className="w-full px-2 py-1.5 text-[11px] border-t border-[#E2E6DF] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-[#111C16] cursor-pointer">
            <input
              type="checkbox"
              checked={negotiable}
              onChange={(e) => setNegotiable(e.target.checked)}
              className="rounded border-[#D4DDD0] text-[#15803D]"
            />
            <span>Allow buyers to submit price offers &amp; counter-negotiations</span>
          </label>

          <button
            type="submit"
            disabled={!isApproved}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Publish to Marketplace</span>
          </button>
        </div>
      </form>

      {/* My Produce Listings Manager */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111C16]">
            My Produce Listings ({myListings.length})
          </h3>
          <p className="text-xs text-[#4A5D52]">
            Upload or remove produce photos, edit pricing and quantities, mark lots sold out, or
            deactivate/reactivate availability.
          </p>
        </div>

        {myListings.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No produce listings published yet. Use Publish Produce Listing above to list harvests.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6DF]">
            {myListings.map((l) => {
              const photoCount = l.images?.length ?? 0;
              return (
                <div
                  key={l.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-20 h-16 rounded-lg border border-[#E2E6DF] bg-[#F3F6F1] overflow-hidden shrink-0 flex items-center justify-center">
                      {l.primaryImageUrl ? (
                        <img
                          src={l.primaryImageUrl}
                          alt={l.cropName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Sprout className="w-5 h-5 text-[#4A5D52]" />
                      )}
                    </div>

                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-[#111C16]">
                        {l.cropName} ·{' '}
                        <span className="font-mono tabular-nums text-[#15803D]">
                          ${Number(l.pricePerUnit).toFixed(2)}/{l.unit}
                        </span>
                      </p>
                      <p className="text-xs text-[#4A5D52]">
                        {l.countyName} ·{' '}
                        <span className="font-mono tabular-nums">
                          {Number(l.quantity).toLocaleString()} {l.unit}
                        </span>{' '}
                        remaining · {l.qualityGrade} · {l.negotiable ? 'Negotiable' : 'Fixed Price'}{' '}
                        · Status:{' '}
                        <span
                          className={`font-semibold ${
                            l.status === 'active'
                              ? 'text-[#15803D]'
                              : l.status === 'suspended'
                                ? 'text-[#991B1B]'
                                : 'text-[#B45309]'
                          }`}
                        >
                          {l.status}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#4A5D52]">
                        Photographs: <span className="font-mono">{photoCount}/4</span>
                        {l.pickupLocation ? ` · Pickup: ${l.pickupLocation}` : ''}
                        {l.description ? ` · ${l.description}` : ''}
                      </p>
                      {l.moderationReason && (
                        <p className="text-xs text-[#991B1B]">Admin Note: {l.moderationReason}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={l.status === 'suspended'}
                      onClick={() => {
                        setPhotoModalListingId(l.id);
                        setModalPhotoError(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] disabled:opacity-40 cursor-pointer"
                    >
                      <Camera className="w-3 h-3 text-[#15803D]" />
                      <span>Photos ({photoCount})</span>
                    </button>

                    <button
                      type="button"
                      disabled={l.status === 'suspended'}
                      onClick={() => openEditListing(l)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] disabled:opacity-40 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>

                    {l.status !== 'sold_out' && l.status !== 'suspended' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onRunAction(
                            () =>
                              apiFetch(`/api/listings/${l.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'sold_out' }),
                              }),
                            `${l.cropName} marked as sold out.`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#4A5D52] hover:bg-[#FAFBF9] cursor-pointer"
                      >
                        Mark Sold Out
                      </button>
                    )}

                    {l.status !== 'suspended' && (
                      <button
                        type="button"
                        onClick={() =>
                          void onRunAction(
                            () =>
                              apiFetch(`/api/listings/${l.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({
                                  status: l.status === 'active' ? 'inactive' : 'active',
                                }),
                              }),
                            l.status === 'active'
                              ? `${l.cropName} deactivated.`
                              : `${l.cropName} reactivated.`
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
                      >
                        {l.status === 'active' ? 'Deactivate' : 'Reactivate'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () => apiFetch(`/api/listings/${l.id}`, { method: 'DELETE' }),
                          `Removed listing ${l.cropName}.`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5D3D0] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Edit Listing Dialog */}
      {editingListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/listings/${editingListing.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    cropName: editCropName,
                    quantity: Number(editQty),
                    pricePerUnit: Number(editPrice),
                    qualityGrade: editGrade,
                    pickupLocation: editPickupLocation,
                    negotiable: editNegotiable,
                    description: editDescription,
                  }),
                });
                setEditingListing(null);
              }, `Updated listing ${editCropName}.`);
            }}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#111C16]">Edit Produce Listing</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Crop Name</label>
                <input
                  type="text"
                  required
                  value={editCropName}
                  onChange={(e) => setEditCropName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Quantity ({editingListing.unit})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    required
                    value={editQty}
                    onChange={(e) => setEditQty(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    USD Price / {editingListing.unit}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Quality Grade</label>
                <input
                  type="text"
                  value={editGrade}
                  onChange={(e) => setEditGrade(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Pickup Location</label>
                <input
                  type="text"
                  placeholder="e.g. Ganta Depot"
                  value={editPickupLocation}
                  onChange={(e) => setEditPickupLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#111C16] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editNegotiable}
                  onChange={(e) => setEditNegotiable(e.target.checked)}
                />
                <span>Accept buyer price offers</span>
              </label>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingListing(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Save Listing
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Product Photos Gallery Modal */}
      {photoModalListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#4A5D52]">
                  {photoModalListing.countyName} · {(photoModalListing.images ?? []).length}/4 Photos
                </p>
                <h3 className="text-lg font-bold text-[#111C16]">
                  Manage Produce Photos — {photoModalListing.cropName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalListingId(null)}
                className="p-1.5 rounded-lg border border-[#E2E6DF] text-[#4A5D52] hover:bg-[#FAFBF9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(photoModalListing.images ?? []).length === 0 ? (
              <div className="p-6 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9] text-center text-xs text-[#4A5D52]">
                No produce photographs uploaded yet for this lot. Upload up to 4 real images below.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {(photoModalListing.images ?? []).map((img) => (
                  <div
                    key={img.id}
                    className="border border-[#E2E6DF] rounded-lg overflow-hidden bg-[#FAFBF9]"
                  >
                    <div className="relative aspect-[4/3] bg-[#EAEFE7]">
                      <img
                        src={img.url}
                        alt={img.caption || photoModalListing.cropName}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void onRunAction(
                            () =>
                              apiFetch(
                                `/api/listings/${photoModalListing.id}/images/${img.id}`,
                                { method: 'DELETE' }
                              ),
                            'Produce photograph removed.'
                          )
                        }
                        aria-label="Delete photograph"
                        className="absolute top-1.5 right-1.5 px-2 py-1 rounded bg-black/70 text-white text-[10px] font-semibold hover:bg-black cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    {img.caption && (
                      <p className="px-2.5 py-1.5 text-[11px] text-[#4A5D52] truncate">
                        {img.caption}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {(photoModalListing.images ?? []).length < 4 && (
              <div className="p-4 rounded-lg border border-dashed border-[#C7D3C2] bg-[#FAFBF9] space-y-2.5">
                <input
                  type="text"
                  placeholder="Optional caption (e.g. Sun-dried Grade A beans in 50kg sacks)"
                  value={newPhotoCaption}
                  onChange={(e) => setNewPhotoCaption(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#D4DDD0] bg-white"
                />
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{uploadingModalPhoto ? 'Uploading...' : 'Upload Photograph'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingModalPhoto}
                    className="sr-only"
                    onChange={(e) => {
                      void handleUploadModalPhoto(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </label>
                {modalPhotoError && (
                  <p className="text-xs text-[#991B1B] font-medium">{modalPhotoError}</p>
                )}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPhotoModalListingId(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D4DDD0] text-[#111C16] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
