import { useMemo, useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { AGRIBUSINESS_CATEGORIES, getRoleMeta } from '../shared/liberiaData.ts';
import type { CountyItem, DistrictItem, LocalityItem, UserProfile } from '../types/agribridge.ts';
import { ProfilePictureUploader } from './ProfilePictureUploader.tsx';

interface ProfileWorkspaceProps {
  user: UserProfile;
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
  initialTab?: 'profile' | 'security';
  onUserUpdated: (updated: UserProfile) => void;
}

export function ProfileWorkspace({
  user,
  counties,
  districts,
  localities,
  initialTab = 'profile',
  onUserUpdated,
}: ProfileWorkspaceProps) {
  const [sectionTab, setSectionTab] = useState<'profile' | 'security'>(initialTab);
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone);
  const [countyId, setCountyId] = useState<string>(user.countyId ?? '');
  const [districtId, setDistrictId] = useState<string>(user.districtId ?? '');
  const [localityId, setLocalityId] = useState<string>(user.localityId ?? '');
  const [organizationName, setOrganizationName] = useState(user.organizationName);
  const [businessCategory, setBusinessCategory] = useState(user.businessCategory ?? '');
  const [bio, setBio] = useState(user.bio);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Mobile Money Payout state (separate direct payment destination)
  const [momoProvider, setMomoProvider] = useState(user.momoProvider ?? '');
  const [momoNumber, setMomoNumber] = useState(user.momoNumber ?? '');
  const [momoAccountName, setMomoAccountName] = useState(user.momoAccountName ?? '');
  const [momoInstructions, setMomoInstructions] = useState(user.momoInstructions ?? '');
  const [savingMomo, setSavingMomo] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const roleMeta = getRoleMeta(user.roleCode);
  const resolvedCountyName =
    user.countyName || counties.find((c) => c.id === user.countyId)?.name || 'Unassigned';

  const filteredDistricts = useMemo(
    () => districts.filter((d) => d.countyId === countyId),
    [districts, countyId]
  );

  const filteredLocalities = useMemo(
    () =>
      localities.filter(
        (l) => l.countyId === countyId && (!districtId || l.districtId === districtId)
      ),
    [localities, countyId, districtId]
  );

  async function handleAvatarUpload(dataUrl: string) {
    setSavingAvatar(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile/avatar', {
        method: 'PUT',
        body: JSON.stringify({ avatarDataUrl: dataUrl }),
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'success', text: 'Profile picture saved to your account.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not update profile picture.',
      });
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleAvatarRemove() {
    setSavingAvatar(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile/avatar', {
        method: 'DELETE',
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'success', text: 'Profile picture removed.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not remove profile picture.',
      });
    } finally {
      setSavingAvatar(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone,
          countyId: countyId || null,
          districtId: districtId || null,
          localityId: localityId || null,
          organizationName,
          businessCategory,
          bio,
        }),
      });
      onUserUpdated(res.user);
      setFeedback({ type: 'success', text: 'Profile details updated and saved.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save profile changes.',
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleSaveMomo(e: React.FormEvent) {
    e.preventDefault();
    setSavingMomo(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        ok: boolean;
        momo: {
          momoProvider: string;
          momoNumber: string;
          momoAccountName: string;
          momoInstructions: string;
          momoVerified: boolean;
        };
      }>('/api/profile/momo', {
        method: 'PATCH',
        body: JSON.stringify({
          momoProvider,
          momoNumber,
          momoAccountName,
          momoInstructions,
        }),
      });
      onUserUpdated({
        ...user,
        momoProvider: res.momo.momoProvider,
        momoNumber: res.momo.momoNumber,
        momoAccountName: res.momo.momoAccountName,
        momoInstructions: res.momo.momoInstructions,
        momoVerified: res.momo.momoVerified,
      });
      setFeedback({
        type: 'success',
        text: 'Mobile Money payout destination saved for direct buyer-to-farmer payments.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save Mobile Money payout details.',
      });
    } finally {
      setSavingMomo(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setFeedback({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>(
        '/api/profile/change-password',
        {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setFeedback({ type: 'success', text: res.message || 'Password updated successfully.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setSavingPassword(false);
    }
  }

  const approvalLabel = !user.isActive
    ? 'Suspended'
    : user.approvalStatus === 'approved'
      ? 'Approved'
      : user.approvalStatus === 'rejected'
        ? 'Rejected'
        : 'Pending Approval';

  return (
    <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 sm:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[#E6ECE3]">
        <div>
          <p className="text-xs font-medium text-[#51635B]">
            {roleMeta.name} · {approvalLabel} · {resolvedCountyName}
          </p>
          <h2 className="font-display text-2xl font-bold text-[#123B2A] mt-1">
            {sectionTab === 'profile'
              ? 'Account Profile & Photo'
              : 'Account Security & Status'}
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F2F5EF] rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setSectionTab('profile');
              setFeedback(null);
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              sectionTab === 'profile' ? 'bg-white text-[#123B2A] shadow-xs' : 'text-[#51635B]'
            }`}
          >
            Profile &amp; Photo
          </button>
          <button
            type="button"
            onClick={() => {
              setSectionTab('security');
              setFeedback(null);
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              sectionTab === 'security' ? 'bg-white text-[#123B2A] shadow-xs' : 'text-[#51635B]'
            }`}
          >
            Security &amp; Password
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`px-4 py-3 rounded-lg border text-sm font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          {feedback.type === 'success' && <Check className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {sectionTab === 'profile' ? (
        <>
          <div className="pb-6 border-b border-[#E6ECE3]">
            <h3 className="text-sm font-semibold text-[#123B2A] mb-4">Profile Picture</h3>
            <ProfilePictureUploader
              name={fullName || user.fullName}
              currentAvatarUrl={user.avatarUrl}
              disabled={savingAvatar}
              onSelectDataUrl={handleAvatarUpload}
              onRemove={handleAvatarRemove}
            />
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={user.email}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#E6ECE3] bg-[#F2F5EF] text-[#51635B] cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Phone / Mobile Money Number
                </label>
                <input
                  type="tel"
                  placeholder="+231 77 000 0000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Farm, Cooperative, or Organization Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ganta Cocoa Growers Union"
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  County (All 15 Liberian Counties)
                </label>
                <select
                  value={countyId}
                  onChange={(e) => {
                    setCountyId(e.target.value);
                    setDistrictId('');
                    setLocalityId('');
                  }}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                >
                  <option value="">Select county</option>
                  {counties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.isInitialFocus ? '(Launch County)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  District
                </label>
                <select
                  value={districtId}
                  disabled={!countyId}
                  onChange={(e) => {
                    setDistrictId(e.target.value);
                    setLocalityId('');
                  }}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B] disabled:opacity-60"
                >
                  <option value="">Select district</option>
                  {filteredDistricts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Town / Market Locality
                </label>
                <select
                  value={localityId}
                  disabled={!countyId}
                  onChange={(e) => {
                    const nextLocId = e.target.value;
                    setLocalityId(nextLocId);
                    if (nextLocId) {
                      const chosen = localities.find((l) => l.id === nextLocId);
                      if (chosen?.districtId) {
                        setDistrictId(chosen.districtId);
                      }
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B] disabled:opacity-60"
                >
                  <option value="">Select locality</option>
                  {filteredLocalities.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.localityType})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Business Directory Category
                </label>
                <select
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                >
                  <option value="">Default based on role</option>
                  {AGRIBUSINESS_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                About / Agricultural Focus
              </label>
              <textarea
                rows={3}
                placeholder="Describe your crops, delivery routes, storage capacity, or advisory specialization..."
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-lg bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                {savingProfile ? 'Saving Changes...' : 'Save Profile'}
              </button>
            </div>
          </form>

          {/* Separate Mobile Money Payout Destination Form */}
          <form
            onSubmit={handleSaveMomo}
            className="pt-6 border-t border-[#E6ECE3] space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#123B2A] flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#16834B]" />
                  <span>Direct Mobile Money Payout Details (Orange Money / MTN MoMo Liberia)</span>
                </h3>
                <p className="text-xs text-[#51635B] mt-0.5">
                  Buyers pay you directly on your Mobile Money wallet. AgriBridge never asks for
                  or stores Mobile Money PINs or wallet passcodes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Payout Provider
                </label>
                <select
                  value={momoProvider}
                  onChange={(e) => setMomoProvider(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                >
                  <option value="">Not configured</option>
                  <option value="Orange Money Liberia">Orange Money Liberia</option>
                  <option value="MTN Mobile Money Liberia">MTN Mobile Money Liberia</option>
                  <option value="Other Direct Method">Other Direct Method</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Mobile Money Number
                </label>
                <input
                  type="tel"
                  placeholder="e.g. +231 77 123 4567"
                  value={momoNumber}
                  onChange={(e) => setMomoNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                  Registered Account Name
                </label>
                <input
                  type="text"
                  placeholder="Name shown on buyer transfer screen"
                  value={momoAccountName}
                  onChange={(e) => setMomoAccountName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                Buyer Payment Instructions (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Include Order Code in MoMo transfer reference"
                value={momoInstructions}
                onChange={(e) => setMomoInstructions(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMomo}
                className="px-5 py-2.5 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#0C261B] transition-colors disabled:opacity-50 cursor-pointer min-h-[40px]"
              >
                {savingMomo ? 'Saving Payout Details...' : 'Save Mobile Money Details'}
              </button>
            </div>
          </form>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Account Verification & Jurisdiction Summary */}
          <div className="rounded-xl border border-[#DCE2D8] bg-[#F8F7F0] p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[#16834B]" />
              <h3 className="text-base font-bold text-[#123B2A]">
                Verification &amp; Jurisdiction Status
              </h3>
            </div>

            <div className="divide-y divide-[#DCE2D8] text-xs">
              <div className="py-3 flex justify-between gap-4">
                <span className="text-[#51635B]">Assigned Role</span>
                <span className="font-semibold text-[#123B2A]">{roleMeta.name}</span>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <span className="text-[#51635B]">Approval Status</span>
                <span
                  className={`font-semibold ${
                    !user.isActive || user.approvalStatus === 'rejected'
                      ? 'text-[#991B1B]'
                      : user.approvalStatus === 'approved'
                        ? 'text-[#16834B]'
                        : 'text-[#D97706]'
                  }`}
                >
                  {approvalLabel}
                </span>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <span className="text-[#51635B]">County Assignment</span>
                <span className="font-semibold text-[#123B2A]">{resolvedCountyName}</span>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <span className="text-[#51635B]">Organization / Farm</span>
                <span className="font-semibold text-[#123B2A]">
                  {user.organizationName || 'Not specified'}
                </span>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <span className="text-[#51635B]">Member Since</span>
                <span className="font-mono text-[#123B2A]">
                  {new Date(user.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-white border border-[#DCE2D8] text-xs text-[#51635B] flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#16834B] shrink-0 mt-0.5" />
              <span>
                Your session is protected using HTTP-only signed authentication cookies and
                PostgreSQL role verification.
              </span>
            </div>
          </div>

          {/* Change Password Form */}
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-[#123B2A]" />
              <h3 className="text-base font-bold text-[#123B2A]">Change Password</h3>
            </div>
            <p className="text-xs text-[#51635B]">
              Update your account password. Your new password must be at least 8 characters and
              stored with bcrypt hashing.
            </p>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                Current Password
              </label>
              <div className="relative">
                <input
                  type={showCurrentPw ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((p) => !p)}
                  aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#51635B] cursor-pointer"
                >
                  {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                New Password (8+ characters)
              </label>
              <div className="relative">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((p) => !p)}
                  aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#51635B] cursor-pointer"
                >
                  {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="px-5 py-2.5 rounded-lg bg-[#123B2A] text-white text-sm font-semibold hover:bg-[#0C261B] disabled:opacity-50 cursor-pointer min-h-[44px]"
            >
              {savingPassword ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
