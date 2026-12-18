import { useMemo, useState } from 'react';
import { MessageSquare, Truck } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type { TransportJobItem, UserProfile, VehicleItem } from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

interface TransporterWorkspaceSectionProps {
  user: UserProfile;
  isApproved: boolean;
  transportJobs: TransportJobItem[];
  vehicles: VehicleItem[];
  activeSection?: string;
  onSelectSection?: (sectionId: string) => void;
  onOpenMessage?: (contextType: 'transport_job', contextId: string) => Promise<void>;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

export function TransporterWorkspaceSection({
  user,
  isApproved,
  transportJobs,
  vehicles,
  activeSection,
  onSelectSection,
  onOpenMessage,
  onRunAction,
}: TransporterWorkspaceSectionProps) {
  const isTransporter = user.roleCode === 'transporter';

  const [dispatchTab, setDispatchTab] = useState<'open' | 'active' | 'completed'>('open');
  const effectiveDispatchTab: 'open' | 'active' | 'completed' =
    activeSection === 'open_jobs'
      ? 'open'
      : activeSection === 'active_deliveries'
        ? 'active'
        : activeSection === 'completed_deliveries'
          ? 'completed'
          : dispatchTab;
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

  // Vehicle Registration form
  const [vehicleName, setVehicleName] = useState('');
  const [vehicleType, setVehicleType] = useState('Cargo Pickup');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [carryingCapacity, setCarryingCapacity] = useState('3.5');
  const [operatingArea, setOperatingArea] = useState('Nimba - Bong - Monrovia');

  // Submit Quote modal state (transporters)
  const [quotingJob, setQuotingJob] = useState<TransportJobItem | null>(null);
  const [quoteFeeInput, setQuoteFeeInput] = useState('');
  const [quoteHours, setQuoteHours] = useState('Same Day (4-6 hrs)');
  const [quoteNotes, setQuoteNotes] = useState('');

  // Post freight request form (non-transporters)
  const [pickupLocation, setPickupLocation] = useState('');
  const [destination, setDestination] = useState('');
  const [produceType, setProduceType] = useState('');
  const [weightKg, setWeightKg] = useState('800');
  const [quotedFee, setQuotedFee] = useState('65');

  const openJobs = useMemo(
    () => transportJobs.filter((j) => j.status === 'requested'),
    [transportJobs]
  );
  const myActiveJobs = useMemo(
    () =>
      transportJobs.filter(
        (j) =>
          j.transporterId === user.id && (j.status === 'claimed' || j.status === 'in_transit')
      ),
    [transportJobs, user.id]
  );
  const completedJobs = useMemo(
    () =>
      transportJobs.filter(
        (j) =>
          (j.status === 'delivered' || j.status === 'cancelled') &&
          (!isTransporter || j.transporterId === user.id || j.requesterId === user.id)
      ),
    [transportJobs, isTransporter, user.id]
  );

  const visibleJobs = isTransporter
    ? effectiveDispatchTab === 'open'
      ? openJobs
      : effectiveDispatchTab === 'active'
        ? myActiveJobs
        : completedJobs
    : transportJobs;

  const deliveredEarnings = useMemo(
    () =>
      completedJobs
        .filter((j) => j.status === 'delivered' && j.transporterId === user.id)
        .reduce((sum, j) => sum + (Number(j.quotedFee) || 0), 0),
    [completedJobs, user.id]
  );

  const showDashboardHeader = isTransporter && (!activeSection || activeSection === 'dashboard');
  const showFleetPanel = isTransporter && (!activeSection || activeSection === 'vehicles');
  const showDispatchBoard =
    !isTransporter ||
    !activeSection ||
    activeSection === 'dashboard' ||
    activeSection === 'open_jobs' ||
    activeSection === 'active_deliveries' ||
    activeSection === 'completed_deliveries';
  const showEarningsPanel = isTransporter && activeSection === 'earnings';

  return (
    <div className="space-y-6">
      {showDashboardHeader && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onSelectSection?.('open_jobs')}
            className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] cursor-pointer"
          >
            <p className="text-xs text-[#51635B]">Available Jobs</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {openJobs.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onSelectSection?.('active_deliveries')}
            className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] cursor-pointer"
          >
            <p className="text-xs text-[#51635B]">Active Deliveries</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#D97706] mt-1">
              {myActiveJobs.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onSelectSection?.('vehicles')}
            className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] cursor-pointer"
          >
            <p className="text-xs text-[#51635B]">Registered Vehicles</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {vehicles.length}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onSelectSection?.('earnings')}
            className="bg-white border border-[#DCE2D8] rounded-xl p-5 text-left hover:border-[#16834B] cursor-pointer"
          >
            <p className="text-xs text-[#51635B]">Delivered Haulage Fees</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
              ${deliveredEarnings.toFixed(2)}
            </p>
          </button>
        </div>
      )}

      {showEarningsPanel && (
        <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4 overflow-x-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#123B2A]">
                Transporter Earnings Ledger
              </h2>
              <p className="text-xs text-[#51635B]">
                Confirmed freight fees from completed deliveries in Neon PostgreSQL.
              </p>
            </div>
            <p className="font-mono tabular-nums text-lg font-bold text-[#16834B]">
              Total Earned: ${deliveredEarnings.toFixed(2)}
            </p>
          </div>

          {completedJobs.filter((j) => j.status === 'delivered' && j.transporterId === user.id)
            .length === 0 ? (
            <p className="text-sm text-[#51635B]">
              No completed deliveries recorded yet. Claim an open run and mark it delivered to see
              earnings here.
            </p>
          ) : (
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-[#E6ECE3] text-xs text-[#51635B]">
                  <th className="py-2 pr-4">Route</th>
                  <th className="py-2 pr-4">Cargo</th>
                  <th className="py-2 pr-4">Shipper</th>
                  <th className="py-2 text-right">Fee (USD)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECE3]">
                {completedJobs
                  .filter((j) => j.status === 'delivered' && j.transporterId === user.id)
                  .map((j) => (
                    <tr key={j.id}>
                      <td className="py-3 pr-4 font-semibold text-[#123B2A]">
                        {j.pickupLocation} → {j.destination}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#51635B]">
                        {j.produceType} ({j.weightKg} kg)
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#51635B]">{j.requesterName}</td>
                      <td className="py-3 text-right font-mono tabular-nums font-bold text-[#16834B]">
                        ${Number(j.quotedFee).toFixed(2)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {showFleetPanel && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch('/api/vehicles', {
                  method: 'POST',
                  body: JSON.stringify({
                    vehicleName,
                    vehicleType,
                    registrationNumber,
                    carryingCapacity: Number(carryingCapacity),
                    capacityUnit: 'tons',
                    operatingArea,
                  }),
                });
                setVehicleName('');
                setRegistrationNumber('');
              }, 'Vehicle added to your transporter fleet.');
            }}
            className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111C16]">Register Transport Vehicle</h2>
              <Truck className="w-5 h-5 text-[#15803D]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Vehicle Name (e.g. Nimba Cargo Hilux)"
                value={vehicleName}
                onChange={(e) => setVehicleName(e.target.value)}
                className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              >
                <option>Cargo Pickup</option>
                <option>Box Truck (5-Ton)</option>
                <option>Flatbed Truck (10-Ton)</option>
                <option>Tricycle / Kehkeh Freight</option>
              </select>
              <input
                type="text"
                placeholder="Plate / Reg Number"
                value={registrationNumber}
                onChange={(e) => setRegistrationNumber(e.target.value)}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
              <input
                type="number"
                step="0.5"
                min="0.5"
                placeholder="Capacity (tons)"
                value={carryingCapacity}
                onChange={(e) => setCarryingCapacity(e.target.value)}
                className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
              <input
                type="text"
                placeholder="Operating Corridor"
                value={operatingArea}
                onChange={(e) => setOperatingArea(e.target.value)}
                className="px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0]"
              />
            </div>
            <button
              type="submit"
              disabled={!isApproved}
              className="px-4 py-2.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
            >
              Register Vehicle
            </button>
          </form>

          <div className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#111C16]">
              My Fleet ({vehicles.length})
            </h2>
            {vehicles.length === 0 ? (
              <p className="text-sm text-[#4A5D52]">
                No vehicles registered yet. Add your pickup, truck, or tricycle to select it when
                claiming freight runs.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E6DF]">
                {vehicles.map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#111C16]">
                        {v.vehicleName} · {v.vehicleType}
                      </p>
                      <p className="text-xs text-[#4A5D52]">
                        {v.registrationNumber ? `Plate: ${v.registrationNumber} · ` : ''}
                        {v.operatingArea || 'National routes'}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#15803D]">
                      {v.carryingCapacity} {v.capacityUnit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showDispatchBoard && (
      <section className="bg-white border border-[#E2E6DF] rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#111C16]">
              {isTransporter ? 'Freight Dispatch & Run Management' : 'Produce Freight Dispatch'}
            </h2>
            <p className="text-xs text-[#4A5D52]">
              {isTransporter
                ? 'Atomic job claiming prevents duplicate claims; only the assigned transporter can update transit & delivery.'
                : 'Post produce transport requests and track transporter progress.'}
            </p>
          </div>

          {isTransporter && (
            <div className="flex items-center gap-1 p-1 bg-[#EAEFE7] rounded-lg self-start">
              <button
                type="button"
                onClick={() => {
                  setDispatchTab('open');
                  onSelectSection?.('open_jobs');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  effectiveDispatchTab === 'open' ? 'bg-white text-[#111C16]' : 'text-[#4A5D52]'
                }`}
              >
                Open Board ({openJobs.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDispatchTab('active');
                  onSelectSection?.('active_deliveries');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  effectiveDispatchTab === 'active' ? 'bg-white text-[#111C16]' : 'text-[#4A5D52]'
                }`}
              >
                My Active Runs ({myActiveJobs.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setDispatchTab('completed');
                  onSelectSection?.('completed_deliveries');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  effectiveDispatchTab === 'completed'
                    ? 'bg-white text-[#111C16]'
                    : 'text-[#4A5D52]'
                }`}
              >
                Completed ({completedJobs.length})
              </button>
            </div>
          )}
        </div>

        {!isTransporter && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch('/api/transport-jobs', {
                  method: 'POST',
                  body: JSON.stringify({
                    pickupLocation,
                    destination,
                    produceType,
                    weightKg: Number(weightKg),
                    quotedFee: Number(quotedFee),
                  }),
                });
                setPickupLocation('');
                setDestination('');
                setProduceType('');
              }, 'Freight job posted to Transporter Dispatch Board.');
            }}
            className="space-y-2.5 pb-4 border-b border-[#E2E6DF]"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="text"
                required
                placeholder="Pickup location (e.g. Ganta Depot)"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-[#D4DDD0]"
              />
              <input
                type="text"
                required
                placeholder="Destination (e.g. Red Light)"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-[#D4DDD0]"
              />
              <input
                type="text"
                required
                placeholder="Cargo (e.g. 20 sacks country rice)"
                value={produceType}
                onChange={(e) => setProduceType(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-[#D4DDD0]"
              />
              <input
                type="number"
                placeholder="Weight kg"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
              <input
                type="number"
                placeholder="Offered fee USD"
                value={quotedFee}
                onChange={(e) => setQuotedFee(e.target.value)}
                className="px-3 py-2 text-xs font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
              />
              <button
                type="submit"
                disabled={!isApproved}
                className="sm:col-span-2 px-3.5 py-2 rounded-lg bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
              >
                Post Freight Request
              </button>
            </div>
          </form>
        )}

        {isTransporter && effectiveDispatchTab === 'open' && vehicles.length > 0 && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-[#111C16]">Assign Vehicle on Claim:</span>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#D4DDD0] bg-[#FAFBF9]"
            >
              <option value="">Any registered vehicle</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.vehicleName} ({v.carryingCapacity} {v.capacityUnit})
                </option>
              ))}
            </select>
          </div>
        )}

        {visibleJobs.length === 0 ? (
          <p className="text-sm text-[#4A5D52]">No freight jobs in this view right now.</p>
        ) : (
          <div className="divide-y divide-[#E2E6DF]">
            {visibleJobs.map((job) => {
              const isMine = job.transporterId === user.id;
              return (
                <div key={job.id} className="py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar
                        name={job.requesterName}
                        avatarUrl={job.requesterAvatarUrl}
                        size="sm"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#111C16]">
                          {job.pickupLocation} → {job.destination}
                        </p>
                        <p className="text-xs text-[#4A5D52]">
                          {job.produceType} · {job.weightKg} kg · Status:{' '}
                          <span className="font-semibold text-[#111C16]">{job.status}</span>
                        </p>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-bold text-[#15803D]">
                      ${Number(job.quotedFee).toFixed(2)}
                    </span>
                  </div>

                  {job.transporterName && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pl-11 text-xs text-[#4A5D52]">
                      <div className="flex items-center gap-2">
                        <UserAvatar
                          name={job.transporterName}
                          avatarUrl={job.transporterAvatarUrl}
                          size="xs"
                        />
                        <span>
                          Assigned Transporter: {job.transporterName}
                          {isMine ? ' (You)' : ''}
                        </span>
                      </div>
                      {onOpenMessage && (job.requesterId === user.id || job.transporterId === user.id) && (
                        <button
                          type="button"
                          onClick={() => void onOpenMessage('transport_job', job.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#DCE2D8] bg-white text-[#123B2A] font-semibold hover:bg-[#F8F7F0] cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3 text-[#16834B]" />
                          <span>
                            {job.transporterId === user.id ? 'Message Shipper' : 'Message Transporter'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {Array.isArray(job.statusHistory) && job.statusHistory.length > 0 && (
                    <div className="pl-11 space-y-1">
                      {job.statusHistory.slice(-3).map((entry, idx) => (
                        <p key={`${job.id}-hist-${idx}`} className="text-[11px] text-[#4A5D52]">
                          <span className="font-mono font-semibold text-[#111C16]">
                            {entry.status}
                          </span>{' '}
                          · {entry.note} ({new Date(entry.at).toLocaleString()})
                        </p>
                      ))}
                    </div>
                  )}

                  {isTransporter && isApproved && job.status !== 'delivered' && job.status !== 'cancelled' && (
                    <div className="flex flex-wrap items-center gap-2 pl-11">
                      {job.status === 'requested' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setQuotingJob(job);
                              setQuoteFeeInput(String(Number(job.quotedFee) || 55));
                              setQuoteHours('Same Day (4-6 hrs)');
                              setQuoteNotes('');
                            }}
                            className="px-3 py-1.5 rounded-md border border-[#D4DDD0] text-[#111C16] text-xs font-semibold hover:bg-[#FAFBF9] cursor-pointer"
                          >
                            Submit Quote
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onRunAction(
                                () =>
                                  apiFetch(`/api/transport-jobs/${job.id}/status`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({
                                      status: 'claimed',
                                      vehicleId: selectedVehicleId || undefined,
                                    }),
                                  }),
                                'Freight job claimed.'
                              )
                            }
                            className="px-3 py-1.5 rounded-md bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                          >
                            Claim Run
                          </button>
                        </>
                      )}
                      {job.status === 'claimed' && isMine && (
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/transport-jobs/${job.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'in_transit' }),
                                }),
                              'Status updated to In Transit.'
                            )
                          }
                          className="px-3 py-1.5 rounded-md bg-[#132A1E] text-white text-xs font-semibold cursor-pointer"
                        >
                          Start Transit
                        </button>
                      )}
                      {job.status === 'in_transit' && isMine && (
                        <button
                          type="button"
                          onClick={() =>
                            void onRunAction(
                              () =>
                                apiFetch(`/api/transport-jobs/${job.id}/status`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ status: 'delivered' }),
                                }),
                              'Delivery confirmed.'
                            )
                          }
                          className="px-3 py-1.5 rounded-md bg-[#15803D] text-white text-xs font-semibold cursor-pointer"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
      )}

      {quotingJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/transport-jobs/${quotingJob.id}/quotes`, {
                  method: 'POST',
                  body: JSON.stringify({
                    quotedFee: Number(quoteFeeInput),
                    estimatedHours: quoteHours,
                    vehicleId: selectedVehicleId || undefined,
                    notes: quoteNotes,
                  }),
                });
                setQuotingJob(null);
              }, 'Transport quotation submitted to shipper.');
            }}
            className="w-full max-w-md bg-white border border-[#D8DFD4] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs text-[#4A5D52]">
                {quotingJob.pickupLocation} → {quotingJob.destination}
              </p>
              <h3 className="text-lg font-bold text-[#111C16]">Submit Transport Quotation</h3>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Quoted Fee (USD)</label>
                <input
                  type="number"
                  min="5"
                  step="0.5"
                  required
                  value={quoteFeeInput}
                  onChange={(e) => setQuoteFeeInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Estimated Transit Window</label>
                <input
                  type="text"
                  required
                  value={quoteHours}
                  onChange={(e) => setQuoteHours(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Carrier Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Dry covered pickup, ready tomorrow 7am"
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuotingJob(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#D4DDD0] text-[#4A5D52] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white cursor-pointer"
              >
                Send Quote
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
