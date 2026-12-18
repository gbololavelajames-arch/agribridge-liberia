import { useMemo, useState } from 'react';
import { ClipboardList, PackageCheck, ShoppingBag } from 'lucide-react';
import { apiFetch } from '../../../lib/api.ts';
import type { FarmCropItem } from '../../../types/agribridge.ts';

interface FarmerProductionAndHarvestTabProps {
  farmCrops: FarmCropItem[];
  isApproved: boolean;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
  onPublishCropToListing: (crop: FarmCropItem) => void;
}

export function FarmerProductionAndHarvestTab({
  farmCrops,
  isApproved,
  onRunAction,
  onPublishCropToListing,
}: FarmerProductionAndHarvestTabProps) {
  const defaultCropId = farmCrops[0]?.id ?? '';

  // Production Record Form state
  const [prodCropId, setProdCropId] = useState('');
  const [prodQty, setProdQty] = useState('120');
  const [prodUnit, setProdUnit] = useState('');
  const [prodDate, setProdDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [prodLocation, setProdLocation] = useState('');
  const [prodNotes, setProdNotes] = useState('');

  // Harvest Record Form state
  const [harvCropId, setHarvCropId] = useState('');
  const [harvQty, setHarvQty] = useState('100');
  const [harvSoldDirectQty, setHarvSoldDirectQty] = useState('0');
  const [harvDate, setHarvDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [harvLocation, setHarvLocation] = useState('');
  const [harvNotes, setHarvNotes] = useState('');

  // Direct farm-gate sale modal
  const [directSaleCrop, setDirectSaleCrop] = useState<FarmCropItem | null>(null);
  const [directSaleQty, setDirectSaleQty] = useState('');
  const [directSaleDate, setDirectSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [directSaleNotes, setDirectSaleNotes] = useState('');

  const resolvedProdCropId = prodCropId || defaultCropId;
  const resolvedHarvCropId = harvCropId || defaultCropId;
  const prodCrop = farmCrops.find((c) => c.id === resolvedProdCropId) ?? null;
  const harvCrop = farmCrops.find((c) => c.id === resolvedHarvCropId) ?? null;

  const chronologicalLogs = useMemo(() => {
    const entries = farmCrops.flatMap((crop) =>
      (crop.productionLogs ?? []).map((entry) => ({
        ...entry,
        cropId: crop.id,
        cropName: crop.cropName,
        farmName: crop.farmName ?? 'Farm Plot',
      }))
    );
    return entries.sort((a, b) => (b.recordedAt || b.date).localeCompare(a.recordedAt || a.date));
  }, [farmCrops]);

  if (farmCrops.length === 0) {
    return (
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-8 text-center space-y-2">
        <ClipboardList className="w-7 h-7 text-[#15803D] mx-auto" />
        <h3 className="text-base font-bold text-[#111C16]">No Crops Registered Yet</h3>
        <p className="text-sm text-[#4A5D52] max-w-md mx-auto">
          Add at least one crop cycle in the Farms &amp; Crops tab first so you can record field
          production, harvest yields, available stock, and farm-gate sales.
        </p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Production Record Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!resolvedProdCropId) return;
            void onRunAction(async () => {
              await apiFetch(`/api/farm-crops/${resolvedProdCropId}/production`, {
                method: 'POST',
                body: JSON.stringify({
                  quantity: Number(prodQty),
                  unit: prodUnit || prodCrop?.unit || 'kg',
                  productionDate: prodDate,
                  farmLocation: prodLocation || prodCrop?.farmLocation || '',
                  notes: prodNotes,
                }),
              });
              setProdNotes('');
            }, 'Production record saved in Neon PostgreSQL.');
          }}
          className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#111C16]">Log Production Record</h2>
              <p className="text-xs text-[#4A5D52]">
                Record field output quantities, dates, units, and exact block locations.
              </p>
            </div>
            <ClipboardList className="w-5 h-5 text-[#15803D] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Crop Record</label>
              <select
                value={resolvedProdCropId}
                onChange={(e) => setProdCropId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                {farmCrops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.cropName} — {c.farmName} ({c.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Quantity Produced
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={prodQty}
                onChange={(e) => setProdQty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Unit</label>
              <select
                value={prodUnit || prodCrop?.unit || 'kg'}
                onChange={(e) => setProdUnit(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                <option value="kg">kg</option>
                <option value="bag">bag</option>
                <option value="ton">ton</option>
                <option value="gallon">gallon</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Production Date
              </label>
              <input
                type="date"
                required
                value={prodDate}
                onChange={(e) => setProdDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Farm / Block Location
              </label>
              <input
                type="text"
                placeholder={prodCrop?.farmLocation || 'e.g. Block A, Ganta'}
                value={prodLocation}
                onChange={(e) => setProdLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Notes</label>
              <input
                type="text"
                placeholder="Yield quality, weather, or field observations"
                value={prodNotes}
                onChange={(e) => setProdNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isApproved || !resolvedProdCropId}
            className="px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
          >
            Save Production Record
          </button>
        </form>

        {/* Harvest Record Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!resolvedHarvCropId) return;
            void onRunAction(async () => {
              await apiFetch(`/api/farm-crops/${resolvedHarvCropId}/harvest`, {
                method: 'POST',
                body: JSON.stringify({
                  harvestedQuantity: Number(harvQty),
                  soldQuantity: Number(harvSoldDirectQty) || 0,
                  harvestDate: harvDate,
                  farmLocation: harvLocation || harvCrop?.farmLocation || '',
                  notes: harvNotes,
                }),
              });
              setHarvNotes('');
              setHarvSoldDirectQty('0');
            }, 'Harvest quantities recorded and available stock updated.');
          }}
          className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#111C16]">Record Harvest</h2>
              <p className="text-xs text-[#4A5D52]">
                Log harvested volume and any immediate farm-gate sales to track available inventory.
              </p>
            </div>
            <PackageCheck className="w-5 h-5 text-[#15803D] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Crop Record</label>
              <select
                value={resolvedHarvCropId}
                onChange={(e) => setHarvCropId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              >
                {farmCrops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.cropName} — {c.farmName} ({c.unit})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Harvested Qty ({harvCrop?.unit ?? 'kg'})
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={harvQty}
                onChange={(e) => setHarvQty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Sold at Farm-Gate ({harvCrop?.unit ?? 'kg'})
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={harvSoldDirectQty}
                onChange={(e) => setHarvSoldDirectQty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Harvest Date</label>
              <input
                type="date"
                required
                value={harvDate}
                onChange={(e) => setHarvDate(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Harvest Location
              </label>
              <input
                type="text"
                placeholder={harvCrop?.farmLocation || 'e.g. Drying Floor / Plot B'}
                value={harvLocation}
                onChange={(e) => setHarvLocation(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Harvest Notes
              </label>
              <input
                type="text"
                placeholder="Moisture reading, bagging count, or storage condition"
                value={harvNotes}
                onChange={(e) => setHarvNotes(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={!isApproved || !resolvedHarvCropId}
            className="px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
          >
            Record Harvest Stock
          </button>
        </form>
      </div>

      {/* Harvest Stock Breakdown */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111C16]">
            Harvest Inventory &amp; Stock Ledger
          </h3>
          <p className="text-xs text-[#4A5D52]">
            Compare estimated, produced, harvested, available, and sold quantities across crops.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E6DF] text-[#4A5D52]">
                <th className="py-2.5 pr-3 font-semibold">Crop &amp; Location</th>
                <th className="py-2.5 px-3 font-semibold text-right">Produced</th>
                <th className="py-2.5 px-3 font-semibold text-right">Harvested</th>
                <th className="py-2.5 px-3 font-semibold text-right">Available</th>
                <th className="py-2.5 px-3 font-semibold text-right">Sold</th>
                <th className="py-2.5 px-3 font-semibold text-right">Remaining</th>
                <th className="py-2.5 px-3 font-semibold">Last Harvest</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E6DF]">
              {farmCrops.map((crop) => {
                const avail = Number(crop.availableQuantity || 0);
                const remaining = Math.max(0, avail);
                return (
                  <tr key={crop.id}>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-[#111C16] text-sm">{crop.cropName}</p>
                      <p className="text-[#4A5D52]">
                        {crop.farmName}
                        {crop.farmLocation ? ` · ${crop.farmLocation}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111C16]">
                      {Number(crop.producedQuantity || 0).toLocaleString()} {crop.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#111C16]">
                      {Number(crop.actualHarvestedQuantity || 0).toLocaleString()} {crop.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#15803D]">
                      {avail.toLocaleString()} {crop.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4A5D52]">
                      {Number(crop.soldQuantity || 0).toLocaleString()} {crop.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#111C16]">
                      {remaining.toLocaleString()} {crop.unit}
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-[#4A5D52]">
                      {crop.harvestDate || '—'}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {avail > 0 && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setDirectSaleCrop(crop);
                                setDirectSaleQty(String(Math.min(avail, 10)));
                                setDirectSaleNotes('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD0] text-xs font-semibold text-[#111C16] hover:bg-[#FAFBF9] cursor-pointer"
                            >
                              Record Gate Sale
                            </button>
                            <button
                              type="button"
                              onClick={() => onPublishCropToListing(crop)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer"
                            >
                              <ShoppingBag className="w-3 h-3" />
                              <span>List Harvest</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Chronological Production & Harvest Log */}
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div>
          <h3 className="text-base font-bold text-[#111C16]">
            Production &amp; Harvest Activity Log ({chronologicalLogs.length})
          </h3>
          <p className="text-xs text-[#4A5D52]">
            Chronological history of field production records, harvest batches, and direct farm-gate sales.
          </p>
        </div>

        {chronologicalLogs.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">
            No production or harvest entries logged yet. Use the forms above to record your first batch.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6DF]">
            {chronologicalLogs.slice(0, 20).map((entry) => (
              <div
                key={entry.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
              >
                <div>
                  <p className="text-sm font-semibold text-[#111C16] capitalize">
                    {entry.type} · {entry.cropName}{' '}
                    <span className="text-xs font-normal text-[#4A5D52]">({entry.farmName})</span>
                  </p>
                  <p className="text-xs text-[#4A5D52]">
                    {entry.date}
                    {entry.farmLocation ? ` · ${entry.farmLocation}` : ''}
                    {entry.notes ? ` · ${entry.notes}` : ''}
                  </p>
                </div>
                <span className="font-mono tabular-nums text-sm font-bold text-[#15803D]">
                  {Number(entry.quantity).toLocaleString()} {entry.unit}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Direct Farm-Gate Sale Modal */}
      {directSaleCrop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/farm-crops/${directSaleCrop.id}/record-sale`, {
                  method: 'POST',
                  body: JSON.stringify({
                    soldQuantity: Number(directSaleQty),
                    date: directSaleDate,
                    notes: directSaleNotes,
                  }),
                });
                setDirectSaleCrop(null);
              }, `Recorded farm-gate sale for ${directSaleCrop.cropName}.`);
            }}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#4A5D52]">
                Available Stock: {Number(directSaleCrop.availableQuantity).toLocaleString()}{' '}
                {directSaleCrop.unit}
              </p>
              <h3 className="text-lg font-bold text-[#111C16]">
                Record Direct Sale — {directSaleCrop.cropName}
              </h3>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Sold Quantity ({directSaleCrop.unit})
                </label>
                <input
                  type="number"
                  min="0.1"
                  max={Number(directSaleCrop.availableQuantity)}
                  step="0.1"
                  required
                  value={directSaleQty}
                  onChange={(e) => setDirectSaleQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Sale Date</label>
                <input
                  type="date"
                  required
                  value={directSaleDate}
                  onChange={(e) => setDirectSaleDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Buyer / Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Sold directly at Ganta weekly market"
                  value={directSaleNotes}
                  onChange={(e) => setDirectSaleNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDirectSaleCrop(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Save Sale
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
