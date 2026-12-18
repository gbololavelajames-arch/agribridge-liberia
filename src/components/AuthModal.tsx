import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Shield, X } from 'lucide-react';
import { apiFetch, setInMemoryToken } from '../lib/api.ts';
import {
  AGRIBUSINESS_CATEGORIES,
  type RoleCode,
} from '../shared/liberiaData.ts';
import type {
  CountyItem,
  DistrictItem,
  HealthStatus,
  LocalityItem,
  RoleItem,
  UserProfile,
} from '../types/agribridge.ts';
import { ProfilePictureUploader } from './ProfilePictureUploader.tsx';

interface AuthModalProps {
  initialMode: 'login' | 'register' | 'admin_bootstrap';
  initialRoleCode?: RoleCode;
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
  roles: RoleItem[];
  health: HealthStatus | null;
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
  onRetryConnection?: () => Promise<void>;
}

export function AuthModal({
  initialMode,
  initialRoleCode = 'farmer',
  counties,
  districts,
  localities,
  roles,
  health,
  onClose,
  onAuthenticated,
  onRetryConnection,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'admin_bootstrap'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode>(initialRoleCode);
  const [businessCategory, setBusinessCategory] = useState('');
  const [countyId, setCountyId] = useState<string>(() => {
    const nimba = counties.find((c) => c.slug === 'nimba' || c.name === 'Nimba');
    return nimba ? nimba.id : counties[0]?.id ?? '';
  });
  const [retryingDb, setRetryingDb] = useState(false);

  useEffect(() => {
    if (counties.length > 0 && (!countyId || countyId.startsWith('ref-county-'))) {
      const nimba = counties.find((c) => c.slug === 'nimba' || c.name === 'Nimba');
      setCountyId(nimba ? nimba.id : counties[0]?.id ?? '');
    }
  }, [counties, countyId]);
  const [districtId, setDistrictId] = useState('');
  const [localityId, setLocalityId] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [setupCode, setSetupCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const registerableRoles = useMemo(
    () =>
      roles.filter(
        (r) =>
          r.publicRegistrationAllowed !== false &&
          r.code !== 'county_admin' &&
          r.code !== 'super_admin'
      ),
    [roles]
  );

  const selectedRoleInfo = registerableRoles.find((r) => r.code === roleCode);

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

  const canShowBootstrap = Boolean(health?.databaseConnected && !health.hasSuperAdmin);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setInMemoryToken(res.token);
        onAuthenticated(res.user);
        onClose();
      } else if (mode === 'register') {
        const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            fullName,
            email,
            password,
            phone,
            roleCode,
            countyId: countyId || null,
            districtId: districtId || null,
            localityId: localityId || null,
            organizationName,
            businessCategory,
            avatarDataUrl,
          }),
        });
        setInMemoryToken(res.token);
        onAuthenticated(res.user);
        onClose();
      } else {
        const res = await apiFetch<{ token: string; user: UserProfile }>(
          '/api/auth/bootstrap-admin',
          {
            method: 'POST',
            body: JSON.stringify({
              fullName,
              email,
              password,
              setupCode,
              countyId: countyId || null,
              avatarDataUrl,
            }),
          }
        );
        setInMemoryToken(res.token);
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#D8DFD4] rounded-xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E6DF]">
          <h2 id="auth-modal-title" className="text-lg font-bold text-[#111C16]">
            {mode === 'login'
              ? 'Sign in to AgriBridge Liberia'
              : mode === 'register'
                ? 'Create AgriBridge Account'
                : 'Claim Super Admin Account'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 rounded-lg text-[#4A5D52] hover:bg-[#F2F5EF] hover:text-[#111C16] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4 pb-3 border-b border-[#E2E6DF] bg-white">
          <div className="flex items-center gap-1 p-1 bg-[#F2F5EF] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'login' ? 'bg-white text-[#111C16] shadow-xs' : 'text-[#4A5D52]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'register' ? 'bg-white text-[#111C16] shadow-xs' : 'text-[#4A5D52]'
              }`}
            >
              Register
            </button>
            {canShowBootstrap && (
              <button
                type="button"
                onClick={() => {
                  setMode('admin_bootstrap');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'admin_bootstrap'
                    ? 'bg-white text-[#111C16] shadow-xs'
                    : 'text-[#4A5D52]'
                }`}
              >
                Admin Setup
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {!health?.databaseConnected && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
            >
              <span>
                {health?.error ||
                  'Neon PostgreSQL is currently not connected. Set DATABASE_URL & JWT_SECRET in Settings -> Secrets and retry.'}
              </span>
              {onRetryConnection && (
                <button
                  type="button"
                  disabled={retryingDb}
                  onClick={async () => {
                    setRetryingDb(true);
                    try {
                      await onRetryConnection();
                    } finally {
                      setRetryingDb(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#92400E] text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${retryingDb ? 'animate-spin' : ''}`} />
                  <span>{retryingDb ? 'Checking...' : 'Retry Connection'}</span>
                </button>
              )}
            </div>
          )}

          {health?.databaseConnected && health.jwtSecretConfigured === false && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs font-medium text-[#92400E]"
            >
              Authentication sessions require JWT_SECRET (16+ characters) in environment secrets.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {mode !== 'login' && (
            <div className="p-4 rounded-lg border border-[#E2E6DF] bg-[#FAFBF9]">
              <p className="text-xs font-semibold text-[#111C16] mb-3">
                Profile Picture (Optional)
              </p>
              <ProfilePictureUploader
                name={fullName || 'New User'}
                currentAvatarUrl={avatarDataUrl}
                compact
                onSelectDataUrl={(dataUrl) => setAvatarDataUrl(dataUrl)}
                onRemove={() => setAvatarDataUrl(null)}
              />
            </div>
          )}

          {mode !== 'login' && (
            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                placeholder="e.g. Korpo Flomo"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111C16] mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
              />
            </div>
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Platform Role
                  </label>
                  <select
                    value={roleCode}
                    onChange={(e) => setRoleCode(e.target.value as RoleCode)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  >
                    {registerableRoles.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+231 77 000 0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  />
                </div>
              </div>

              {selectedRoleInfo && (
                <p className="text-xs text-[#4A5D52]">
                  {selectedRoleInfo.description}{' '}
                  {selectedRoleInfo.requiresApproval
                    ? 'Requires county or national admin verification before publishing to the network.'
                    : 'Activated immediately upon registration.'}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    County
                  </label>
                  <select
                    value={countyId}
                    onChange={(e) => {
                      setCountyId(e.target.value);
                      setDistrictId('');
                      setLocalityId('');
                    }}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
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
                    District
                  </label>
                  <select
                    value={districtId}
                    onChange={(e) => {
                      setDistrictId(e.target.value);
                      setLocalityId('');
                    }}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  >
                    <option value="">Any district</option>
                    {filteredDistricts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Locality
                  </label>
                  <select
                    value={localityId}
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
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  >
                    <option value="">Any town</option>
                    {filteredLocalities.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Farm / Business / Cooperative Name (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Bong Upland Rice Cooperative"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
                  />
                </div>

                {['buyer', 'supplier', 'warehouse_operator', 'cooperative'].includes(roleCode) && (
                  <div>
                    <label className="block text-xs font-semibold text-[#111C16] mb-1">
                      Business Directory Category
                    </label>
                    <select
                      value={businessCategory}
                      onChange={(e) => setBusinessCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-[#FAFBF9] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16834B]/30 focus:border-[#16834B]"
                    >
                      <option value="">Select agribusiness category</option>
                      {AGRIBUSINESS_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </>
          )}

          {mode === 'admin_bootstrap' && (
            <div className="space-y-3 p-4 rounded-lg bg-[#F2F5EF] border border-[#D8DFD4]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#132A1E]">
                <Shield className="w-4 h-4 text-[#15803D]" />
                <span>First-Run National Super Administrator Bootstrap</span>
              </div>
              <p className="text-xs text-[#4A5D52]">
                {health?.adminSetupCodeRequired
                  ? 'Enter the ADMIN_SETUP_CODE configured in environment secrets to create the Super Administrator account.'
                  : 'No Super Administrator exists yet. Claiming this account locks one-time bootstrap automatically.'}
              </p>
              {health?.adminSetupCodeRequired && (
                <div>
                  <label className="block text-xs font-semibold text-[#111C16] mb-1">
                    Admin Setup Code
                  </label>
                  <input
                    type="password"
                    required
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D4DDD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  />
                </div>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-[#D4DDD0] text-sm font-medium text-[#4A5D52] hover:bg-[#F2F5EF] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !health?.databaseConnected}
              className="px-5 py-2.5 rounded-lg bg-[#15803D] text-white text-sm font-semibold hover:bg-[#166534] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : 'Claim Super Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
