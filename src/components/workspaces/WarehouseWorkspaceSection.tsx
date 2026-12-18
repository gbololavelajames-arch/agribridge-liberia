import { useEffect, useMemo, useState } from 'react';
import { Printer, Warehouse } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  CountyItem,
  UserProfile,
  WarehouseBalanceItem,
  WarehouseLotItem,
  WarehouseSummary,
} from '../../types/agribridge.ts';

interface WarehouseWorkspaceSectionProps {
  user: UserProfile;
  counties: CountyItem[];
  isApproved: boolean;
  warehouseLots: WarehouseLotItem[];
  warehouseBalances: WarehouseBalanceItem[];
  warehouseSummary: WarehouseSummary | null;
  activeSection?: string;
  searchQuery?: string;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

export function WarehouseWorkspaceSection({
  user,
  counties,
  isApproved,
  warehouseLots,
  warehouseBalances,
  warehouseSummary,
  activeSection,
  searchQuery = '',
  onRunAction,
}: WarehouseWorkspaceSectionProps) {
  const [facilityName, setFacilityName] = useState('');
  const [movementType, setMovementType] = useState<'intake' | 'dispatch' | 'adjustment'>(
    activeSection === 'dispatch_logs' ? 'dispatch' : 'intake'
  );
  const [adjustmentDirection, setAdjustmentDirection] = useState<'add' | 'deduct'>('add');
  const [whCropName, setWhCropName] = useState('');
  const [whGrade, setWhGrade] = useState('Grade A');
  const [whQtyKg, setWhQtyKg] = useState('500');
  const [countyId, setCountyId] = useState(user.countyId ?? counties[0]?.id ?? '');
  const [sourceOrDestination, setSourceOrDestination] = useState('');
  const [notes, setNotes] = useState('');
  const [allowNegativeCorrection, setAllowNegativeCorrection] = useState(false);

  useEffect(() => {
    if (activeSection === 'dispatch_logs') setMovementType('dispatch');
    else if (activeSection === 'intake_logs') setMovementType('intake');
  }, [activeSection]);

  const q = searchQuery.trim().toLowerCase();
  const filteredBalances = warehouseBalances.filter((b) => {
    if (!q) return true;
    return (
      b.facilityName.toLowerCase().includes(q) ||
      b.countyName.toLowerCase().includes(q) ||
      b.cropName.toLowerCase().includes(q)
    );
  });

  const filteredLots = warehouseLots.filter((lot) => {
    if (activeSection === 'intake_logs' && lot.movementType !== 'intake') return false;
    if (activeSection === 'dispatch_logs' && lot.movementType !== 'dispatch') return false;
    if (!q) return true;
    return (
      lot.facilityName.toLowerCase().includes(q) ||
      lot.cropName.toLowerCase().includes(q) ||
      lot.countyName.toLowerCase().includes(q)
    );
  });

  const facilityGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        facilityName: string;
        countyName: string;
        commodities: number;
        netKg: number;
      }
    >();
    for (const b of filteredBalances) {
      const key = `${b.facilityName}::${b.countyName}`;
      const existing = map.get(key) ?? {
        facilityName: b.facilityName,
        countyName: b.countyName,
        commodities: 0,
        netKg: 0,
      };
      existing.commodities += 1;
      existing.netKg += Number(b.balanceKg) || 0;
      map.set(key, existing);
    }
    return Array.from(map.values());
  }, [filteredBalances]);

  const showKpis =
    !activeSection ||
    activeSection === 'dashboard' ||
    activeSection === 'storage_inventory' ||
    activeSection === 'reports';
  const showForm =
    !activeSection ||
    activeSection === 'storage_inventory' ||
    activeSection === 'intake_logs' ||
    activeSection === 'dispatch_logs';
  const showBalances =
    !activeSection || activeSection === 'dashboard' || activeSection === 'storage_inventory';
  const showLedger =
    !activeSection ||
    activeSection === 'dashboard' ||
    activeSection === 'intake_logs' ||
    activeSection === 'dispatch_logs';
  const showFacilities = activeSection === 'facilities';
  const showReportHeader = activeSection === 'reports';

  return (
    <div className="space-y-6">
      {showReportHeader && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#123B2A]">
              Warehouse Inventory &amp; Movement Report
            </h2>
            <p className="text-xs text-[#51635B]">
              Operator: {user.fullName} · {user.countyName || 'National Network'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#1A4B37] cursor-pointer print:hidden"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Warehouse Report</span>
          </button>
        </div>
      )}

      {showKpis && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Net Stock Balance</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
              {(warehouseSummary?.totalStockKg ?? 0).toLocaleString()} kg
            </p>
          </div>
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Cumulative Intake</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {(warehouseSummary?.totalIntakeKg ?? 0).toLocaleString()} kg
            </p>
          </div>
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Cumulative Dispatch</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {(warehouseSummary?.totalDispatchKg ?? 0).toLocaleString()} kg
            </p>
          </div>
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Tracked Facilities</p>
            <p className="text-xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {warehouseSummary?.totalFacilities ?? 0}
            </p>
          </div>
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onRunAction(async () => {
              await apiFetch('/api/warehouse-inventory', {
                method: 'POST',
                body: JSON.stringify({
                  countyId: countyId || null,
                  facilityName,
                  movementType,
                  adjustmentDirection,
                  cropName: whCropName,
                  grade: whGrade,
                  quantityKg: Number(whQtyKg),
                  sourceOrDestination,
                  notes,
                  allowNegativeCorrection,
                }),
              });
              setWhCropName('');
              setSourceOrDestination('');
              setNotes('');
              setAllowNegativeCorrection(false);
            }, `Warehouse ${movementType} movement recorded and balance updated.`);
          }}
          className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#123B2A]">
                Log Warehouse Movement (Intake, Dispatch &amp; Adjustment)
              </h2>
              <p className="text-xs text-[#51635B]">
                Real-time stock balances prevent negative inventory unless an authorized correction
                reason is documented.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F8F7F0] border border-[#DCE2D8] rounded-lg self-start">
              {(['intake', 'dispatch', 'adjustment'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMovementType(t)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize cursor-pointer ${
                    movementType === t ? 'bg-[#123B2A] text-white' : 'text-[#51635B]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Facility Name (e.g. Gbarnga Dry Depot)"
              value={facilityName}
              onChange={(e) => setFacilityName(e.target.value)}
              className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
            <input
              type="text"
              required
              placeholder="Commodity (e.g. Dried Cocoa)"
              value={whCropName}
              onChange={(e) => setWhCropName(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
            <select
              value={countyId}
              onChange={(e) => setCountyId(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            >
              {counties.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="1"
              step="0.1"
              required
              placeholder="Quantity (kg)"
              value={whQtyKg}
              onChange={(e) => setWhQtyKg(e.target.value)}
              className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#DCE2D8]"
            />
            <input
              type="text"
              placeholder="Storage Grade (e.g. Grade A)"
              value={whGrade}
              onChange={(e) => setWhGrade(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
            {movementType === 'adjustment' && (
              <select
                value={adjustmentDirection}
                onChange={(e) => setAdjustmentDirection(e.target.value as 'add' | 'deduct')}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
              >
                <option value="add">Audit Add (+ kg)</option>
                <option value="deduct">Shrinkage / Deduct (- kg)</option>
              </select>
            )}
            <input
              type="text"
              placeholder={
                movementType === 'dispatch' ? 'Buyer / Destination' : 'Supplier / Source Co-op'
              }
              value={sourceOrDestination}
              onChange={(e) => setSourceOrDestination(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
            <input
              type="text"
              placeholder="Notes / Moisture check / Correction reason"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
          </div>

          {(movementType === 'dispatch' || movementType === 'adjustment') && (
            <label className="inline-flex items-center gap-2 text-xs text-[#51635B] cursor-pointer">
              <input
                type="checkbox"
                checked={allowNegativeCorrection}
                onChange={(e) => setAllowNegativeCorrection(e.target.checked)}
                className="rounded border-[#DCE2D8]"
              />
              <span>
                Authorize stock correction override if balance drops below zero (requires notes)
              </span>
            </label>
          )}

          <div>
            <button
              type="submit"
              disabled={!isApproved}
              className="px-4 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] disabled:opacity-50 cursor-pointer"
            >
              Record {movementType} Movement
            </button>
          </div>
        </form>
      )}

      {showFacilities && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#123B2A]">
              Active Warehouse Facilities ({facilityGroups.length})
            </h3>
            <Warehouse className="w-5 h-5 text-[#16834B]" />
          </div>
          {facilityGroups.length === 0 ? (
            <p className="text-sm text-[#51635B]">
              No storage facilities registered yet. Log an intake movement to initialize a depot.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {facilityGroups.map((f) => (
                <div
                  key={`${f.facilityName}-${f.countyName}`}
                  className="p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] space-y-1.5"
                >
                  <p className="text-xs text-[#51635B]">{f.countyName} County</p>
                  <p className="text-sm font-bold text-[#123B2A]">{f.facilityName}</p>
                  <p className="text-xs font-mono tabular-nums text-[#16834B] font-semibold">
                    {f.netKg.toLocaleString()} kg stored · {f.commodities} lot line(s)
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(showBalances || showReportHeader) && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3 overflow-x-auto">
          <h3 className="text-base font-bold text-[#123B2A]">
            Current Facility Stock Balances ({filteredBalances.length})
          </h3>
          {filteredBalances.length === 0 ? (
            <p className="text-sm text-[#51635B]">No facility stock balances recorded yet.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#DCE2D8] text-xs text-[#51635B]">
                  <th className="py-2 pr-4">Facility &amp; County</th>
                  <th className="py-2 pr-4">Commodity</th>
                  <th className="py-2 pr-4">Grade</th>
                  <th className="py-2 pr-4 text-right">Intake (kg)</th>
                  <th className="py-2 pr-4 text-right">Dispatch (kg)</th>
                  <th className="py-2 text-right">Available Balance (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE2D8]">
                {filteredBalances.map((b, idx) => (
                  <tr key={`${b.warehouseId}-${b.cropName}-${idx}`}>
                    <td className="py-2.5 pr-4">
                      {b.facilityName} · {b.countyName}
                    </td>
                    <td className="py-2.5 pr-4 font-medium">{b.cropName}</td>
                    <td className="py-2.5 pr-4">{b.grade}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                      {b.intakeKg.toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                      {b.dispatchKg.toLocaleString()}
                    </td>
                    <td
                      className={`py-2.5 text-right font-mono tabular-nums font-bold ${
                        b.balanceKg < 0 ? 'text-[#991B1B]' : 'text-[#16834B]'
                      }`}
                    >
                      {b.balanceKg.toLocaleString()} kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {(showLedger || showReportHeader) && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3 overflow-x-auto">
          <h3 className="text-base font-bold text-[#123B2A]">
            {activeSection === 'intake_logs'
              ? `Intake Movement Logs (${filteredLots.length})`
              : activeSection === 'dispatch_logs'
                ? `Dispatch Movement Logs (${filteredLots.length})`
                : `Warehouse Movement Ledger (${filteredLots.length})`}
          </h3>
          {filteredLots.length === 0 ? (
            <p className="text-sm text-[#51635B]">No warehouse movements logged yet.</p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#DCE2D8] text-xs text-[#51635B]">
                  <th className="py-2 pr-4">Facility</th>
                  <th className="py-2 pr-4">Type</th>
                  <th className="py-2 pr-4">Commodity</th>
                  <th className="py-2 pr-4">Notes / Route</th>
                  <th className="py-2 text-right">Quantity (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE2D8]">
                {filteredLots.map((lot) => (
                  <tr key={lot.id}>
                    <td className="py-2.5 pr-4">
                      {lot.facilityName} · {lot.countyName}
                    </td>
                    <td className="py-2.5 pr-4 font-semibold capitalize">{lot.movementType}</td>
                    <td className="py-2.5 pr-4">
                      {lot.cropName} ({lot.grade})
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-[#51635B]">
                      {[lot.sourceOrDestination, lot.notes].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {Number(lot.quantityKg).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
