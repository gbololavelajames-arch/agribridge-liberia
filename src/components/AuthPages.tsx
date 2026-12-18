import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Package,
  RefreshCw,
  Shield,
  Sprout,
  Store,
  Truck,
  Users,
} from 'lucide-react';
import heroFarmImg from '../assets/images/hero_liberia_market_harvest_1797546082058.jpg';
import heroHarvestImg from '../assets/images/hero_liberia_harvest_1796487079126.jpg';
import { apiFetch, setInMemoryToken } from '../lib/api.ts';
import { AGRIBUSINESS_CATEGORIES, type RoleCode } from '../shared/liberiaData.ts';
import type {
  CountyItem,
  DistrictItem,
  HealthStatus,
  LocalityItem,
  UserProfile,
} from '../types/agribridge.ts';
import { AgriBridgeLogo } from './AgriBridgeLogo.tsx';
import { ProfilePictureUploader } from './ProfilePictureUploader.tsx';

export type AuthViewMode = 'login' | 'register' | 'admin_bootstrap';

interface AuthPagesProps {
  initialMode: AuthViewMode;
  initialRoleCode?: RoleCode;
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
  health: HealthStatus | null;
  onCancel: () => void;
  onNavigateLegal: (page: 'terms' | 'privacy') => void;
  onAuthenticated: (user: UserProfile, targetView: 'workspace' | 'status') => void;
  onRetryConnection?: () => Promise<void>;
}

interface PublicRoleCard {
  code: RoleCode;
  title: string;
  subtitle: string;
  icon: typeof Sprout;
}

const PUBLIC_ROLE_CARDS: PublicRoleCard[] = [
  {
    code: 'farmer',
    title: 'Farmer',
    subtitle: 'Manage farms, crops, harvests, and produce listings.',
    icon: Sprout,
  },
  {
    code: 'buyer',
    title: 'Buyer',
    subtitle: 'Source verified crops, submit offers, and track orders.',
    icon: Store,
  },
  {
    code: 'transporter',
    title: 'Transport Provider',
    subtitle: 'Quote county haulage runs and log produce deliveries.',
    icon: Truck,
  },
  {
    code: 'cooperative',
    title: 'Cooperative',
    subtitle: 'Coordinate member harvests and collective bulk trade.',
    icon: Users,
  },
  {
    code: 'supplier',
    title: 'Agricultural Supplier',
    subtitle: 'Supply seeds, fertilizers, tools, and farm inputs.',
    icon: Package,
  },
];

const REMEMBER_EMAIL_KEY = 'agribridge_remembered_email';

function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
  barColor: string;
  textColor: string;
} {
  if (!password) {
    return { score: 0, label: 'Enter 8+ characters', barColor: 'bg-[#DCE2D8]', textColor: 'text-[#51635B]' };
  }
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Weak — add numbers or mixed case', barColor: 'bg-[#DC2626]', textColor: 'text-[#991B1B]' };
  }
  if (score === 2 || score === 3) {
    return { score: Math.min(score, 3), label: 'Fair — good for workspace access', barColor: 'bg-[#D97706]', textColor: 'text-[#92400E]' };
  }
  return { score: 4, label: 'Strong password', barColor: 'bg-[#16834B]', textColor: 'text-[#123B2A]' };
}

export function AuthPages({
  initialMode,
  initialRoleCode = 'farmer',
  counties,
  districts,
  localities,
  health,
  onCancel,
  onNavigateLegal,
  onAuthenticated,
  onRetryConnection,
}: AuthPagesProps) {
  const safeInitialRole: RoleCode = PUBLIC_ROLE_CARDS.some((r) => r.code === initialRoleCode)
    ? initialRoleCode
    : 'farmer';

  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [forgotPasswordOpen, setForgotPasswordOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotResult, setForgotResult] = useState<string | null>(null);
  const [retryingDb, setRetryingDb] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberEmail, setRememberEmail] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Registration state
  const [roleCode, setRoleCode] = useState<RoleCode>(safeInitialRole);
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [countyId, setCountyId] = useState<string>(() => {
    const nimba = counties.find((c) => c.slug === 'nimba' || c.name === 'Nimba');
    return nimba ? nimba.id : counties[0]?.id ?? '';
  });
  const [districtId, setDistrictId] = useState('');
  const [localityId, setLocalityId] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [farmName, setFarmName] = useState('');
  const [mainCrops, setMainCrops] = useState('');
  const [farmSizeAcres, setFarmSizeAcres] = useState('');
  const [vehicleType, setVehicleType] = useState('');
  const [operatingCorridor, setOperatingCorridor] = useState('');
  const [focusCommodities, setFocusCommodities] = useState('');
  const [supplyCategory, setSupplyCategory] = useState('Seeds & Planting Material');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Admin bootstrap state
  const [setupCode, setSetupCode] = useState('');

  // Submission / Confirmation state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedUser, setSubmittedUser] = useState<UserProfile | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setForgotPasswordOpen(false);
    setError(null);
    setSubmittedUser(null);
  }, [initialMode]);

  useEffect(() => {
    if (counties.length > 0 && (!countyId || countyId.startsWith('ref-county-'))) {
      const nimba = counties.find((c) => c.slug === 'nimba' || c.name === 'Nimba');
      setCountyId(nimba ? nimba.id : counties[0]?.id ?? '');
    }
  }, [counties, countyId]);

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
  const strength = evaluatePasswordStrength(regPassword);
  const selectedRoleCard =
    PUBLIC_ROLE_CARDS.find((r) => r.code === roleCode) ?? PUBLIC_ROLE_CARDS[0];

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });

      try {
        if (rememberEmail && loginEmail.trim()) {
          window.localStorage.setItem(REMEMBER_EMAIL_KEY, loginEmail.trim().toLowerCase());
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // ignore storage restrictions
      }

      setInMemoryToken(res.token);
      onAuthenticated(res.user, 'workspace');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotPasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setForgotResult(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      setForgotResult(res.message);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to process password reset request.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!countyId || countyId.startsWith('ref-county-')) {
      setError('Please select your County before submitting registration.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (regPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter matching passwords.');
      return;
    }
    if (!acceptedTerms) {
      setError('You must accept the AgriBridge Liberia Terms of Service and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        token: string;
        requiresApproval?: boolean;
        user: UserProfile;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          phone: phone.trim(),
          roleCode,
          countyId: countyId || null,
          districtId: districtId || null,
          localityId: localityId || null,
          organizationName: organizationName.trim(),
          businessCategory: businessCategory.trim(),
          farmName: farmName.trim(),
          mainCrops: mainCrops.trim(),
          farmSizeAcres: farmSizeAcres.trim(),
          vehicleType: vehicleType.trim(),
          operatingCorridor: operatingCorridor.trim(),
          focusCommodities: focusCommodities.trim(),
          supplyCategory,
          avatarDataUrl,
        }),
      });

      setInMemoryToken(res.token);
      setSubmittedUser(res.user);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBootstrapSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>(
        '/api/auth/bootstrap-admin',
        {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: regEmail.trim(),
            password: regPassword,
            setupCode: setupCode.trim(),
            countyId: countyId || null,
            avatarDataUrl,
          }),
        }
      );
      setInMemoryToken(res.token);
      onAuthenticated(res.user, 'workspace');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setSubmitting(false);
    }
  }

  const isRegisterView = mode === 'register' || mode === 'admin_bootstrap';
  const heroBg = isRegisterView ? heroHarvestImg : heroFarmImg;

  return (
    <div className="min-h-screen bg-[#F8F7F0] flex flex-col">
      {/* Compact Top Bar for Seamless Exit & Mobile Brand Context */}
      <header className="bg-white border-b border-[#DCE2D8] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16834B] rounded-lg"
        >
          <AgriBridgeLogo size="sm" />
          <div>
            <span className="font-display text-base sm:text-lg font-bold text-[#123B2A] block leading-tight">
              AgriBridge Liberia
            </span>
            <span className="text-[11px] text-[#51635B] hidden sm:block">
              National Agricultural Supply Chain Network
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE2D8] bg-white text-xs font-semibold text-[#123B2A] hover:bg-[#F8F7F0] transition-colors cursor-pointer min-h-[40px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Marketplace</span>
          </button>
        </div>
      </header>

      {/* Main Split-Screen Container */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Visual Narrative Panel (Desktop) */}
        <aside className="hidden lg:flex lg:col-span-5 relative bg-[#123B2A] text-[#F8F7F0] flex-col justify-between p-10 xl:p-12 overflow-hidden">
          <img
            src={heroBg}
            alt="Liberian agricultural supply network"
            className="absolute inset-0 w-full h-full object-cover opacity-25 mix-blend-luminosity"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-[#123B2A]/95 via-[#123B2A]/85 to-[#0C261B]/95" />

          <div className="relative z-10 space-y-6">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] text-[#D97706]">
              <span>Republic of Liberia</span>
              <span>·</span>
              <span>15 Counties</span>
            </div>

            {mode === 'login' ? (
              <>
                <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight text-white">
                  Connecting Liberia&apos;s Agricultural Future.
                </h1>
                <p className="text-sm leading-relaxed text-[#D8E5DD] max-w-md">
                  Sign in to your verified AgriBridge Liberia workplace to coordinate farm
                  harvests, wholesale produce orders, county transport haulage, agricultural
                  inputs, and national market transparency.
                </p>
              </>
            ) : mode === 'register' ? (
              <>
                <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight text-white">
                  Join AgriBridge Liberia
                </h1>
                <p className="text-sm leading-relaxed text-[#D8E5DD] max-w-md">
                  Register your agricultural role across Liberia&apos;s 15 counties. Every public
                  applicant is reviewed by County or National Administrators to protect genuine
                  farmers, buyers, and logistics partners.
                </p>
              </>
            ) : (
              <>
                <h1 className="font-display text-3xl xl:text-4xl font-bold leading-tight text-white">
                  Initialize National Command Center
                </h1>
                <p className="text-sm leading-relaxed text-[#D8E5DD] max-w-md">
                  One-time initialization of the primary National Super Administrator account.
                  Once claimed, this bootstrap option permanently locks.
                </p>
              </>
            )}

            <div className="pt-4 border-t border-white/15 space-y-3 text-xs text-[#C7D8CE]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#16834B] shrink-0 mt-0.5" />
                <span>
                  Role-specific operational workspaces tailored to farmers, buyers, transporters,
                  cooperatives, and agricultural input suppliers.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#16834B] shrink-0 mt-0.5" />
                <span>
                  Mandatory verification gate before marketplace publishing, ordering, or haulage
                  dispatch.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#16834B] shrink-0 mt-0.5" />
                <span>
                  Persistent record storage across counties, districts, communities, and supply
                  corridors.
                </span>
              </div>
            </div>
          </div>

          <div className="relative z-10 pt-8 border-t border-white/15 flex items-center justify-between text-xs text-[#A7BDB0]">
            <span>AgriBridge Liberia</span>
            <span className="font-mono">Verified Agricultural Trade</span>
          </div>
        </aside>

        {/* Right Interactive Form Column */}
        <section className="lg:col-span-7 flex flex-col justify-center px-4 py-8 sm:px-8 lg:px-12 xl:px-16">
          <div className="w-full max-w-xl mx-auto">
            {/* Compact Mobile Intro */}
            <div className="lg:hidden mb-6">
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#16834B] font-semibold">
                AgriBridge Liberia · 15 Counties
              </p>
              <h1 className="font-display text-2xl font-bold text-[#123B2A] mt-1">
                {mode === 'login'
                  ? 'Connecting Liberia’s Agricultural Future.'
                  : mode === 'register'
                    ? 'Join AgriBridge Liberia'
                    : 'Claim National Super Admin'}
              </h1>
            </div>

            {/* Database & Auth Configuration Status Banner */}
            {health === null ? (
              <div
                role="status"
                className="mb-5 p-4 rounded-xl bg-[#F2F5EF] border border-[#DCE2D8] text-xs text-[#51635B] flex items-center gap-2.5"
              >
                <RefreshCw className="w-4 h-4 animate-spin text-[#16834B] shrink-0" />
                <span>Verifying server and platform database connection...</span>
              </div>
            ) : !health.databaseConfigured ? (
              <div
                role="alert"
                className="mb-5 p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-[#78350F]">
                    Database configuration required (DATABASE_URL not set)
                  </p>
                  <p className="leading-relaxed">
                    The server environment variable <span className="font-mono font-semibold">DATABASE_URL</span> is
                    missing. Add your Neon PostgreSQL connection string in{' '}
                    <span className="font-semibold">Settings → Secrets</span>, then click Retry
                    Connection.
                  </p>
                </div>
                {onRetryConnection && (
                  <button
                    type="button"
                    disabled={retryingDb}
                    onClick={async () => {
                      setRetryingDb(true);
                      setError(null);
                      try {
                        await onRetryConnection();
                      } finally {
                        setRetryingDb(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#92400E] text-white font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${retryingDb ? 'animate-spin' : ''}`} />
                    <span>{retryingDb ? 'Checking...' : 'Retry Connection'}</span>
                  </button>
                )}
              </div>
            ) : !health.databaseConnected ? (
              <div
                role="alert"
                className="mb-5 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="font-semibold">Temporary database connection issue</p>
                  <p className="leading-relaxed">
                    {health.error ||
                      'The platform database is temporarily unreachable. Please retry in a moment.'}
                  </p>
                </div>
                {onRetryConnection && (
                  <button
                    type="button"
                    disabled={retryingDb}
                    onClick={async () => {
                      setRetryingDb(true);
                      setError(null);
                      try {
                        await onRetryConnection();
                      } finally {
                        setRetryingDb(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#991B1B] text-white font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${retryingDb ? 'animate-spin' : ''}`} />
                    <span>{retryingDb ? 'Retrying...' : 'Retry Connection'}</span>
                  </button>
                )}
              </div>
            ) : health.jwtSecretConfigured === false ? (
              <div
                role="alert"
                className="mb-5 p-4 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="font-semibold text-[#78350F]">
                    Session signing secret required (JWT_SECRET)
                  </p>
                  <p className="leading-relaxed">
                    Database connectivity is verified, but <span className="font-mono font-semibold">JWT_SECRET</span>{' '}
                    (16+ characters) must be configured in <span className="font-semibold">Settings → Secrets</span>{' '}
                    before signing in.
                  </p>
                </div>
                {onRetryConnection && (
                  <button
                    type="button"
                    disabled={retryingDb}
                    onClick={async () => {
                      setRetryingDb(true);
                      setError(null);
                      try {
                        await onRetryConnection();
                      } finally {
                        setRetryingDb(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#92400E] text-white font-semibold shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${retryingDb ? 'animate-spin' : ''}`} />
                    <span>{retryingDb ? 'Checking...' : 'Retry Connection'}</span>
                  </button>
                )}
              </div>
            ) : (
              <div
                role="status"
                className="mb-5 px-4 py-2.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#123B2A] flex items-center justify-between gap-3"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <CheckCircle2 className="w-4 h-4 text-[#16834B] shrink-0" />
                  <span>Platform database connected and verified</span>
                </span>
                <span className="text-[11px] font-mono text-[#16834B] hidden sm:inline">
                  Live Session Ready
                </span>
              </div>
            )}

            {/* Confirmation Screen Immediately After Public Registration */}
            {submittedUser ? (
              <div className="bg-white border border-[#DCE2D8] rounded-2xl p-6 sm:p-8 space-y-6">
                <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-[#16834B]">
                  <CheckCircle2 className="w-6 h-6" />
                </div>

                <div className="space-y-2">
                  <span className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#D97706] font-semibold">
                    Pending Verification
                  </span>
                  <h2 className="font-display text-2xl font-bold text-[#123B2A]">
                    Registration Submitted Successfully!
                  </h2>
                  <p className="text-sm text-[#51635B] leading-relaxed">
                    Thank you, <span className="font-semibold text-[#123B2A]">{submittedUser.fullName}</span>.
                    Your application for the{' '}
                    <span className="font-semibold text-[#123B2A]">
                      {PUBLIC_ROLE_CARDS.find((r) => r.code === submittedUser.roleCode)?.title ??
                        submittedUser.roleCode}
                    </span>{' '}
                    role has been saved to AgriBridge Liberia and queued for verification.
                  </p>
                </div>

                <div className="rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] p-4 space-y-2 text-xs">
                  <div className="flex justify-between gap-3">
                    <span className="text-[#51635B]">Registered Email</span>
                    <span className="font-mono font-medium text-[#123B2A]">
                      {submittedUser.email}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#51635B]">Account Status</span>
                    <span className="font-semibold text-[#92400E]">Pending Verification</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-[#51635B]">Operational Workplace</span>
                    <span className="text-[#51635B]">Unlocks immediately upon approval</span>
                  </div>
                </div>

                <p className="text-xs text-[#51635B] leading-relaxed">
                  Until a County Administrator or National Super Administrator approves your
                  account, operational marketplace actions remain locked. You may check your
                  account status, update your profile photo, or browse public market prices in the
                  meantime.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onAuthenticated(submittedUser, 'status')}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] transition-colors cursor-pointer min-h-[44px]"
                  >
                    Open Account Status Screen
                  </button>
                  <button
                    type="button"
                    onClick={() => onAuthenticated(submittedUser, 'workspace')}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={onCancel}
                    className="py-3 px-4 rounded-xl border border-[#DCE2D8] bg-white text-sm font-semibold text-[#123B2A] hover:bg-[#F8F7F0] transition-colors cursor-pointer min-h-[44px]"
                  >
                    Browse Public Marketplace
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-[#DCE2D8] rounded-2xl p-6 sm:p-8">
                {/* Mode Switcher */}
                <div className="flex items-center gap-1 p-1 bg-[#F2F5EF] rounded-xl mb-6">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setForgotPasswordOpen(false);
                      setError(null);
                    }}
                    className={`flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white text-[#123B2A] shadow-xs'
                        : 'text-[#51635B] hover:text-[#123B2A]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setForgotPasswordOpen(false);
                      setError(null);
                    }}
                    className={`flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white text-[#123B2A] shadow-xs'
                        : 'text-[#51635B] hover:text-[#123B2A]'
                    }`}
                  >
                    Create Account
                  </button>
                  {canShowBootstrap && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('admin_bootstrap');
                        setForgotPasswordOpen(false);
                        setError(null);
                      }}
                      className={`flex-1 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        mode === 'admin_bootstrap'
                          ? 'bg-white text-[#123B2A] shadow-xs'
                          : 'text-[#51635B] hover:text-[#123B2A]'
                      }`}
                    >
                      Admin Claim
                    </button>
                  )}
                </div>

                {/* Global Form Error */}
                {error && (
                  <div
                    role="alert"
                    className="mb-5 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]"
                  >
                    {error}
                  </div>
                )}

                {/* VIEW 1: LOGIN + FORGOT PASSWORD */}
                {mode === 'login' && !forgotPasswordOpen && (
                  <form onSubmit={handleLoginSubmit} className="space-y-5">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-[#123B2A]">
                        Welcome Back
                      </h2>
                      <p className="text-sm text-[#51635B] mt-1">
                        Sign in to access your AgriBridge workplace.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-semibold text-[#123B2A] mb-1.5"
                      >
                        Email Address
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@agribridge.lr"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] bg-white text-sm text-[#202B27] focus:outline-none focus:border-[#16834B]"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="login-password"
                          className="block text-xs font-semibold text-[#123B2A]"
                        >
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(loginEmail);
                            setForgotResult(null);
                            setError(null);
                            setForgotPasswordOpen(true);
                          }}
                          className="text-xs font-semibold text-[#16834B] hover:text-[#123B2A] cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full pl-3.5 pr-11 py-2.5 rounded-xl border border-[#DCE2D8] bg-white text-sm text-[#202B27] focus:outline-none focus:border-[#16834B]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((prev) => !prev)}
                          aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#51635B] hover:text-[#123B2A] cursor-pointer"
                        >
                          {showLoginPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-[#51635B] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberEmail}
                        onChange={(e) => setRememberEmail(e.target.checked)}
                        className="w-4 h-4 rounded border-[#DCE2D8] accent-[#16834B]"
                      />
                      <span>Remember my email on this browser</span>
                    </label>

                    <button
                      type="submit"
                      disabled={
                        submitting ||
                        !health?.databaseConnected ||
                        health?.jwtSecretConfigured === false
                      }
                      className="w-full py-3 px-4 rounded-xl bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
                    >
                      {submitting ? 'Signing In...' : 'Sign In to Workplace'}
                    </button>

                    <div className="pt-4 border-t border-[#E6ECE3] text-center text-xs text-[#51635B]">
                      New to AgriBridge Liberia?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setError(null);
                        }}
                        className="font-semibold text-[#16834B] hover:text-[#123B2A] cursor-pointer"
                      >
                        Create an account
                      </button>
                    </div>
                  </form>
                )}

                {/* VIEW 1B: FORGOT PASSWORD FLOW */}
                {mode === 'login' && forgotPasswordOpen && (
                  <form onSubmit={handleForgotPasswordSubmit} className="space-y-5">
                    <div>
                      <h2 className="font-display text-xl font-bold text-[#123B2A]">
                        Reset Account Password
                      </h2>
                      <p className="text-xs text-[#51635B] mt-1 leading-relaxed">
                        Enter your registered AgriBridge email address. A verification-logged reset
                        request will be generated and routed for administrator recovery if needed.
                      </p>
                    </div>

                    {forgotResult && (
                      <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#123B2A] leading-relaxed">
                        {forgotResult}
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="forgot-email"
                        className="block text-xs font-semibold text-[#123B2A] mb-1.5"
                      >
                        Registered Email Address
                      </label>
                      <input
                        id="forgot-email"
                        type="email"
                        required
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="you@agribridge.lr"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="flex-1 py-3 px-4 rounded-xl bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] disabled:opacity-50 cursor-pointer min-h-[44px]"
                      >
                        {submitting ? 'Submitting...' : 'Submit Reset Request'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotPasswordOpen(false);
                          setForgotResult(null);
                          setError(null);
                        }}
                        className="py-3 px-4 rounded-xl border border-[#DCE2D8] text-sm font-semibold text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer min-h-[44px]"
                      >
                        Back to Sign In
                      </button>
                    </div>
                  </form>
                )}

                {/* VIEW 2: PUBLIC REGISTRATION (STRICTLY 5 ROLES) */}
                {mode === 'register' && (
                  <form onSubmit={handleRegisterSubmit} className="space-y-5">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-[#123B2A]">
                        Create Your AgriBridge Account
                      </h2>
                      <p className="text-xs text-[#51635B] mt-1">
                        Select your supply-chain role and county to submit for verification.
                      </p>
                    </div>

                    {/* Visual Role Selector Cards (5 Allowed Roles Only) */}
                    <div>
                      <p className="text-xs font-semibold text-[#123B2A] mb-2">
                        1. Select Your Platform Role
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {PUBLIC_ROLE_CARDS.map((card) => {
                          const Icon = card.icon;
                          const selected = roleCode === card.code;
                          return (
                            <button
                              key={card.code}
                              type="button"
                              onClick={() => setRoleCode(card.code)}
                              className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                                selected
                                  ? 'border-[#16834B] bg-[#ECFDF5]/60 ring-1 ring-[#16834B]'
                                  : 'border-[#DCE2D8] bg-white hover:border-[#9EB4A6]'
                              }`}
                            >
                              <div
                                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'bg-[#16834B] text-white'
                                    : 'bg-[#F8F7F0] text-[#123B2A]'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#123B2A]">{card.title}</p>
                                <p className="text-[11px] text-[#51635B] leading-snug mt-0.5">
                                  {card.subtitle}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-2 text-[11px] text-[#51635B] flex items-center gap-1.5">
                        <Lock className="w-3 h-3 text-[#51635B] shrink-0" />
                        <span>
                          County Administrators, Extension Officers, and Warehouse Operators are
                          provisioned by the National Super Admin.
                        </span>
                      </p>
                    </div>

                    {/* Personal Identity */}
                    <div className="pt-2 border-t border-[#E6ECE3] space-y-3.5">
                      <p className="text-xs font-semibold text-[#123B2A]">
                        2. Personal &amp; Contact Information
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#123B2A] mb-1">
                            Full Name *
                          </label>
                          <input
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="e.g., Flomo Kollie"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[#123B2A] mb-1">
                            Phone Number *
                          </label>
                          <input
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="+231 77 000 0000"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#123B2A] mb-1">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="name@example.lr"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                        />
                      </div>
                    </div>

                    {/* Role-Specific Fields */}
                    <div className="pt-2 border-t border-[#E6ECE3] space-y-3.5">
                      <p className="text-xs font-semibold text-[#123B2A]">
                        3. {selectedRoleCard.title} Profile Details
                      </p>

                      {roleCode === 'farmer' && (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-[#123B2A] mb-1">
                                Farm Name (Optional)
                              </label>
                              <input
                                type="text"
                                value={farmName}
                                onChange={(e) => setFarmName(e.target.value)}
                                placeholder="e.g., Sanniquellie Green Acres"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#123B2A] mb-1">
                                Estimated Farm Size (Acres)
                              </label>
                              <input
                                type="number"
                                min="0.5"
                                step="0.5"
                                value={farmSizeAcres}
                                onChange={(e) => setFarmSizeAcres(e.target.value)}
                                placeholder="e.g., 5"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm font-mono focus:outline-none focus:border-[#16834B]"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Main Crops Grown
                            </label>
                            <input
                              type="text"
                              value={mainCrops}
                              onChange={(e) => setMainCrops(e.target.value)}
                              placeholder="e.g., Upland Rice, Cocoa, Cassava, Plantain"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                          </div>
                        </div>
                      )}

                      {roleCode === 'buyer' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Business / Organization Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={organizationName}
                              onChange={(e) => setOrganizationName(e.target.value)}
                              placeholder="e.g., Red Light Wholesale Foods"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Buyer Category
                            </label>
                            <select
                              value={businessCategory}
                              onChange={(e) => setBusinessCategory(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm bg-white focus:outline-none focus:border-[#16834B]"
                            >
                              <option value="">Select business category</option>
                              {AGRIBUSINESS_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      {roleCode === 'transporter' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Fleet / Company Name
                            </label>
                            <input
                              type="text"
                              value={organizationName}
                              onChange={(e) => setOrganizationName(e.target.value)}
                              placeholder="e.g., Nimba Corridor Logistics"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Primary Vehicle &amp; Corridor
                            </label>
                            <input
                              type="text"
                              value={vehicleType}
                              onChange={(e) => {
                                setVehicleType(e.target.value);
                                setOperatingCorridor(e.target.value);
                              }}
                              placeholder="e.g., 5-Ton Canter · Ganta–Monrovia"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                          </div>
                        </div>
                      )}

                      {roleCode === 'cooperative' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Cooperative Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={organizationName}
                              onChange={(e) => setOrganizationName(e.target.value)}
                              placeholder="e.g., Bong Upland Rice Cooperative"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Focus Commodities
                            </label>
                            <input
                              type="text"
                              value={focusCommodities}
                              onChange={(e) => setFocusCommodities(e.target.value)}
                              placeholder="e.g., Cocoa, Rice, Palm Oil"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                          </div>
                        </div>
                      )}

                      {roleCode === 'supplier' && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Agro-Dealer / Store Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={organizationName}
                              onChange={(e) => setOrganizationName(e.target.value)}
                              placeholder="e.g., Gbarnga Agro-Inputs Supply"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-[#123B2A] mb-1">
                              Primary Input Category
                            </label>
                            <select
                              value={supplyCategory}
                              onChange={(e) => setSupplyCategory(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm bg-white focus:outline-none focus:border-[#16834B]"
                            >
                              <option value="Seeds & Planting Material">Seeds &amp; Planting Material</option>
                              <option value="Fertilizers & Soil Nutrients">Fertilizers &amp; Soil Nutrients</option>
                              <option value="Farm Tools & Equipment">Farm Tools &amp; Equipment</option>
                              <option value="Crop Protection">Crop Protection</option>
                              <option value="Livestock Feed">Livestock Feed</option>
                            </select>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* County, District & Community Hierarchy */}
                    <div className="pt-2 border-t border-[#E6ECE3] space-y-3.5">
                      <p className="text-xs font-semibold text-[#123B2A]">
                        4. County &amp; Community Location
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#123B2A] mb-1">
                            County *
                          </label>
                          <select
                            required
                            value={countyId}
                            onChange={(e) => {
                              setCountyId(e.target.value);
                              setDistrictId('');
                              setLocalityId('');
                            }}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#DCE2D8] text-sm bg-white focus:outline-none focus:border-[#16834B]"
                          >
                            <option value="">Select county</option>
                            {counties.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#123B2A] mb-1">
                            District
                          </label>
                          <select
                            value={districtId}
                            onChange={(e) => {
                              setDistrictId(e.target.value);
                              setLocalityId('');
                            }}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#DCE2D8] text-sm bg-white focus:outline-none focus:border-[#16834B]"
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
                          <label className="block text-xs font-medium text-[#123B2A] mb-1">
                            Town / Community
                          </label>
                          <select
                            value={localityId}
                            onChange={(e) => setLocalityId(e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-[#DCE2D8] text-sm bg-white focus:outline-none focus:border-[#16834B]"
                          >
                            <option value="">Any community</option>
                            {filteredLocalities.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    {/* Optional Profile Photo */}
                    <div className="pt-2 border-t border-[#E6ECE3] space-y-2">
                      <p className="text-xs font-semibold text-[#123B2A]">
                        5. Profile Photo (Optional)
                      </p>
                      <ProfilePictureUploader
                        name={fullName || 'Applicant'}
                        currentAvatarUrl={avatarDataUrl}
                        onSelectDataUrl={(dataUrl) => setAvatarDataUrl(dataUrl)}
                        onRemove={avatarDataUrl ? () => setAvatarDataUrl(null) : undefined}
                      />
                    </div>

                    {/* Password + Confirm + Strength Meter */}
                    <div className="pt-2 border-t border-[#E6ECE3] space-y-3.5">
                      <p className="text-xs font-semibold text-[#123B2A]">
                        6. Account Security
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-[#123B2A] mb-1">
                            Password *
                          </label>
                          <div className="relative">
                            <input
                              type={showRegPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              autoComplete="new-password"
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              placeholder="Minimum 8 characters"
                              className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegPassword((prev) => !prev)}
                              aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#51635B] hover:text-[#123B2A] cursor-pointer"
                            >
                              {showRegPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#123B2A] mb-1">
                            Confirm Password *
                          </label>
                          <div className="relative">
                            <input
                              type={showConfirmPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              autoComplete="new-password"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="Re-enter password"
                              className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-[#DCE2D8] text-sm focus:outline-none focus:border-[#16834B]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((prev) => !prev)}
                              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#51635B] hover:text-[#123B2A] cursor-pointer"
                            >
                              {showConfirmPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Live Password Strength Indicator */}
                      <div className="space-y-1">
                        <div className="grid grid-cols-4 gap-1.5 h-1.5">
                          {[1, 2, 3, 4].map((step) => (
                            <div
                              key={step}
                              className={`rounded-full transition-colors ${
                                strength.score >= step ? strength.barColor : 'bg-[#E6ECE3]'
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={strength.textColor}>{strength.label}</span>
                          {confirmPassword && (
                            <span
                              className={
                                regPassword === confirmPassword
                                  ? 'text-[#16834B] font-semibold'
                                  : 'text-[#991B1B] font-semibold'
                              }
                            >
                              {regPassword === confirmPassword ? 'Passwords match' : 'Passwords do not match'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Terms & Privacy Checkbox */}
                    <label className="flex items-start gap-2.5 text-xs text-[#51635B] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="w-4 h-4 mt-0.5 rounded border-[#DCE2D8] accent-[#16834B] shrink-0"
                      />
                      <span className="leading-relaxed">
                        I agree to the{' '}
                        <button
                          type="button"
                          onClick={() => onNavigateLegal('terms')}
                          className="font-semibold text-[#16834B] underline underline-offset-2 cursor-pointer"
                        >
                          Terms of Service
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={() => onNavigateLegal('privacy')}
                          className="font-semibold text-[#16834B] underline underline-offset-2 cursor-pointer"
                        >
                          Privacy Policy
                        </button>{' '}
                        and understand my account requires verification before dashboard access.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={
                        submitting ||
                        !health?.databaseConnected ||
                        health?.jwtSecretConfigured === false
                      }
                      className="w-full py-3 px-4 rounded-xl bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] disabled:opacity-50 transition-colors cursor-pointer min-h-[44px]"
                    >
                      {submitting
                        ? 'Submitting Registration...'
                        : `Register as ${selectedRoleCard.title}`}
                    </button>

                    <div className="pt-3 border-t border-[#E6ECE3] text-center text-xs text-[#51635B]">
                      Already have an AgriBridge account?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setError(null);
                        }}
                        className="font-semibold text-[#16834B] hover:text-[#123B2A] cursor-pointer"
                      >
                        Sign in
                      </button>
                    </div>
                  </form>
                )}

                {/* VIEW 3: ONE-TIME FIRST-RUN SUPER ADMIN CLAIM */}
                {mode === 'admin_bootstrap' && canShowBootstrap && (
                  <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-xs text-[#123B2A] flex items-start gap-2.5">
                      <Shield className="w-4 h-4 text-[#16834B] shrink-0 mt-0.5" />
                      <span>
                        One-time initialization for the initial National Super Administrator. Once
                        claimed, bootstrap is permanently disabled.
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-[#123B2A] mb-1">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Administrator full name"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#123B2A] mb-1">
                          Admin Email *
                        </label>
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="admin@agribridge.lr"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#123B2A] mb-1">
                        Password (8+ characters) *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm"
                      />
                    </div>

                    {health?.adminSetupCodeRequired && (
                      <div>
                        <label className="block text-xs font-medium text-[#123B2A] mb-1">
                          ADMIN_SETUP_CODE *
                        </label>
                        <input
                          type="password"
                          required
                          value={setupCode}
                          onChange={(e) => setSetupCode(e.target.value)}
                          placeholder="Enter deployment setup code"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE2D8] text-sm font-mono"
                        />
                      </div>
                    )}

                    <ProfilePictureUploader
                      name={fullName || 'Super Admin'}
                      currentAvatarUrl={avatarDataUrl}
                      onSelectDataUrl={(dataUrl) => setAvatarDataUrl(dataUrl)}
                    />

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 px-4 rounded-xl bg-[#123B2A] text-white text-sm font-semibold hover:bg-[#0D2B1F] disabled:opacity-50 cursor-pointer min-h-[44px]"
                    >
                      {submitting ? 'Claiming Super Admin...' : 'Claim Initial Super Admin'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
