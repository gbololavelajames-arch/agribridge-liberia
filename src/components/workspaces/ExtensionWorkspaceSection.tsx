import { useEffect, useState } from 'react';
import { BookOpen, Pencil, Printer, Sprout, Users } from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import type {
  AdvisoryItem,
  CountyFarmerDirectoryData,
  CountyItem,
  UserProfile,
} from '../../types/agribridge.ts';
import { UserAvatar } from '../UserAvatar.tsx';

interface ExtensionWorkspaceSectionProps {
  user: UserProfile;
  counties: CountyItem[];
  isApproved: boolean;
  myRecords: AdvisoryItem[];
  activeSection?: string;
  searchQuery?: string;
  onRunAction: (fn: () => Promise<void>, successText: string) => Promise<void>;
}

export function ExtensionWorkspaceSection({
  user,
  counties,
  isApproved,
  myRecords,
  activeSection,
  searchQuery = '',
  onRunAction,
}: ExtensionWorkspaceSectionProps) {
  const lockedCountyId = user.roleCode === 'extension_officer' ? user.countyId : null;
  const [recordType, setRecordType] = useState<'advisory' | 'farm_visit' | 'pest_inspection'>(
    activeSection === 'farm_visits' ? 'farm_visit' : 'advisory'
  );
  const [countyId, setCountyId] = useState(lockedCountyId ?? counties[0]?.id ?? '');
  const [districtName, setDistrictName] = useState('');
  const [subjectName, setSubjectName] = useState('');
  const [cropOrTopic, setCropOrTopic] = useState('Cocoa');
  const [attendeesCount, setAttendeesCount] = useState('12');
  const [severity, setSeverity] = useState('Advisory');
  const [notes, setNotes] = useState('');

  const [directory, setDirectory] = useState<CountyFarmerDirectoryData | null>(null);

  const [editingRecord, setEditingRecord] = useState<AdvisoryItem | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editCrop, setEditCrop] = useState('');
  const [editSeverity, setEditSeverity] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editAttendees, setEditAttendees] = useState('0');

  useEffect(() => {
    if (activeSection === 'farm_visits') {
      setRecordType('farm_visit');
      setSeverity('Field Inspection');
    } else if (activeSection === 'advisories') {
      setRecordType('advisory');
      setSeverity('Advisory');
    }
  }, [activeSection]);

  useEffect(() => {
    if (!isApproved) return;
    let active = true;
    apiFetch<CountyFarmerDirectoryData>('/api/extension/county-directory')
      .then((res) => {
        if (active) setDirectory(res);
      })
      .catch(() => {
        // handled silently
      });
    return () => {
      active = false;
    };
  }, [isApproved, user.id]);

  const advisoriesOnly = myRecords.filter((r) => (r.recordType ?? 'advisory') === 'advisory');
  const fieldVisitsOnly = myRecords.filter(
    (r) => r.recordType === 'farm_visit' || r.recordType === 'pest_inspection'
  );
  const totalAttendees = myRecords.reduce((sum, r) => sum + (Number(r.attendeesCount) || 0), 0);

  const q = searchQuery.trim().toLowerCase();
  const baseRecords =
    activeSection === 'farm_visits'
      ? fieldVisitsOnly
      : activeSection === 'advisories'
        ? advisoriesOnly
        : myRecords;
  const displayedRecords = q
    ? baseRecords.filter(
        (r) =>
          r.subjectName.toLowerCase().includes(q) ||
          r.cropOrTopic.toLowerCase().includes(q) ||
          r.countyName.toLowerCase().includes(q) ||
          (r.districtName ?? '').toLowerCase().includes(q)
      )
    : baseRecords;

  const displayedFarmers = (directory?.farmers ?? []).filter((f) => {
    if (!q) return true;
    return (
      f.fullName.toLowerCase().includes(q) ||
      (f.districtName ?? '').toLowerCase().includes(q) ||
      f.primaryCrops.toLowerCase().includes(q)
    );
  });

  const isDashboard = !activeSection || activeSection === 'dashboard';
  const showFarmers = activeSection === 'county_farmers';
  const showForm =
    !activeSection || activeSection === 'farm_visits' || activeSection === 'advisories';
  const showRecords =
    !activeSection ||
    activeSection === 'dashboard' ||
    activeSection === 'farm_visits' ||
    activeSection === 'advisories';
  const showReports = activeSection === 'reports';

  return (
    <div className="space-y-6">
      {isDashboard && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Assigned County Farmers</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {directory?.farmers.length ?? 0}
            </p>
          </div>
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Farm Visits &amp; Inspections</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
              {fieldVisitsOnly.length}
            </p>
          </div>
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Published Advisories</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {advisoriesOnly.length}
            </p>
          </div>
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-4">
            <p className="text-xs text-[#51635B]">Farmers Reached</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
              {totalAttendees.toLocaleString()}
            </p>
          </div>
        </div>
      )}

      {showFarmers && (
        <div className="space-y-6">
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#123B2A]">
                  Assigned County Farmers ({displayedFarmers.length})
                </h2>
                <p className="text-xs text-[#51635B]">
                  Verified farmers and agricultural cooperatives operating inside your assigned
                  county jurisdiction.
                </p>
              </div>
              <Users className="w-5 h-5 text-[#16834B]" />
            </div>

            {displayedFarmers.length === 0 ? (
              <p className="text-sm text-[#51635B]">
                No verified farmers registered in this county yet.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE2D8]">
                {displayedFarmers.map((farmer) => (
                  <div
                    key={farmer.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={farmer.fullName}
                        avatarUrl={farmer.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#123B2A] truncate">
                          {farmer.fullName}
                        </p>
                        <p className="text-xs text-[#51635B] truncate">
                          {farmer.countyName || 'Unassigned'}
                          {farmer.districtName ? ` · ${farmer.districtName}` : ''}
                          {farmer.communityName ? ` · ${farmer.communityName}` : ''}
                          {farmer.phone ? ` · ${farmer.phone}` : ''}
                        </p>
                        <p className="text-[11px] text-[#16834B] truncate">
                          Crops: {farmer.primaryCrops}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono tabular-nums font-bold text-[#123B2A]">
                        {farmer.farmsCount} registered farm(s)
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(directory?.cooperatives.length ?? 0) > 0 && (
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#123B2A]">
                  County Cooperatives ({directory?.cooperatives.length ?? 0})
                </h3>
                <Sprout className="w-4 h-4 text-[#16834B]" />
              </div>
              <div className="divide-y divide-[#DCE2D8]">
                {directory?.cooperatives.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#123B2A]">{c.name}</p>
                      <p className="text-xs text-[#51635B]">
                        {c.countyName} · Lead: {c.managerName}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-[#16834B]">{c.focusCommodities}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void onRunAction(async () => {
              await apiFetch('/api/advisories', {
                method: 'POST',
                body: JSON.stringify({
                  recordType,
                  countyId: lockedCountyId ?? (countyId || null),
                  districtName,
                  subjectName,
                  cropOrTopic,
                  attendeesCount: Number(attendeesCount) || 0,
                  severity,
                  notes,
                }),
              });
              setSubjectName('');
              setDistrictName('');
              setNotes('');
            }, `Field ${recordType.replace('_', ' ')} published.`);
          }}
          className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#123B2A]">
                Extension Officer Field Operations
              </h2>
              <p className="text-xs text-[#51635B]">
                {lockedCountyId
                  ? `County Jurisdiction: ${counties.find((c) => c.id === lockedCountyId)?.name ?? 'Assigned County'}`
                  : 'Publish seasonal advisories, farm visits, and pest inspections.'}
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#F8F7F0] border border-[#DCE2D8] rounded-lg self-start">
              {(
                [
                  { id: 'advisory', label: 'Advisory' },
                  { id: 'farm_visit', label: 'Farm Visit' },
                  { id: 'pest_inspection', label: 'Pest Inspection' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setRecordType(t.id);
                    if (t.id === 'pest_inspection') setSeverity('Pest Alert');
                    else if (t.id === 'farm_visit') setSeverity('Field Inspection');
                    else setSeverity('Advisory');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    recordType === t.id ? 'bg-[#123B2A] text-white' : 'text-[#51635B]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder={
                recordType === 'farm_visit'
                  ? 'Farm or Cooperative Visited (e.g. Suakoko Rice Union)'
                  : recordType === 'pest_inspection'
                    ? 'Pest Finding Headline (e.g. Black Pod Notice - Zoe-Geh)'
                    : 'Advisory Headline'
              }
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              className="sm:col-span-3 px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
            <select
              value={lockedCountyId ?? countyId}
              disabled={Boolean(lockedCountyId)}
              onChange={(e) => setCountyId(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] disabled:bg-[#F8F7F0]"
            >
              {counties.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="District / Town"
              value={districtName}
              onChange={(e) => setDistrictName(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
            <input
              type="text"
              placeholder="Crop or Topic"
              value={cropOrTopic}
              onChange={(e) => setCropOrTopic(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            >
              <option>Advisory</option>
              <option>Field Inspection</option>
              <option>Pest Alert</option>
              <option>Urgent Quarantine</option>
              <option>Harvest Timing</option>
            </select>
            <input
              type="number"
              min="0"
              placeholder="Farmers Reached / Attendees"
              value={attendeesCount}
              onChange={(e) => setAttendeesCount(e.target.value)}
              className="px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#DCE2D8]"
            />
            <textarea
              rows={3}
              required
              placeholder="Document agronomic recommendations, inspection observations, and follow-up plan (10+ characters)..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="sm:col-span-3 px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
            />
          </div>
          <button
            type="submit"
            disabled={!isApproved}
            className="px-4 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] disabled:opacity-50 cursor-pointer"
          >
            Publish {recordType.replace('_', ' ')}
          </button>
        </form>
      )}

      {showRecords && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#123B2A]">
              {activeSection === 'farm_visits'
                ? `Farm Visits & Pest Inspections (${displayedRecords.length})`
                : activeSection === 'advisories'
                  ? `Crop Advisories (${displayedRecords.length})`
                  : `My Field Records & Advisories (${displayedRecords.length})`}
            </h3>
            <BookOpen className="w-4 h-4 text-[#16834B]" />
          </div>
          {displayedRecords.length === 0 ? (
            <p className="text-sm text-[#51635B]">No extension field records published yet.</p>
          ) : (
            <div className="divide-y divide-[#DCE2D8]">
              {displayedRecords.map((rec) => (
                <div
                  key={rec.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
                >
                  <div className="space-y-1">
                    <p className="text-xs text-[#51635B] capitalize">
                      {(rec.recordType ?? 'advisory').replace('_', ' ')} · {rec.countyName}
                      {rec.districtName ? ` · ${rec.districtName}` : ''} · {rec.cropOrTopic} ·{' '}
                      {rec.severity} · {rec.recordedDate}
                    </p>
                    <p className="text-sm font-bold text-[#123B2A]">{rec.subjectName}</p>
                    <p className="text-xs text-[#51635B]">{rec.notes}</p>
                    <p className="text-[11px] font-mono text-[#51635B]">
                      Attendees: {rec.attendeesCount ?? 0} · Status:{' '}
                      <span className="font-semibold text-[#123B2A]">
                        {rec.status ?? 'published'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRecord(rec);
                        setEditSubject(rec.subjectName);
                        setEditCrop(rec.cropOrTopic);
                        setEditSeverity(rec.severity);
                        setEditNotes(rec.notes);
                        setEditAttendees(String(rec.attendeesCount ?? 0));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onRunAction(
                          () =>
                            apiFetch(`/api/advisories/${rec.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({
                                status: rec.status === 'archived' ? 'published' : 'archived',
                              }),
                            }),
                          rec.status === 'archived' ? 'Record republished.' : 'Record archived.'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#51635B] cursor-pointer"
                    >
                      {rec.status === 'archived' ? 'Republish' : 'Archive'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showReports && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#DCE2D8]">
            <div>
              <h2 className="text-lg font-bold text-[#123B2A]">
                County Extension Field Summary Report
              </h2>
              <p className="text-xs text-[#51635B]">
                Prepared by {user.fullName} · {user.countyName || 'National'} County
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#1A4B37] cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Extension Report</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-3.5 rounded-lg bg-[#F8F7F0] border border-[#DCE2D8]">
              <p className="text-[11px] text-[#51635B]">Farmers in County</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#123B2A]">
                {directory?.farmers.length ?? 0}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F8F7F0] border border-[#DCE2D8]">
              <p className="text-[11px] text-[#51635B]">Farm Visits</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#16834B]">
                {fieldVisitsOnly.length}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F8F7F0] border border-[#DCE2D8]">
              <p className="text-[11px] text-[#51635B]">Crop Advisories</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#123B2A]">
                {advisoriesOnly.length}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F8F7F0] border border-[#DCE2D8]">
              <p className="text-[11px] text-[#51635B]">Total Attendees</p>
              <p className="text-lg font-bold font-mono tabular-nums text-[#16834B]">
                {totalAttendees.toLocaleString()}
              </p>
            </div>
          </div>

          {myRecords.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#DCE2D8] text-[#51635B]">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Headline</th>
                    <th className="py-2 pr-3">Crop / Topic</th>
                    <th className="py-2 text-right">Attendees</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE2D8]">
                  {myRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-2 pr-3 font-mono">{rec.recordedDate}</td>
                      <td className="py-2 pr-3 capitalize">
                        {(rec.recordType ?? 'advisory').replace('_', ' ')}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-[#123B2A]">{rec.subjectName}</td>
                      <td className="py-2 pr-3">{rec.cropOrTopic}</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {rec.attendeesCount ?? 0}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {editingRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRunAction(async () => {
                await apiFetch(`/api/advisories/${editingRecord.id}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    subjectName: editSubject,
                    cropOrTopic: editCrop,
                    severity: editSeverity,
                    notes: editNotes,
                    attendeesCount: Number(editAttendees) || 0,
                  }),
                });
                setEditingRecord(null);
              }, `Updated field record ${editSubject}.`);
            }}
            className="w-full max-w-md bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-[#123B2A]">Edit Extension Record</h3>
            <div className="space-y-3">
              <input
                type="text"
                required
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editCrop}
                  onChange={(e) => setEditCrop(e.target.value)}
                  placeholder="Crop / Topic"
                  className="px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
                />
                <input
                  type="number"
                  min="0"
                  value={editAttendees}
                  onChange={(e) => setEditAttendees(e.target.value)}
                  placeholder="Attendees"
                  className="px-3 py-2 text-sm font-mono rounded-lg border border-[#DCE2D8]"
                />
              </div>
              <select
                value={editSeverity}
                onChange={(e) => setEditSeverity(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              >
                <option>Advisory</option>
                <option>Field Inspection</option>
                <option>Pest Alert</option>
                <option>Urgent Quarantine</option>
                <option>Harvest Timing</option>
              </select>
              <textarea
                rows={3}
                required
                minLength={10}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="px-3.5 py-2 text-xs rounded-lg border border-[#DCE2D8] text-[#51635B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#16834B] text-white cursor-pointer"
              >
                Save Record
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
