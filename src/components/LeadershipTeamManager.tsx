import { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Plus, Save, Trash2, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { TeamMemberItem } from '../types/agribridge.ts';
import { ProfilePictureUploader } from './ProfilePictureUploader.tsx';

interface MemberDraft {
  fullName: string;
  roleTitle: string;
  department: string;
  bio: string;
  publicEmail: string;
  publicPhone: string;
  contactUrl: string;
  showEmail: boolean;
  showPhone: boolean;
  showContactUrl: boolean;
  displayOrder: string;
  isActive: boolean;
}

function toDraft(member: TeamMemberItem): MemberDraft {
  return {
    fullName: member.fullName,
    roleTitle: member.roleTitle,
    department: member.department ?? '',
    bio: member.bio ?? '',
    publicEmail: member.publicEmail ?? '',
    publicPhone: member.publicPhone ?? '',
    contactUrl: member.contactUrl ?? '',
    showEmail: Boolean(member.showEmail),
    showPhone: Boolean(member.showPhone),
    showContactUrl: Boolean(member.showContactUrl),
    displayOrder: String(member.displayOrder ?? 1),
    isActive: member.isActive !== false,
  };
}

interface LeadershipTeamManagerProps {
  teamMembers: TeamMemberItem[];
  onReloadTeam: () => Promise<void>;
  onRefreshPublic: () => Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
}

export function LeadershipTeamManager({
  teamMembers,
  onReloadTeam,
  onRefreshPublic,
  onFeedback,
}: LeadershipTeamManagerProps) {
  const [drafts, setDrafts] = useState<Record<string, MemberDraft>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [confirmRemovePhotoId, setConfirmRemovePhotoId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add Member Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newDept, setNewDept] = useState('');
  const [newBio, setNewBio] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newContactUrl, setNewContactUrl] = useState('');
  const [newShowEmail, setNewShowEmail] = useState(false);
  const [newShowPhone, setNewShowPhone] = useState(false);
  const [newShowUrl, setNewShowUrl] = useState(false);
  const [newOrder, setNewOrder] = useState('4');
  const [newIsActive, setNewIsActive] = useState(true);
  const [newPhotoDataUrl, setNewPhotoDataUrl] = useState<string | null>(null);

  useEffect(() => {
    const next: Record<string, MemberDraft> = {};
    for (const member of teamMembers) {
      next[member.id] = toDraft(member);
    }
    setDrafts(next);
    setNewOrder(String(teamMembers.length + 1));
  }, [teamMembers]);

  function updateDraft(id: string, patch: Partial<MemberDraft>) {
    setDrafts((prev) => {
      const base = prev[id] ?? {
        fullName: '',
        roleTitle: '',
        department: '',
        bio: '',
        publicEmail: '',
        publicPhone: '',
        contactUrl: '',
        showEmail: false,
        showPhone: false,
        showContactUrl: false,
        displayOrder: '1',
        isActive: true,
      };
      return {
        ...prev,
        [id]: { ...base, ...patch },
      };
    });
  }

  async function handleSaveMember(member: TeamMemberItem) {
    const draft = drafts[member.id] ?? toDraft(member);
    if (draft.fullName.trim().length < 2) {
      onFeedback('error', 'Full name must contain at least 2 characters.');
      return;
    }
    if (draft.roleTitle.trim().length < 2) {
      onFeedback('error', 'Official position must contain at least 2 characters.');
      return;
    }

    setSavingId(member.id);
    setSavedId(null);
    try {
      await apiFetch(`/api/admin/team/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: draft.fullName.trim(),
          roleTitle: draft.roleTitle.trim(),
          department: draft.department.trim(),
          bio: draft.bio.trim(),
          publicEmail: draft.publicEmail.trim(),
          publicPhone: draft.publicPhone.trim(),
          contactUrl: draft.contactUrl.trim(),
          showEmail: draft.showEmail,
          showPhone: draft.showPhone,
          showContactUrl: draft.showContactUrl,
          displayOrder: Number(draft.displayOrder) || 0,
          isActive: draft.isActive,
        }),
      });
      await onReloadTeam();
      await onRefreshPublic();
      setSavedId(member.id);
      onFeedback('success', `Saved leadership profile for ${draft.fullName.trim()}.`);
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to save leadership profile.');
    } finally {
      setSavingId(null);
    }
  }

  async function handleTogglePublish(member: TeamMemberItem) {
    const draft = drafts[member.id] ?? toDraft(member);
    const nextActive = !draft.isActive;
    setSavingId(member.id);
    try {
      await apiFetch(`/api/admin/team/${member.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      await onReloadTeam();
      await onRefreshPublic();
      onFeedback(
        'success',
        nextActive
          ? `${member.fullName} is now published on the public About page.`
          : `${member.fullName} is now hidden from the public website.`
      );
    } catch (err: unknown) {
      onFeedback(
        'error',
        err instanceof Error ? err.message : 'Unable to update public visibility.'
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmRemovePhoto(member: TeamMemberItem) {
    setSavingId(member.id);
    try {
      await apiFetch(`/api/admin/team/${member.id}/photo`, {
        method: 'DELETE',
      });
      setConfirmRemovePhotoId(null);
      await onReloadTeam();
      await onRefreshPublic();
      onFeedback('success', `Removed portrait photograph for ${member.fullName}.`);
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to remove portrait.');
    } finally {
      setSavingId(null);
    }
  }

  async function handleConfirmDeleteMember(member: TeamMemberItem) {
    setSavingId(member.id);
    try {
      await apiFetch(`/api/admin/team/${member.id}`, {
        method: 'DELETE',
      });
      setConfirmDeleteId(null);
      await onReloadTeam();
      await onRefreshPublic();
      onFeedback('success', `Removed ${member.fullName} from the leadership directory.`);
    } catch (err: unknown) {
      onFeedback(
        'error',
        err instanceof Error ? err.message : 'Unable to remove leadership member.'
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleCreateMember(e: React.FormEvent) {
    e.preventDefault();
    if (newName.trim().length < 2 || newRole.trim().length < 2) {
      onFeedback('error', 'Enter full name and official position.');
      return;
    }
    setCreating(true);
    try {
      await apiFetch('/api/admin/team', {
        method: 'POST',
        body: JSON.stringify({
          fullName: newName.trim(),
          roleTitle: newRole.trim(),
          department: newDept.trim(),
          bio: newBio.trim(),
          publicEmail: newEmail.trim(),
          publicPhone: newPhone.trim(),
          contactUrl: newContactUrl.trim(),
          showEmail: newShowEmail,
          showPhone: newShowPhone,
          showContactUrl: newShowUrl,
          displayOrder: Number(newOrder) || teamMembers.length + 1,
          isActive: newIsActive,
          photoDataUrl: newPhotoDataUrl ?? undefined,
        }),
      });
      setNewName('');
      setNewRole('');
      setNewDept('');
      setNewBio('');
      setNewEmail('');
      setNewPhone('');
      setNewContactUrl('');
      setNewShowEmail(false);
      setNewShowPhone(false);
      setNewShowUrl(false);
      setNewIsActive(true);
      setNewPhotoDataUrl(null);
      setShowAddForm(false);
      await onReloadTeam();
      await onRefreshPublic();
      onFeedback('success', 'Added new leadership member to AgriBridge Liberia.');
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to create leadership profile.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#123B2A]">
            Official Leadership Team Management
          </h3>
          <p className="text-xs text-[#51635B] mt-0.5">
            Manage leadership profiles, official positions, biographies, portraits, and public
            contact visibility displayed on the public About AgriBridge page.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#1A4B37] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{showAddForm ? 'Close Add Form' : 'Add Leadership Member'}</span>
        </button>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreateMember}
          className="rounded-xl border border-[#C6D5C8] bg-[#F8F7F0] p-5 space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#DCE2D8] pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#123B2A]">Add Official Leadership Member</h4>
              <p className="text-xs text-[#51635B]">
                Only approved public contact details and published profiles appear on the public
                website.
              </p>
            </div>
          </div>

          <ProfilePictureUploader
            name={newName || 'Leadership Member'}
            currentAvatarUrl={newPhotoDataUrl}
            compact
            onSelectDataUrl={(dataUrl) => {
              setNewPhotoDataUrl(dataUrl);
            }}
            onRemove={
              newPhotoDataUrl
                ? () => {
                    setNewPhotoDataUrl(null);
                  }
                : undefined
            }
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="lg:col-span-1">
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Full Name *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Comfort Kollie"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              />
            </div>
            <div className="lg:col-span-1">
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Official Position *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                placeholder="e.g. Operations Director"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              />
            </div>
            <div className="lg:col-span-1">
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Department / Portfolio
              </label>
              <input
                type="text"
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                placeholder="e.g. County Coordination"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              />
            </div>
            <div className="lg:col-span-1">
              <label className="block text-xs font-semibold text-[#202B27] mb-1">
                Display Order
              </label>
              <input
                type="number"
                min={0}
                max={999}
                value={newOrder}
                onChange={(e) => setNewOrder(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white font-mono tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202B27] mb-1">
              Official Biography
            </label>
            <textarea
              rows={3}
              value={newBio}
              onChange={(e) => setNewBio(e.target.value)}
              placeholder="Role-based leadership responsibilities across AgriBridge Liberia..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#202B27]">
                Public Contact Email (Optional)
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="office@example.org"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              />
              <label className="inline-flex items-center gap-2 text-xs text-[#51635B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newShowEmail}
                  onChange={(e) => setNewShowEmail(e.target.checked)}
                  className="rounded border-[#D4DDD0]"
                />
                <span>Display email publicly</span>
              </label>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#202B27]">
                Public Phone (Optional)
              </label>
              <input
                type="tel"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+231 ..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              />
              <label className="inline-flex items-center gap-2 text-xs text-[#51635B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newShowPhone}
                  onChange={(e) => setNewShowPhone(e.target.checked)}
                  className="rounded border-[#D4DDD0]"
                />
                <span>Display phone publicly</span>
              </label>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[#202B27]">
                Professional Contact URL (Optional)
              </label>
              <input
                type="url"
                value={newContactUrl}
                onChange={(e) => setNewContactUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
              />
              <label className="inline-flex items-center gap-2 text-xs text-[#51635B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newShowUrl}
                  onChange={(e) => setNewShowUrl(e.target.checked)}
                  className="rounded border-[#D4DDD0]"
                />
                <span>Display contact link publicly</span>
              </label>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-[#DCE2D8]">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#123B2A] cursor-pointer">
              <input
                type="checkbox"
                checked={newIsActive}
                onChange={(e) => setNewIsActive(e.target.checked)}
                className="rounded border-[#D4DDD0]"
              />
              <span>Publish immediately on public About AgriBridge page</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3.5 py-2 rounded-lg border border-[#DCE2D8] bg-white text-xs font-semibold text-[#51635B] hover:bg-[#F2F5EF] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12693C] disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{creating ? 'Creating...' : 'Save Leadership Member'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-5">
        {teamMembers.map((member) => {
          const draft = drafts[member.id] ?? toDraft(member);
          const isSaving = savingId === member.id;
          const isPublished = draft.isActive;

          return (
            <div
              key={member.id}
              className="rounded-xl border border-[#DCE2D8] bg-[#F8F7F0] p-5 space-y-5"
            >
              {/* Top Bar: Identity, Order & Publish Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#DCE2D8] pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-base font-bold text-[#123B2A]">{member.fullName}</h4>
                    <span className="text-xs font-medium text-[#51635B]">
                      · Order #{draft.displayOrder || member.displayOrder}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#16834B] mt-0.5">
                    {member.roleTitle}
                    {member.department ? ` · ${member.department}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-semibold ${
                      isPublished ? 'text-[#16834B]' : 'text-[#92400E]'
                    }`}
                  >
                    {isPublished ? 'Published on Website' : 'Unpublished Draft'}
                  </span>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleTogglePublish(member)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                      isPublished
                        ? 'border-[#D4DDD0] bg-white text-[#51635B] hover:bg-[#EEF2EB]'
                        : 'border-[#16834B] bg-[#16834B] text-white hover:bg-[#12693C]'
                    }`}
                  >
                    {isPublished ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Unpublish</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Publish</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Portrait Management (Protected Removal Confirmation) */}
              <div className="bg-white rounded-xl border border-[#DCE2D8] p-4 space-y-3">
                <p className="text-xs font-semibold text-[#123B2A]">Official Portrait Photograph</p>
                <ProfilePictureUploader
                  name={draft.fullName || member.fullName}
                  currentAvatarUrl={member.photoUrl}
                  disabled={isSaving}
                  compact
                  onSelectDataUrl={async (dataUrl) => {
                    setSavingId(member.id);
                    try {
                      await apiFetch(`/api/admin/team/${member.id}/photo`, {
                        method: 'PUT',
                        body: JSON.stringify({ photoDataUrl: dataUrl }),
                      });
                      setConfirmRemovePhotoId(null);
                      await onReloadTeam();
                      await onRefreshPublic();
                      onFeedback('success', `Updated portrait for ${member.fullName}.`);
                    } catch (err: unknown) {
                      onFeedback(
                        'error',
                        err instanceof Error ? err.message : 'Unable to upload portrait.'
                      );
                    } finally {
                      setSavingId(null);
                    }
                  }}
                  onRemove={() => {
                    setConfirmRemovePhotoId(member.id);
                  }}
                />

                {confirmRemovePhotoId === member.id && (
                  <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <p className="text-xs text-[#991B1B] font-medium">
                      Confirm permanently removing the portrait photograph for{' '}
                      <span className="font-bold">{member.fullName}</span>?
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmRemovePhotoId(null)}
                        className="px-2.5 py-1 text-xs font-semibold rounded border border-[#E5D3D0] bg-white text-[#51635B] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void handleConfirmRemovePhoto(member)}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-[#991B1B] text-white hover:bg-[#7F1D1D] cursor-pointer disabled:opacity-50"
                      >
                        Confirm Remove Photo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Identity & Biography Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#202B27] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={draft.fullName}
                    onChange={(e) => updateDraft(member.id, { fullName: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#202B27] mb-1">
                    Official Position
                  </label>
                  <input
                    type="text"
                    value={draft.roleTitle}
                    onChange={(e) => updateDraft(member.id, { roleTitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#202B27] mb-1">
                    Department / Portfolio
                  </label>
                  <input
                    type="text"
                    value={draft.department}
                    onChange={(e) => updateDraft(member.id, { department: e.target.value })}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#202B27] mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={draft.displayOrder}
                    onChange={(e) => updateDraft(member.id, { displayOrder: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202B27] mb-1">
                  Professional Biography
                </label>
                <textarea
                  rows={3}
                  value={draft.bio}
                  onChange={(e) => updateDraft(member.id, { bio: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-white leading-relaxed"
                />
              </div>

              {/* Public Contact Info & Explicit Visibility Controls */}
              <div className="bg-white rounded-xl border border-[#DCE2D8] p-4 space-y-3">
                <div>
                  <p className="text-xs font-semibold text-[#123B2A]">
                    Public Contact Information &amp; Visibility Controls
                  </p>
                  <p className="text-[11px] text-[#51635B]">
                    Only fields checked for public display are returned to public visitors on the
                    About AgriBridge page. Leave blank or unchecked to keep private.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#202B27]">
                      Public Email
                    </label>
                    <input
                      type="email"
                      value={draft.publicEmail}
                      onChange={(e) => updateDraft(member.id, { publicEmail: e.target.value })}
                      placeholder="Not set"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9]"
                    />
                    <label className="inline-flex items-center gap-2 text-xs text-[#51635B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.showEmail}
                        onChange={(e) => updateDraft(member.id, { showEmail: e.target.checked })}
                        className="rounded border-[#D4DDD0]"
                      />
                      <span>Show email publicly</span>
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#202B27]">
                      Public Telephone
                    </label>
                    <input
                      type="tel"
                      value={draft.publicPhone}
                      onChange={(e) => updateDraft(member.id, { publicPhone: e.target.value })}
                      placeholder="Not set"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9]"
                    />
                    <label className="inline-flex items-center gap-2 text-xs text-[#51635B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.showPhone}
                        onChange={(e) => updateDraft(member.id, { showPhone: e.target.checked })}
                        className="rounded border-[#D4DDD0]"
                      />
                      <span>Show telephone publicly</span>
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#202B27]">
                      Professional Contact Link
                    </label>
                    <input
                      type="url"
                      value={draft.contactUrl}
                      onChange={(e) => updateDraft(member.id, { contactUrl: e.target.value })}
                      placeholder="https://..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9]"
                    />
                    <label className="inline-flex items-center gap-2 text-xs text-[#51635B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.showContactUrl}
                        onChange={(e) =>
                          updateDraft(member.id, { showContactUrl: e.target.checked })
                        }
                        className="rounded border-[#D4DDD0]"
                      />
                      <span>Show contact link publicly</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Save / Delete Row */}
              {confirmDeleteId === member.id && (
                <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <p className="text-xs text-[#991B1B] font-medium">
                    Permanently delete <span className="font-bold">{member.fullName}</span> (
                    {member.roleTitle}) and their portrait from AgriBridge Liberia?
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-3 py-1.5 text-xs font-semibold rounded border border-[#E5D3D0] bg-white text-[#51635B] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void handleConfirmDeleteMember(member)}
                      className="px-3 py-1.5 text-xs font-semibold rounded bg-[#991B1B] text-white hover:bg-[#7F1D1D] cursor-pointer disabled:opacity-50"
                    >
                      Confirm Delete Profile
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setConfirmDeleteId(member.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5D3D0] bg-white text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Member</span>
                </button>

                <div className="flex items-center gap-3">
                  {savedId === member.id && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#16834B]">
                      <Check className="w-3.5 h-3.5" />
                      Saved
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void handleSaveMember(member)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#1A4B37] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
