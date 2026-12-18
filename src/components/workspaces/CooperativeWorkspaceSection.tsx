import { useState } from 'react';
import { Package, Pencil, Sprout, Users } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  CooperativeItem,
  CooperativeMemberItem,
  CountyItem,
  UserProfile,
} from '../../types/agribridge.ts';

interface CooperativeWorkspaceSectionProps {
  user: UserProfile;
  counties: CountyItem[];
  isApproved: boolean;
  cooperatives: CooperativeItem[];
  activeSection?: string;
  onSelectSection?: (sectionId: string) => void;
  searchQuery?: string;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

export function CooperativeWorkspaceSection({
  user,
  counties,
  isApproved,
  cooperatives,
  activeSection,
  onSelectSection,
  searchQuery = '',
  onRunAction,
}: CooperativeWorkspaceSectionProps) {
  const defaultCountyId = user.countyId ?? counties[0]?.id ?? '';

  const [coopName, setCoopName] = useState('');
  const [coopCountyId, setCoopCountyId] = useState(defaultCountyId);
  const [coopCommodities, setCoopCommodities] = useState('Cocoa, Rice, Cassava');
  const [coopDesc, setCoopDesc] = useState('');

  const [editingCoop, setEditingCoop] = useState<CooperativeItem | null>(null);
  const [editCoopName, setEditCoopName] = useState('');
  const [editCoopCommodities, setEditCoopCommodities] = useState('');
  const [editCoopDistrict, setEditCoopDistrict] = useState('');
  const [editCoopDesc, setEditCoopDesc] = useState('');

  const [memberCoopId, setMemberCoopId] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberLocation, setMemberLocation] = useState('');
  const [memberCrops, setMemberCrops] = useState('Cocoa, Rice');
  const [memberQty, setMemberQty] = useState('150');
  const [memberPayout, setMemberPayout] = useState('320');

  const [editingMember, setEditingMember] = useState<{
    coopId: string;
    member: CooperativeMemberItem;
  } | null>(null);
  const [editQty, setEditQty] = useState('');
  const [editPayout, setEditPayout] = useState('');

  const targetCoopId = memberCoopId || cooperatives[0]?.id || '';
  const totalMembers = cooperatives.reduce((s, c) => s + (c.activeMemberCount ?? 0), 0);
  const totalPooledKg = cooperatives.reduce((s, c) => s + (c.totalContributedKg ?? 0), 0);
  const totalPayouts = cooperatives.reduce((s, c) => s + (c.totalPayouts ?? 0), 0);

  const q = searchQuery.trim().toLowerCase();
  const filteredCoops = q
    ? cooperatives.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.countyName.toLowerCase().includes(q) ||
          c.focusCommodities.toLowerCase().includes(q) ||
          (c.members ?? []).some((m) => m.memberName.toLowerCase().includes(q))
      )
    : cooperatives;

  const isDashboard = !activeSection || activeSection === 'dashboard';
  const showRegisterCoop = !activeSection || activeSection === 'coop_profile';
  const showAddMember = !activeSection || activeSection === 'members';
  const showRoster =
    !activeSection ||
    activeSection === 'dashboard' ||
    activeSection === 'coop_profile' ||
    activeSection === 'members';

  return (
    <div className="space-y-6">
      {isDashboard && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
              <p className="text-xs text-[#51635B]">Cooperative Unions</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                {cooperatives.length}
              </p>
            </div>
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
              <p className="text-xs text-[#51635B]">Active Farmer Members</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
                {totalMembers}
              </p>
            </div>
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
              <p className="text-xs text-[#51635B]">Pooled Produce Volume</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
                {totalPooledKg.toLocaleString()} kg
              </p>
            </div>
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
              <p className="text-xs text-[#51635B]">Member Payouts</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
                ${totalPayouts.toFixed(2)}
              </p>
            </div>
          </div>

          {onSelectSection && (
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-[#123B2A]">Cooperative Quick Actions</h2>
                <p className="text-xs text-[#51635B]">
                  Manage member rosters, list aggregated produce lots, or dispatch warehouse storage.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSection('members')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-[#16834B]" />
                  <span>Add Member</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSection('aggregated_produce')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                >
                  <Sprout className="w-3.5 h-3.5" />
                  <span>Publish Pooled Produce</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSection('warehouse')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Warehouse Storage</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {(showRegisterCoop || showAddMember) && (
        <div
          className={`grid grid-cols-1 ${showRegisterCoop && showAddMember ? 'lg:grid-cols-2' : ''} gap-6`}
        >
          {showRegisterCoop && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onRunAction(async () => {
                  await apiFetch('/api/cooperatives', {
                    method: 'POST',
                    body: JSON.stringify({
                      countyId: coopCountyId || counties[0]?.id,
                      name: coopName,
                      focusCommodities: coopCommodities,
                      description: coopDesc,
                    }),
                  });
                  setCoopName('');
                  setCoopDesc('');
                }, 'Cooperative union registered.');
              }}
              className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
            >
              <h2 className="text-lg font-bold text-[#123B2A]">Register Cooperative Union</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Cooperative Name"
                  value={coopName}
                  onChange={(e) => setCoopName(e.target.value)}
                  className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                />
                <select
                  value={coopCountyId}
                  onChange={(e) => setCoopCountyId(e.target.value)}
                  className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                >
                  {counties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Focus Commodities"
                  value={coopCommodities}
                  onChange={(e) => setCoopCommodities(e.target.value)}
                  className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                />
                <input
                  type="text"
                  placeholder="Brief cooperative summary"
                  value={coopDesc}
                  onChange={(e) => setCoopDesc(e.target.value)}
                  className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                />
              </div>
              <button
                type="submit"
                disabled={!isApproved}
                className="px-4 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] disabled:opacity-50 cursor-pointer"
              >
                Register Cooperative
              </button>
            </form>
          )}

          {showAddMember && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!targetCoopId) return;
                void onRunAction(async () => {
                  await apiFetch(`/api/cooperatives/${targetCoopId}/members`, {
                    method: 'POST',
                    body: JSON.stringify({
                      memberName,
                      phone: memberPhone,
                      farmLocation: memberLocation,
                      primaryCrops: memberCrops,
                      contributedQuantity: Number(memberQty),
                      unit: 'kg',
                      payoutAmount: Number(memberPayout),
                    }),
                  });
                  setMemberName('');
                  setMemberPhone('');
                  setMemberLocation('');
                }, 'Farmer member added to cooperative roster.');
              }}
              className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#123B2A]">Add Cooperative Member</h2>
                <Users className="w-5 h-5 text-[#16834B]" />
              </div>
              {cooperatives.length === 0 ? (
                <p className="text-sm text-[#51635B]">
                  Register a cooperative union first before adding farmer members.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={targetCoopId}
                      onChange={(e) => setMemberCoopId(e.target.value)}
                      className="sm:col-span-2 px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                    >
                      {cooperatives.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.countyName})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Member Full Name"
                      value={memberName}
                      onChange={(e) => setMemberName(e.target.value)}
                      className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                    />
                    <input
                      type="tel"
                      placeholder="Phone (+231...)"
                      value={memberPhone}
                      onChange={(e) => setMemberPhone(e.target.value)}
                      className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                    />
                    <input
                      type="text"
                      placeholder="Town / Community"
                      value={memberLocation}
                      onChange={(e) => setMemberLocation(e.target.value)}
                      className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                    />
                    <input
                      type="text"
                      placeholder="Primary Crops"
                      value={memberCrops}
                      onChange={(e) => setMemberCrops(e.target.value)}
                      className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Contribution (kg)"
                      value={memberQty}
                      onChange={(e) => setMemberQty(e.target.value)}
                      className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#DCE2D8]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Payout USD"
                      value={memberPayout}
                      onChange={(e) => setMemberPayout(e.target.value)}
                      className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#DCE2D8]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={!isApproved || !targetCoopId}
                    className="px-4 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] disabled:opacity-50 cursor-pointer"
                  >
                    Add Member &amp; Log Contribution
                  </button>
                </>
              )}
            </form>
          )}
        </div>
      )}

      {showRoster && (
        <div className="space-y-4">
          {filteredCoops.length === 0 ? (
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 text-sm text-[#51635B]">
              No cooperative unions recorded yet.
            </div>
          ) : (
            filteredCoops.map((coop) => {
              const roster = coop.members ?? [];
              return (
                <div
                  key={coop.id}
                  className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#DCE2D8]">
                    <div>
                      <p className="text-xs text-[#51635B]">
                        {coop.countyName}
                        {coop.districtName ? ` · ${coop.districtName}` : ''} ·{' '}
                        {coop.focusCommodities}
                      </p>
                      <h3 className="text-lg font-bold text-[#123B2A]">{coop.name}</h3>
                      {coop.description && (
                        <p className="text-xs text-[#51635B] mt-0.5">{coop.description}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="text-right">
                        <p className="text-[11px] text-[#51635B]">Active Members</p>
                        <p className="text-sm font-bold font-mono tabular-nums text-[#123B2A]">
                          {coop.activeMemberCount ?? 0}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-[#51635B]">Pooled Volume</p>
                        <p className="text-sm font-bold font-mono tabular-nums text-[#16834B]">
                          {(coop.totalContributedKg ?? 0).toLocaleString()} kg
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-[#51635B]">Member Payouts</p>
                        <p className="text-sm font-bold font-mono tabular-nums text-[#123B2A]">
                          ${(coop.totalPayouts ?? 0).toFixed(2)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCoop(coop);
                          setEditCoopName(coop.name);
                          setEditCoopCommodities(coop.focusCommodities);
                          setEditCoopDistrict(coop.districtName ?? '');
                          setEditCoopDesc(coop.description);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit Profile</span>
                      </button>
                    </div>
                  </div>

                  {activeSection !== 'coop_profile' && (
                    <>
                      {roster.length === 0 ? (
                        <p className="text-xs text-[#51635B]">
                          No members registered in this cooperative yet.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left">
                            <thead>
                              <tr className="border-b border-[#DCE2D8] text-[#51635B]">
                                <th className="py-2 pr-3">Member</th>
                                <th className="py-2 pr-3">Location &amp; Crops</th>
                                <th className="py-2 pr-3 text-right">Contribution</th>
                                <th className="py-2 pr-3 text-right">Payout</th>
                                <th className="py-2 pr-3">Status</th>
                                <th className="py-2 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#DCE2D8]">
                              {roster.map((m) => (
                                <tr key={m.id}>
                                  <td className="py-2.5 pr-3">
                                    <p className="font-semibold text-[#123B2A]">{m.memberName}</p>
                                    {m.phone && <p className="text-[#51635B]">{m.phone}</p>}
                                  </td>
                                  <td className="py-2.5 pr-3 text-[#51635B]">
                                    {m.farmLocation || 'District member'} · {m.primaryCrops}
                                  </td>
                                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                                    {Number(m.contributedQuantity).toLocaleString()} {m.unit}
                                  </td>
                                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-[#16834B]">
                                    ${Number(m.payoutAmount).toFixed(2)}
                                  </td>
                                  <td className="py-2.5 pr-3 font-semibold capitalize">
                                    {m.status}
                                  </td>
                                  <td className="py-2.5 text-right space-x-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingMember({ coopId: coop.id, member: m });
                                        setEditQty(String(m.contributedQuantity));
                                        setEditPayout(String(m.payoutAmount));
                                      }}
                                      className="px-2 py-1 rounded border border-[#DCE2D8] text-[#123B2A] font-semibold cursor-pointer"
                                    >
                                      Update
                                    </button>
                                    {m.status !== 'removed' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void onRunAction(
                                            () =>
                                              apiFetch(
                                                `/api/cooperatives/${coop.id}/members/${m.id}`,
                                                {
                                                  method: 'PATCH',
                                                  body: JSON.stringify({ status: 'removed' }),
                                                }
                                              ),
                                            `${m.memberName} marked removed (historical contributions & payouts preserved).`
                                          )
                                        }
                                        className="px-2 py-1 rounded border border-[#E5D3D0] text-[#991B1B] font-semibold cursor-pointer"
                                      >
                                        Remove
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {editingCoop && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/cooperatives/${editingCoop.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    name: editCoopName,
                    focusCommodities: editCoopCommodities,
                    districtName: editCoopDistrict,
                    description: editCoopDesc,
                  }),
                });
                setEditingCoop(null);
              }, `Updated cooperative profile for ${editCoopName}.`);
            }}
            className="w-full max-w-md bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#123B2A]">Edit Cooperative Profile</h3>
            <div className="space-y-3">
              <input
                type="text"
                required
                value={editCoopName}
                onChange={(e) => setEditCoopName(e.target.value)}
                placeholder="Cooperative Name"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
              <input
                type="text"
                value={editCoopCommodities}
                onChange={(e) => setEditCoopCommodities(e.target.value)}
                placeholder="Focus Commodities"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
              <input
                type="text"
                value={editCoopDistrict}
                onChange={(e) => setEditCoopDistrict(e.target.value)}
                placeholder="District"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
              <textarea
                rows={2}
                value={editCoopDesc}
                onChange={(e) => setEditCoopDesc(e.target.value)}
                placeholder="Cooperative summary"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingCoop(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#DCE2D8] text-[#51635B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#16834B] text-white cursor-pointer"
              >
                Save Cooperative
              </button>
            </div>
          </form>
        </div>
      )}

      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(
                  `/api/cooperatives/${editingMember.coopId}/members/${editingMember.member.id}`,
                  {
                    method: 'PATCH',
                    body: JSON.stringify({
                      contributedQuantity: Number(editQty),
                      payoutAmount: Number(editPayout),
                    }),
                  }
                );
                setEditingMember(null);
              }, `Updated contribution & payout for ${editingMember.member.memberName}.`);
            }}
            className="w-full max-w-sm bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#123B2A]">
              Update Member: {editingMember.member.memberName}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Contributed Quantity ({editingMember.member.unit})
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#DCE2D8]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Payout Amount (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editPayout}
                  onChange={(e) => setEditPayout(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#DCE2D8]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#DCE2D8] text-[#51635B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#16834B] text-white cursor-pointer"
              >
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
