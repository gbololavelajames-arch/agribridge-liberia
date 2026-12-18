import { useMemo, useState } from 'react';
import {
  Camera,
  ClipboardList,
  Eye,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../../lib/api.ts';
import { processProductImageFile } from '../../../lib/imageUtils.ts';
import type {
  CountyItem,
  DistrictItem,
  FarmCropItem,
  FarmItem,
  LocalityItem,
  UserProfile,
} from '../../../types/agribridge.ts';

interface FarmerFarmsAndCropsTabProps {
  user: UserProfile;
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
  farms: FarmItem[];
  farmCrops: FarmCropItem[];
  isApproved: boolean;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

interface PendingFarmPhoto {
  id: string;
  imageDataUrl: string;
  caption: string;
}

const CROP_CATEGORIES = [
  { slug: 'cash-crops', label: 'Cash Crops (Cocoa / Coffee)' },
  { slug: 'grains-cereals', label: 'Grains & Cereals' },
  { slug: 'roots-tubers', label: 'Roots & Tubers' },
  { slug: 'vegetables', label: 'Vegetables & Greens' },
  { slug: 'palm-oil', label: 'Palm Oil & Derivatives' },
];

const LIBERIAN_CROP_PRESETS = [
  'Country Rice',
  'Upland Rice',
  'Swamp Rice',
  'Cassava',
  'Cocoa',
  'Coffee',
  'Maize',
  'Oil Palm',
  'Plantain',
  'Banana',
  'Yam',
  'Vegetables (Pepper / Okra / Eggplant)',
];

const CROP_STATUSES = ['planted', 'growing', 'harvested', 'completed', 'failed'];

const CROP_CONDITIONS = [
  'Healthy',
  'Flowering',
  'Ready for Harvest',
  'Needs Water',
  'Pest Watch',
  'Stressed',
];

const FARM_ACTIVITY_TYPES = [
  'Land Clearing',
  'Planting',
  'Weeding',
  'Fertilizer Application',
  'Irrigation',
  'Pruning',
  'Pest Control',
  'Field Inspection',
];

export function FarmerFarmsAndCropsTab({
  user,
  counties,
  districts,
  localities,
  farms,
  farmCrops,
  isApproved,
  onRunAction,
}: FarmerFarmsAndCropsTabProps) {
  const defaultCountyId = user.countyId ?? counties[0]?.id ?? '';

  // Register Farm state
  const [farmName, setFarmName] = useState('');
  const [farmSizeAcres, setFarmSizeAcres] = useState('5.0');
  const [farmCropsText, setFarmCropsText] = useState('Cocoa, Upland Rice');
  const [farmOwnership, setFarmOwnership] = useState('Smallholder Family Plot');
  const [farmCountyId, setFarmCountyId] = useState(defaultCountyId);
  const [farmDistrictId, setFarmDistrictId] = useState('');
  const [farmLocalityId, setFarmLocalityId] = useState('');
  const [initialFarmPhotos, setInitialFarmPhotos] = useState<PendingFarmPhoto[]>([]);
  const [farmPhotoError, setFarmPhotoError] = useState<string | null>(null);

  // Farm Details Modal (view details, photos, activities)
  const [detailFarmId, setDetailFarmId] = useState<string | null>(null);
  const [modalFarmPhotoError, setModalFarmPhotoError] = useState<string | null>(null);
  const [newFarmPhotoCaption, setNewFarmPhotoCaption] = useState('');
  const [uploadingFarmPhoto, setUploadingFarmPhoto] = useState(false);
  const [activityType, setActivityType] = useState(FARM_ACTIVITY_TYPES[0]);
  const [activityDate, setActivityDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activityNotes, setActivityNotes] = useState('');

  // Edit Farm modal state
  const [editingFarm, setEditingFarm] = useState<FarmItem | null>(null);
  const [editFarmName, setEditFarmName] = useState('');
  const [editFarmCountyId, setEditFarmCountyId] = useState('');
  const [editFarmDistrictId, setEditFarmDistrictId] = useState('');
  const [editFarmLocalityId, setEditFarmLocalityId] = useState('');
  const [editFarmAcres, setEditFarmAcres] = useState('');
  const [editFarmCrops, setEditFarmCrops] = useState('');
  const [editFarmOwnership, setEditFarmOwnership] = useState('');

  // Register Crop state
  const activeFarms = useMemo(() => farms.filter((f) => f.status === 'active'), [farms]);
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [cropName, setCropName] = useState('');
  const [categorySlug, setCategorySlug] = useState('grains-cereals');
  const [plantingDate, setPlantingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expectedHarvestDate, setExpectedHarvestDate] = useState('');
  const [plantedQuantity, setPlantedQuantity] = useState('25');
  const [plantedAcreage, setPlantedAcreage] = useState('2.0');
  const [cropCondition, setCropCondition] = useState('Healthy');
  const [estimatedProduction, setEstimatedProduction] = useState('500');
  const [cropUnit, setCropUnit] = useState('kg');
  const [cropLocation, setCropLocation] = useState('');
  const [cropNotes, setCropNotes] = useState('');

  // Edit Crop modal state
  const [editingCrop, setEditingCrop] = useState<FarmCropItem | null>(null);
  const [editCropName, setEditCropName] = useState('');
  const [editCropCategory, setEditCropCategory] = useState('grains-cereals');
  const [editPlantingDate, setEditPlantingDate] = useState('');
  const [editExpectedHarvestDate, setEditExpectedHarvestDate] = useState('');
  const [editPlantedQty, setEditPlantedQty] = useState('');
  const [editPlantedAcreage, setEditPlantedAcreage] = useState('');
  const [editCropCondition, setEditCropCondition] = useState('Healthy');
  const [editEstimatedProduction, setEditEstimatedProduction] = useState('');
  const [editCropUnit, setEditCropUnit] = useState('kg');
  const [editCropLocation, setEditCropLocation] = useState('');
  const [editCropStatus, setEditCropStatus] = useState('planted');
  const [editCropNotes, setEditCropNotes] = useState('');

  const resolvedCropFarmId = selectedFarmId || activeFarms[0]?.id || farms[0]?.id || '';
  const detailFarm = farms.find((f) => f.id === detailFarmId) ?? null;

  const farmDistrictOptions = useMemo(
    () => districts.filter((d) => d.countyId === farmCountyId),
    [districts, farmCountyId]
  );
  const farmLocalityOptions = useMemo(
    () =>
      localities.filter(
        (l) => l.countyId === farmCountyId && (!farmDistrictId || l.districtId === farmDistrictId)
      ),
    [localities, farmCountyId, farmDistrictId]
  );

  const editFarmDistrictOptions = useMemo(
    () => districts.filter((d) => d.countyId === editFarmCountyId),
    [districts, editFarmCountyId]
  );
  const editFarmLocalityOptions = useMemo(
    () =>
      localities.filter(
        (l) =>
          l.countyId === editFarmCountyId &&
          (!editFarmDistrictId || l.districtId === editFarmDistrictId)
      ),
    [localities, editFarmCountyId, editFarmDistrictId]
  );

  async function handleAddDraftFarmPhotos(files: FileList | null) {
    if (!files || files.length === 0) return;
    setFarmPhotoError(null);
    const remaining = 4 - initialFarmPhotos.length;
    if (remaining <= 0) {
      setFarmPhotoError('Maximum 4 photographs per farm plot.');
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    const next: PendingFarmPhoto[] = [];
    try {
      for (const f of picked) {
        const imageDataUrl = await processProductImageFile(f);
        next.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          imageDataUrl,
          caption: f.name.replace(/\.[^.]+$/, '').slice(0, 60),
        });
      }
      setInitialFarmPhotos((prev) => [...prev, ...next].slice(0, 4));
    } catch (err: unknown) {
      setFarmPhotoError(err instanceof Error ? err.message : 'Unable to process farm image.');
    }
  }

  async function handleUploadFarmModalPhoto(files: FileList | null) {
    if (!files || files.length === 0 || !detailFarm) return;
    setModalFarmPhotoError(null);
    setUploadingFarmPhoto(true);
    try {
      const imageDataUrl = await processProductImageFile(files[0]);
      await onRunAction(async () => {
        await apiFetch(`/api/farms/${detailFarm.id}/images`, {
          method: 'POST',
          body: JSON.stringify({
            imageDataUrl,
            caption: newFarmPhotoCaption.trim(),
          }),
        });
        setNewFarmPhotoCaption('');
      }, `Farm photograph added to ${detailFarm.name}.`);
    } catch (err: unknown) {
      setModalFarmPhotoError(
        err instanceof Error ? err.message : 'Unable to upload farm photograph.'
      );
    } finally {
      setUploadingFarmPhoto(false);
    }
  }

  function openEditFarm(f: FarmItem) {
    setEditingFarm(f);
    setEditFarmName(f.name);
    setEditFarmCountyId(f.countyId);
    setEditFarmDistrictId(f.districtId ?? '');
    setEditFarmLocalityId(f.localityId ?? '');
    setEditFarmAcres(f.sizeAcres ?? '1.0');
    setEditFarmCrops(f.primaryCrops);
    setEditFarmOwnership(f.ownershipType);
  }

  function openEditCrop(c: FarmCropItem) {
    setEditingCrop(c);
    setEditCropName(c.cropName);
    setEditCropCategory(c.categorySlug || 'grains-cereals');
    setEditPlantingDate(c.plantingDate || '');
    setEditExpectedHarvestDate(c.expectedHarvestDate || '');
    setEditPlantedQty(c.plantedQuantity || '0');
    setEditPlantedAcreage(c.plantedAcreage || '0');
    setEditCropCondition(c.cropCondition || 'Healthy');
    setEditEstimatedProduction(c.estimatedProduction || '0');
    setEditCropUnit(c.unit || 'kg');
    setEditCropLocation(c.farmLocation || '');
    setEditCropStatus(c.status || 'planted');
    setEditCropNotes(c.notes || '');
  }

  return (
    <div className="space-y-6">
      <datalist id="liberian-crop-presets">
        {LIBERIAN_CROP_PRESETS.map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>

      {/* Forms Grid: Register Farm + Register Crop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onRunAction(async () => {
              await apiFetch('/api/farms', {
                method: 'POST',
                body: JSON.stringify({
                  name: farmName,
                  countyId: farmCountyId || counties[0]?.id,
                  districtId: farmDistrictId || null,
                  localityId: farmLocalityId || null,
                  sizeAcres: Number(farmSizeAcres),
                  ownershipType: farmOwnership,
                  primaryCrops: farmCropsText,
                  initialImages: initialFarmPhotos.map((p) => ({
                    imageDataUrl: p.imageDataUrl,
                    caption: p.caption,
                  })),
                }),
              });
              setFarmName('');
              setFarmDistrictId('');
              setFarmLocalityId('');
              setInitialFarmPhotos([]);
            }, 'Farm plot and photographs saved to Neon PostgreSQL.');
          }}
          className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#111C16]">Register Farm Plot</h2>
              <p className="text-xs text-[#4A5D52]">
                Add multiple farm parcels with county/district, tenure, and real farm photos.
              </p>
            </div>
            <MapPin className="w-5 h-5 text-[#15803D] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Farm Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Zoe-Geh Cocoa & Rice Farm"
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">County</label>
              <select
                value={farmCountyId}
                onChange={(e) => {
                  setFarmCountyId(e.target.value);
                  setFarmDistrictId('');
                  setFarmLocalityId('');
                }}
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
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Size (Acres)</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={farmSizeAcres}
                onChange={(e) => setFarmSizeAcres(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">District</label>
              <select
                value={farmDistrictId}
                onChange={(e) => {
                  setFarmDistrictId(e.target.value);
                  setFarmLocalityId('');
                }}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                <option value="">Any district</option>
                {farmDistrictOptions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Town / Locality
              </label>
              <select
                value={farmLocalityId}
                onChange={(e) => {
                  const nextLoc = e.target.value;
                  setFarmLocalityId(nextLoc);
                  if (nextLoc) {
                    const loc = localities.find((l) => l.id === nextLoc);
                    if (loc?.districtId) setFarmDistrictId(loc.districtId);
                  }
                }}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                <option value="">Any locality</option>
                {farmLocalityOptions.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Primary Crops
              </label>
              <input
                type="text"
                placeholder="Cocoa, Upland Rice"
                value={farmCropsText}
                onChange={(e) => setFarmCropsText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Tenure / Land Usage
              </label>
              <input
                type="text"
                placeholder="Smallholder Family Plot"
                value={farmOwnership}
                onChange={(e) => setFarmOwnership(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>
          </div>

          {/* Farm Photos Draft Picker */}
          <div className="p-3.5 rounded-xl border border-dashed border-[#C7D3C2] bg-[#FAFBF9] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#111C16]">
                Farm Photographs ({initialFarmPhotos.length}/4)
              </p>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] bg-white text-xs font-semibold text-[#111C16] hover:bg-[#F3F6F1] cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5 text-[#15803D]" />
                <span>Add Photo</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    void handleAddDraftFarmPhotos(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            {farmPhotoError && (
              <p className="text-xs text-[#991B1B] font-medium">{farmPhotoError}</p>
            )}
            {initialFarmPhotos.length > 0 && (
              <div className="grid grid-cols-4 gap-2">
                {initialFarmPhotos.map((p) => (
                  <div
                    key={p.id}
                    className="relative aspect-[4/3] rounded border border-[#E2E6DF] overflow-hidden bg-white"
                  >
                    <img
                      src={p.imageDataUrl}
                      alt={p.caption || 'Farm preview'}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setInitialFarmPhotos((prev) => prev.filter((item) => item.id !== p.id))
                      }
                      aria-label="Remove farm draft photo"
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={!isApproved}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Save Farm Plot</span>
          </button>
        </form>

        {/* Register Crop Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!resolvedCropFarmId) return;
            void onRunAction(async () => {
              await apiFetch('/api/farm-crops', {
                method: 'POST',
                body: JSON.stringify({
                  farmId: resolvedCropFarmId,
                  cropName,
                  categorySlug,
                  plantingDate,
                  expectedHarvestDate,
                  plantedQuantity: Number(plantedQuantity) || 0,
                  plantedAcreage: Number(plantedAcreage) || 0,
                  cropCondition,
                  estimatedProduction: Number(estimatedProduction) || 0,
                  unit: cropUnit,
                  farmLocation: cropLocation,
                  notes: cropNotes,
                  status: 'planted',
                }),
              });
              setCropName('');
              setCropNotes('');
            }, 'Crop cycle registered under farm plot.');
          }}
          className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#111C16]">Add Crop Cycle</h2>
              <p className="text-xs text-[#4A5D52]">
                Choose Liberian crops, planted quantities, acreage, conditions, and harvest targets.
              </p>
            </div>
            <Sprout className="w-5 h-5 text-[#15803D] shrink-0" />
          </div>

          {farms.length === 0 ? (
            <div className="p-4 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9] text-sm text-[#4A5D52]">
              Register at least one farm plot on the left before adding crop cycles.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Farm Plot
                  </label>
                  <select
                    value={resolvedCropFarmId}
                    onChange={(e) => setSelectedFarmId(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                  >
                    {farms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({counties.find((c) => c.id === f.countyId)?.name ?? 'Liberia'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Crop Name (Liberian Presets or Custom)
                  </label>
                  <input
                    type="text"
                    list="liberian-crop-presets"
                    required
                    placeholder="e.g. Country Rice, Cassava, Cocoa"
                    value={cropName}
                    onChange={(e) => setCropName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Category
                  </label>
                  <select
                    value={categorySlug}
                    onChange={(e) => setCategorySlug(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                  >
                    {CROP_CATEGORIES.map((cat) => (
                      <option key={cat.slug} value={cat.slug}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Planting Date
                  </label>
                  <input
                    type="date"
                    value={plantingDate}
                    onChange={(e) => setPlantingDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Expected Harvest Date
                  </label>
                  <input
                    type="date"
                    value={expectedHarvestDate}
                    onChange={(e) => setExpectedHarvestDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Planted Qty (Seed / Stands)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={plantedQuantity}
                    onChange={(e) => setPlantedQuantity(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Planted Acreage (Acres)
                  </label>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={plantedAcreage}
                    onChange={(e) => setPlantedAcreage(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                  />
                </div>

                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-[#111C16] mb-1">
                      Est. Yield
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={estimatedProduction}
                      onChange={(e) => setEstimatedProduction(e.target.value)}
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
                    Crop Condition
                  </label>
                  <select
                    value={cropCondition}
                    onChange={(e) => setCropCondition(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                  >
                    {CROP_CONDITIONS.map((cond) => (
                      <option key={cond} value={cond}>
                        {cond}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Plot / Field Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. North Valley Block B"
                    value={cropLocation}
                    onChange={(e) => setCropLocation(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Agronomy Notes
                  </label>
                  <input
                    type="text"
                    placeholder="Seed variety, irrigation, or fertilizer notes"
                    value={cropNotes}
                    onChange={(e) => setCropNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!isApproved || !resolvedCropFarmId}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Crop to Farm</span>
              </button>
            </>
          )}
        </form>
      </div>

      {/* My Farms Directory */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111C16]">My Farm Plots ({farms.length})</h3>
          <p className="text-xs text-[#4A5D52]">
            View full farm details, manage photographs, record farm activities, edit acreage, or
            deactivate plots.
          </p>
        </div>

        {farms.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No farm plots recorded yet. Use Register Farm Plot above to get started.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6DF]">
            {farms.map((f) => {
              const countyName = counties.find((c) => c.id === f.countyId)?.name ?? 'Liberia';
              const plotCropCount = farmCrops.filter((c) => c.farmId === f.id).length;
              const photoCount = f.images?.length ?? 0;
              const activityCount = f.activityLogs?.length ?? 0;

              return (
                <div
                  key={f.id}
                  className="py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-16 h-14 rounded-lg border border-[#E2E6DF] bg-[#F3F6F1] overflow-hidden shrink-0 flex items-center justify-center">
                      {f.primaryImageUrl ? (
                        <img
                          src={f.primaryImageUrl}
                          alt={f.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <MapPin className="w-4 h-4 text-[#4A5D52]" />
                      )}
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <p className="text-sm font-semibold text-[#111C16]">
                        {f.name}{' '}
                        <span
                          className={`text-xs font-medium ${
                            f.status === 'active' ? 'text-[#15803D]' : 'text-[#B45309]'
                          }`}
                        >
                          ({f.status})
                        </span>
                      </p>
                      <p className="text-xs text-[#4A5D52]">
                        {countyName}
                        {f.districtName ? ` · ${f.districtName}` : ''}
                        {f.communityName ? ` · ${f.communityName}` : ''} · {f.primaryCrops} ·{' '}
                        <span className="font-mono tabular-nums">{f.sizeAcres ?? '1.0'} acres</span>{' '}
                        · <span className="font-mono tabular-nums">{plotCropCount} crops</span>
                      </p>
                      <p className="text-[11px] text-[#4A5D52]">
                        {f.ownershipType} · Photos:{' '}
                        <span className="font-mono">{photoCount}/4</span> · Activities:{' '}
                        <span className="font-mono">{activityCount}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setDetailFarmId(f.id);
                        setModalFarmPhotoError(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
                    >
                      <Eye className="w-3 h-3 text-[#15803D]" />
                      <span>Details &amp; Photos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditFarm(f)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () =>
                            apiFetch(`/api/farms/${f.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                status: f.status === 'active' ? 'inactive' : 'active',
                              }),
                            }),
                          `Updated farm status for ${f.name}.`
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#4A5D52] hover:bg-[#FAFBF9] cursor-pointer"
                    >
                      {f.status === 'active' ? 'Deactivate' : 'Reactivate'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () => apiFetch(`/api/farms/${f.id}`, { method: 'DELETE' }),
                          `Processed removal for farm ${f.name}.`
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5D3D0] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Crop Management Table */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111C16]">
            Crop Management &amp; Field Conditions ({farmCrops.length})
          </h3>
          <p className="text-xs text-[#4A5D52]">
            Track planting dates, planted acreage, crop field conditions, and yield milestones.
          </p>
        </div>

        {farmCrops.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No crop cycles added yet. Add a crop above to start tracking planting and harvests.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E6DF] text-[#4A5D52]">
                  <th className="py-2.5 pr-3 font-semibold">Crop &amp; Farm</th>
                  <th className="py-2.5 px-3 font-semibold">Planting / Expected</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Planted</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Est. Yield</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Available</th>
                  <th className="py-2.5 px-3 font-semibold">Condition</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6DF]">
                {farmCrops.map((crop) => (
                  <tr key={crop.id}>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#111C16] text-sm">{crop.cropName}</p>
                      <p className="text-[#4A5D52]">
                        {crop.farmName}
                        {crop.farmLocation ? ` · ${crop.farmLocation}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#4A5D52]">
                      <div>Planted: {crop.plantingDate || '—'}</div>
                      <div>Expected: {crop.expectedHarvestDate || '—'}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111C16]">
                      <div>
                        {Number(crop.plantedQuantity || 0).toLocaleString()} {crop.unit}
                      </div>
                      <div className="text-[11px] text-[#4A5D52]">
                        {Number(crop.plantedAcreage || 0)} acres
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111C16]">
                      {Number(crop.estimatedProduction || 0).toLocaleString()} {crop.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#15803D]">
                      {Number(crop.availableQuantity || 0).toLocaleString()} {crop.unit}
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Condition for ${crop.cropName}`}
                        value={crop.cropCondition || 'Healthy'}
                        onChange={(e) => {
                          const nextCondition = e.target.value;
                          void onRunAction(
                            () =>
                              apiFetch(`/api/farm-crops/${crop.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ cropCondition: nextCondition }),
                              }),
                            `Updated ${crop.cropName} condition to ${nextCondition}.`
                          );
                        }}
                        className="px-2 py-1 text-xs rounded border border-[#D4DDD0] bg-[#FAFBF9]"
                      >
                        {CROP_CONDITIONS.map((cond) => (
                          <option key={cond} value={cond}>
                            {cond}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`font-semibold capitalize ${
                          crop.status === 'harvested' || crop.status === 'completed'
                            ? 'text-[#15803D]'
                            : crop.status === 'failed'
                              ? 'text-[#991B1B]'
                              : 'text-[#111C16]'
                        }`}
                      >
                        {crop.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditCrop(crop)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () => apiFetch(`/api/farm-crops/${crop.id}`, { method: 'DELETE' }),
                              `Removed crop cycle ${crop.cropName}.`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E5D3D0] text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Farm Details, Photos & Activity Log Modal */}
      {detailFarm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-5 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-[#E2E6DF] pb-4">
              <div>
                <p className="text-xs text-[#4A5D52]">
                  {counties.find((c) => c.id === detailFarm.countyId)?.name ?? 'Liberia'}
                  {detailFarm.districtName ? ` · ${detailFarm.districtName}` : ''}
                  {detailFarm.communityName ? ` · ${detailFarm.communityName}` : ''}
                </p>
                <h3 className="text-xl font-bold text-[#111C16]">{detailFarm.name}</h3>
                <p className="text-xs text-[#4A5D52] mt-0.5">
                  {detailFarm.sizeAcres ?? '1.0'} acres · {detailFarm.ownershipType} · Primary:{' '}
                  {detailFarm.primaryCrops}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailFarmId(null)}
                className="p-1.5 rounded-lg border border-[#E2E6DF] text-[#4A5D52] hover:bg-[#FAFBF9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Farm Photographs Manager */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#111C16] flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-[#15803D]" />
                  <span>Farm Photographs ({(detailFarm.images ?? []).length}/4)</span>
                </h4>
              </div>

              {(detailFarm.images ?? []).length === 0 ? (
                <p className="text-xs text-[#4A5D52] p-4 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9]">
                  No farm photographs uploaded yet. Add photos of your plot, soil, or irrigation.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(detailFarm.images ?? []).map((img) => (
                    <div
                      key={img.id}
                      className="border border-[#E2E6DF] rounded-lg overflow-hidden bg-[#FAFBF9]"
                    >
                      <div className="relative aspect-[4/3]">
                        <img
                          src={img.url}
                          alt={img.caption || detailFarm.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/farms/${detailFarm.id}/images/${img.id}`, {
                                  method: 'DELETE',
                                }),
                              'Removed farm photograph.'
                            )
                          }
                          className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[10px] font-semibold cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      {img.caption && (
                        <p className="px-2 py-1 text-[10px] text-[#4A5D52] truncate">
                          {img.caption}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {(detailFarm.images ?? []).length < 4 && (
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Photo caption (e.g. East Valley Rice Plot)"
                    value={newFarmPhotoCaption}
                    onChange={(e) => setNewFarmPhotoCaption(e.target.value)}
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#D4DDD0]"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{uploadingFarmPhoto ? 'Uploading...' : 'Upload Farm Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingFarmPhoto}
                      className="sr-only"
                      onChange={(e) => {
                        void handleUploadFarmModalPhoto(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              )}
              {modalFarmPhotoError && (
                <p className="text-xs text-[#991B1B] font-medium">{modalFarmPhotoError}</p>
              )}
            </div>

            {/* Record & View Farm Activities */}
            <div className="space-y-3 pt-3 border-t border-[#E2E6DF]">
              <h4 className="text-sm font-bold text-[#111C16] flex items-center gap-1.5">
                <ClipboardList className="w-4 h-4 text-[#15803D]" />
                <span>Farm Activities ({(detailFarm.activityLogs ?? []).length})</span>
              </h4>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void onRunAction(async () => {
                    await apiFetch(`/api/farms/${detailFarm.id}/activities`, {
                      method: 'POST',
                      body: JSON.stringify({
                        activityType,
                        activityDate,
                        notes: activityNotes,
                      }),
                    });
                    setActivityNotes('');
                  }, `Recorded ${activityType} activity on ${detailFarm.name}.`);
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9]"
              >
                <select
                  value={activityType}
                  onChange={(e) => setActivityType(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-[#D4DDD0] bg-white"
                >
                  {FARM_ACTIVITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={activityDate}
                  onChange={(e) => setActivityDate(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-[#D4DDD0] bg-white"
                />
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
                >
                  Log Activity
                </button>
                <input
                  type="text"
                  placeholder="Field notes (e.g. Applied organic compost on 2 acres)"
                  value={activityNotes}
                  onChange={(e) => setActivityNotes(e.target.value)}
                  className="sm:col-span-3 px-3 py-2 text-xs rounded-lg border border-[#D4DDD0] bg-white"
                />
              </form>

              {(detailFarm.activityLogs ?? []).length === 0 ? (
                <p className="text-xs text-[#4A5D52]">
                  No field activities recorded on this farm plot yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E2E6DF] max-h-48 overflow-y-auto">
                  {[...(detailFarm.activityLogs ?? [])].reverse().map((act) => (
                    <div key={act.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-[#111C16]">{act.activityType}</p>
                        {act.notes && <p className="text-[#4A5D52]">{act.notes}</p>}
                      </div>
                      <span className="font-mono text-[#4A5D52] shrink-0">
                        {act.activityDate}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setDetailFarmId(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D4DDD0] text-[#111C16] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Farm Dialog */}
      {editingFarm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/farms/${editingFarm.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    name: editFarmName,
                    countyId: editFarmCountyId,
                    districtId: editFarmDistrictId || null,
                    localityId: editFarmLocalityId || null,
                    sizeAcres: Number(editFarmAcres),
                    primaryCrops: editFarmCrops,
                    ownershipType: editFarmOwnership,
                  }),
                });
                setEditingFarm(null);
              }, `Updated farm ${editFarmName}.`);
            }}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#111C16]">Edit Farm Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Farm Name</label>
                <input
                  type="text"
                  required
                  value={editFarmName}
                  onChange={(e) => setEditFarmName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">County</label>
                <select
                  value={editFarmCountyId}
                  onChange={(e) => {
                    setEditFarmCountyId(e.target.value);
                    setEditFarmDistrictId('');
                    setEditFarmLocalityId('');
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  {counties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">District</label>
                <select
                  value={editFarmDistrictId}
                  onChange={(e) => {
                    setEditFarmDistrictId(e.target.value);
                    setEditFarmLocalityId('');
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  <option value="">Any district</option>
                  {editFarmDistrictOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Locality</label>
                <select
                  value={editFarmLocalityId}
                  onChange={(e) => {
                    const nextLoc = e.target.value;
                    setEditFarmLocalityId(nextLoc);
                    if (nextLoc) {
                      const loc = localities.find((l) => l.id === nextLoc);
                      if (loc?.districtId) setEditFarmDistrictId(loc.districtId);
                    }
                  }}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  <option value="">Any locality</option>
                  {editFarmLocalityOptions.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Size (acres)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={editFarmAcres}
                  onChange={(e) => setEditFarmAcres(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Primary Crops</label>
                <input
                  type="text"
                  value={editFarmCrops}
                  onChange={(e) => setEditFarmCrops(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Ownership Type</label>
                <input
                  type="text"
                  value={editFarmOwnership}
                  onChange={(e) => setEditFarmOwnership(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingFarm(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Save Farm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Crop Dialog */}
      {editingCrop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/farm-crops/${editingCrop.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    cropName: editCropName,
                    categorySlug: editCropCategory,
                    plantingDate: editPlantingDate,
                    expectedHarvestDate: editExpectedHarvestDate,
                    plantedQuantity: Number(editPlantedQty) || 0,
                    plantedAcreage: Number(editPlantedAcreage) || 0,
                    cropCondition: editCropCondition,
                    estimatedProduction: Number(editEstimatedProduction) || 0,
                    unit: editCropUnit,
                    farmLocation: editCropLocation,
                    status: editCropStatus,
                    notes: editCropNotes,
                  }),
                });
                setEditingCrop(null);
              }, `Updated crop details for ${editCropName}.`);
            }}
            className="w-full max-w-lg bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h3 className="text-lg font-bold text-[#111C16]">Update Crop Cycle</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Crop Name</label>
                <input
                  type="text"
                  list="liberian-crop-presets"
                  required
                  value={editCropName}
                  onChange={(e) => setEditCropName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={editCropCategory}
                  onChange={(e) => setEditCropCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  {CROP_CATEGORIES.map((cat) => (
                    <option key={cat.slug} value={cat.slug}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Lifecycle Status</label>
                <select
                  value={editCropStatus}
                  onChange={(e) => setEditCropStatus(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white capitalize"
                >
                  {CROP_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Planting Date</label>
                <input
                  type="date"
                  value={editPlantingDate}
                  onChange={(e) => setEditPlantingDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Expected Harvest Date</label>
                <input
                  type="date"
                  value={editExpectedHarvestDate}
                  onChange={(e) => setEditExpectedHarvestDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Planted Qty</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={editPlantedQty}
                  onChange={(e) => setEditPlantedQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Planted Acreage (acres)</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={editPlantedAcreage}
                  onChange={(e) => setEditPlantedAcreage(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Crop Condition</label>
                <select
                  value={editCropCondition}
                  onChange={(e) => setEditCropCondition(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  {CROP_CONDITIONS.map((cond) => (
                    <option key={cond} value={cond}>
                      {cond}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Estimated Yield</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={editEstimatedProduction}
                  onChange={(e) => setEditEstimatedProduction(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Unit</label>
                <select
                  value={editCropUnit}
                  onChange={(e) => setEditCropUnit(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                >
                  <option value="kg">kg</option>
                  <option value="bag">bag</option>
                  <option value="ton">ton</option>
                  <option value="gallon">gallon</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Farm / Block Location</label>
                <input
                  type="text"
                  value={editCropLocation}
                  onChange={(e) => setEditCropLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editCropNotes}
                  onChange={(e) => setEditCropNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCrop(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Save Crop
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
