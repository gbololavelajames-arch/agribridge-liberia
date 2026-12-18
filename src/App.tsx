import { useEffect, useState } from 'react';
import { ChevronDown, LogOut, Menu, User, X } from 'lucide-react';
import { apiFetch, setInMemoryToken } from './lib/api.ts';
import { getRoleMeta, type RoleCode } from './shared/liberiaData.ts';
import type {
  AdvisoryItem,
  CooperativeItem,
  CountyItem,
  DistrictItem,
  HealthStatus,
  InputSupplyItem,
  LocalityItem,
  MarketPriceObservationItem,
  ProduceListingItem,
  PublicDirectoriesData,
  TeamMemberItem,
  UserProfile,
} from './types/agribridge.ts';
import { AgriBridgeLogo } from './components/AgriBridgeLogo.tsx';
import { AuthPages, type AuthViewMode } from './components/AuthPages.tsx';
import { MarketplaceView } from './components/MarketplaceView.tsx';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton.tsx';
import { RoleWorkspaces } from './components/RoleWorkspaces.tsx';
import { UserAvatar } from './components/UserAvatar.tsx';
import { BusinessDirectoryView } from './components/public/BusinessDirectoryView.tsx';
import { HowItWorksView } from './components/public/HowItWorksView.tsx';
import { MarketPricesView } from './components/public/MarketPricesView.tsx';
import {
  AboutAgriBridgeView,
  ContactCoordinationView,
  PrivacyPolicyView,
  TermsOfServiceView,
} from './components/public/OrganizationAndLegalViews.tsx';
import { SiteFooter } from './components/public/SiteFooter.tsx';
import { SupplyNetworkDirectoriesView } from './components/public/SupplyNetworkDirectoriesView.tsx';

type NavTab =
  | 'marketplace'
  | 'farmers'
  | 'business'
  | 'market_prices'
  | 'how_it_works'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'workspace';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('marketplace');
  const [directoryCategory, setDirectoryCategory] = useState<
    'farmers' | 'cooperatives' | 'businesses' | 'transporters'
  >('farmers');
  const [workspaceSubTab, setWorkspaceSubTab] = useState<
    'role' | 'profile' | 'notifications' | 'security'
  >('role');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [counties, setCounties] = useState<CountyItem[]>([]);
  const [districts, setDistricts] = useState<DistrictItem[]>([]);
  const [localities, setLocalities] = useState<LocalityItem[]>([]);

  const [listings, setListings] = useState<ProduceListingItem[]>([]);
  const [supplies, setSupplies] = useState<InputSupplyItem[]>([]);
  const [advisories, setAdvisories] = useState<AdvisoryItem[]>([]);
  const [cooperatives, setCooperatives] = useState<CooperativeItem[]>([]);
  const [directories, setDirectories] = useState<PublicDirectoriesData>({
    farmers: [],
    cooperatives: [],
    businesses: [],
    transporters: [],
  });
  const [marketPrices, setMarketPrices] = useState<MarketPriceObservationItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberItem[]>([]);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authView, setAuthView] = useState<{
    mode: AuthViewMode;
    roleCode?: RoleCode;
  } | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  function navigateTo(
    tab: NavTab,
    dirCat?: 'farmers' | 'cooperatives' | 'businesses' | 'transporters',
    anchorId?: string
  ) {
    if (dirCat) {
      setDirectoryCategory(dirCat);
    }
    setAuthView(null);
    setActiveTab(tab);
    setMobileMenuOpen(false);
    if (anchorId) {
      window.setTimeout(() => {
        document.getElementById(anchorId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function openAuth(mode: AuthViewMode, roleCode?: RoleCode) {
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
    setAuthView({ mode, roleCode });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function refreshMarketplace() {
    try {
      const [mktData, dirData, priceData, teamData] = await Promise.all([
        apiFetch<{
          listings: ProduceListingItem[];
          supplies: InputSupplyItem[];
          advisories: AdvisoryItem[];
          cooperatives: CooperativeItem[];
        }>('/api/marketplace'),
        apiFetch<PublicDirectoriesData>('/api/directories'),
        apiFetch<{ observations: MarketPriceObservationItem[] }>('/api/market-prices'),
        apiFetch<{ members: TeamMemberItem[] }>('/api/team'),
      ]);
      setListings(mktData.listings);
      setSupplies(mktData.supplies);
      setAdvisories(mktData.advisories);
      setCooperatives(mktData.cooperatives);
      setDirectories(dirData);
      setMarketPrices(priceData.observations);
      setTeamMembers(teamData.members);
    } catch {
      // handled silently on public initial load
    }
  }

  async function refreshPrices() {
    try {
      const priceData = await apiFetch<{ observations: MarketPriceObservationItem[] }>(
        '/api/market-prices'
      );
      setMarketPrices(priceData.observations);
    } catch {
      // ignore
    }
  }

  async function loadInitialData() {
    try {
      const [healthRes, refRes] = await Promise.all([
        apiFetch<HealthStatus>('/api/health'),
        apiFetch<{
          counties: CountyItem[];
          districts: DistrictItem[];
          localities: LocalityItem[];
        }>('/api/reference'),
      ]);
      setHealth(healthRes);
      setCounties(refRes.counties);
      setDistricts(refRes.districts);
      setLocalities(refRes.localities);

      await refreshMarketplace();

      if (healthRes.databaseConnected) {
        try {
          const meRes = await apiFetch<{ user: UserProfile }>('/api/auth/me');
          setUser(meRes.user);
        } catch {
          setUser(null);
        }
      }
    } catch {
      setHealth((prev) =>
        prev ?? {
          ok: false,
          databaseConfigured: true,
          databaseConnected: false,
          tablesCount: 0,
          countiesCount: 0,
          rolesCount: 0,
          profilesCount: 0,
          hasSuperAdmin: false,
          adminSetupCodeRequired: false,
          error: 'Unable to reach the AgriBridge server right now. Please retry in a moment.',
        }
      );
    }
  }

  useEffect(() => {
    void loadInitialData();
  }, []);

  async function handleLogout() {
    setAccountMenuOpen(false);
    setMobileMenuOpen(false);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setInMemoryToken(null);
    setUser(null);
    setAuthView(null);
    setActiveTab('marketplace');
  }

  const primaryNavLinks = [
    { id: 'marketplace' as const, label: 'Marketplace' },
    { id: 'farmers' as const, label: 'Farmers' },
    { id: 'business' as const, label: 'Business' },
    { id: 'market_prices' as const, label: 'Market Prices' },
    { id: 'how_it_works' as const, label: 'How It Works' },
  ];

  // Dedicated Full-Page Login / Registration View
  if (authView) {
    return (
      <>
        <OfflineIndicator />
        <AuthPages
          initialMode={authView.mode}
          initialRoleCode={authView.roleCode}
          counties={counties}
          districts={districts}
          localities={localities}
          health={health}
          onCancel={() => setAuthView(null)}
          onNavigateLegal={(page) => navigateTo(page)}
          onRetryConnection={async () => {
            try {
              const nextHealth = await apiFetch<HealthStatus>('/api/health/recheck', {
                method: 'POST',
              });
              setHealth(nextHealth);
              await loadInitialData();
            } catch {
              await loadInitialData();
            }
          }}
          onAuthenticated={(authenticatedUser) => {
            setUser(authenticatedUser);
            setAuthView(null);
            setWorkspaceSubTab('role');
            setActiveTab('workspace');
            void loadInitialData();
          }}
        />
      </>
    );
  }

  // Dedicated Full-Screen Unified Workplace Shell for Authenticated Accounts
  if (activeTab === 'workspace' && user) {
    return (
      <>
        <OfflineIndicator />
        <RoleWorkspaces
          user={user}
          counties={counties}
          districts={districts}
          localities={localities}
          initialSubTab={workspaceSubTab}
          onUserUpdated={(updated) => setUser(updated)}
          onRefreshMarketplace={refreshMarketplace}
          onNavigatePublic={(page) => navigateTo(page)}
          onLogout={() => void handleLogout()}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F0] text-[#202B27] overflow-x-hidden">
      <OfflineIndicator />

      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-xs border-b border-[#DCE2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left: Vector Flower Logo + Brand Name */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('marketplace');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16834B] rounded-lg"
          >
            <AgriBridgeLogo size="sm" />
            <span className="font-display text-lg font-bold tracking-tight text-[#123B2A]">
              AgriBridge Liberia
            </span>
          </a>

          {/* Center: 5 Primary Public Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#51635B]"
          >
            {primaryNavLinks.map((nav) => {
              const isActive = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => navigateTo(nav.id, nav.id === 'farmers' ? 'farmers' : undefined)}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#123B2A] cursor-pointer py-1 ${
                    isActive
                      ? 'text-[#16834B] font-semibold underline underline-offset-8 decoration-2'
                      : ''
                  }`}
                >
                  {nav.label}
                </button>
              );
            })}
            {user && (
              <button
                type="button"
                onClick={() => {
                  setWorkspaceSubTab('role');
                  navigateTo('workspace');
                }}
                className="whitespace-nowrap shrink-0 transition-colors hover:text-[#123B2A] cursor-pointer py-1 text-[#123B2A] font-semibold"
              >
                Workplace
              </button>
            )}
          </nav>

          {/* Right: Login & Register (or Logged-in User Menu) + PWA Install */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />

            {!user ? (
              <>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="px-4 py-2 rounded-lg text-sm font-semibold text-[#123B2A] hover:bg-[#F8F7F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => openAuth('register', 'farmer')}
                  className="px-4 py-2 rounded-lg bg-[#16834B] text-white text-sm font-semibold hover:bg-[#12683B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Register
                </button>
              </>
            ) : (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full border border-[#DCE2D8] bg-white hover:bg-[#F8F7F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="xs" />
                  <span className="text-xs font-semibold text-[#123B2A] max-w-[130px] truncate">
                    {user.fullName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-[#51635B]" />
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white border border-[#DCE2D8] rounded-xl shadow-lg py-2 z-50">
                    <div className="px-4 py-2 border-b border-[#E6ECE3]">
                      <p className="text-xs font-semibold text-[#123B2A] truncate">
                        {user.fullName}
                      </p>
                      <p className="text-[11px] text-[#51635B] truncate">
                        {getRoleMeta(user.roleCode).name}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setWorkspaceSubTab('profile');
                        navigateTo('workspace');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#202B27] hover:bg-[#F8F7F0] flex items-center gap-2 cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-[#51635B]" />
                      <span>My Profile &amp; Photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setWorkspaceSubTab('role');
                        navigateTo('workspace');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#202B27] hover:bg-[#F8F7F0] flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-3.5 h-3.5 inline-block text-center font-mono text-[#16834B]">
                        →
                      </span>
                      <span>Open Workplace</span>
                    </button>

                    <div className="border-t border-[#E6ECE3] mt-1 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleLogout()}
                        className="w-full px-4 py-2 text-left text-xs font-medium text-[#991B1B] hover:bg-[#FEF2F2] flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Trigger (44px+ touch target) */}
          <div className="flex lg:hidden items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="p-2.5 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[#DCE2D8] text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Collapsible Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#DCE2D8] bg-white px-4 py-4 space-y-3">
            <nav aria-label="Mobile navigation" className="grid grid-cols-1 gap-1.5">
              {primaryNavLinks.map((nav) => {
                const isActive = activeTab === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() =>
                      navigateTo(nav.id, nav.id === 'farmers' ? 'farmers' : undefined)
                    }
                    className={`w-full text-left px-3.5 py-3 rounded-lg text-sm font-semibold min-h-[44px] cursor-pointer ${
                      isActive
                        ? 'bg-[#123B2A] text-[#F8F7F0]'
                        : 'text-[#202B27] hover:bg-[#F8F7F0]'
                    }`}
                  >
                    {nav.label}
                  </button>
                );
              })}
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceSubTab('role');
                    navigateTo('workspace');
                  }}
                  className="w-full text-left px-3.5 py-3 rounded-lg text-sm font-semibold min-h-[44px] cursor-pointer text-[#123B2A] bg-[#F8F7F0]"
                >
                  Open Workplace
                </button>
              )}
            </nav>

            <div className="pt-3 border-t border-[#E6ECE3]">
              {!user ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openAuth('login')}
                    className="w-full py-3 rounded-lg border border-[#DCE2D8] text-sm font-semibold text-[#123B2A] min-h-[44px] cursor-pointer"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuth('register', 'farmer')}
                    className="w-full py-3 rounded-lg bg-[#16834B] text-white text-sm font-semibold min-h-[44px] cursor-pointer"
                  >
                    Register
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-3 px-2 py-1">
                    <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#123B2A] truncate">{user.fullName}</p>
                      <p className="text-xs text-[#51635B] truncate">
                        {getRoleMeta(user.roleCode).name}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setWorkspaceSubTab('profile');
                        navigateTo('workspace');
                      }}
                      className="py-2.5 px-3 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#123B2A] min-h-[44px] cursor-pointer"
                    >
                      My Profile &amp; Photo
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="py-2.5 px-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#991B1B] min-h-[44px] cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {activeTab === 'marketplace' && (
          <MarketplaceView
            user={user}
            counties={counties}
            districts={districts}
            localities={localities}
            listings={listings}
            supplies={supplies}
            advisories={advisories}
            cooperatives={cooperatives}
            databaseConnected={Boolean(health?.databaseConnected)}
            onOpenAuth={(mode, roleCode) => openAuth(mode, roleCode)}
            onGoToWorkspace={() => {
              setWorkspaceSubTab('role');
              navigateTo('workspace');
            }}
            onRefreshMarketplace={refreshMarketplace}
          />
        )}

        {activeTab === 'farmers' && (
          <SupplyNetworkDirectoriesView
            key={directoryCategory}
            directories={directories}
            counties={counties}
            districts={districts}
            initialCategory={directoryCategory}
            onOpenRegister={(roleCode) => openAuth('register', roleCode ?? 'farmer')}
          />
        )}

        {activeTab === 'business' && (
          <BusinessDirectoryView
            businesses={directories.businesses}
            counties={counties}
            districts={districts}
            onRegisterBusiness={() => openAuth('register', 'buyer')}
          />
        )}

        {activeTab === 'market_prices' && (
          <MarketPricesView
            user={user}
            counties={counties}
            observations={marketPrices}
            onRefreshPrices={refreshPrices}
            onOpenAuth={(mode) => openAuth(mode)}
          />
        )}

        {activeTab === 'how_it_works' && (
          <HowItWorksView
            onNavigateMarketplace={() => navigateTo('marketplace')}
            onNavigateDirectories={() => navigateTo('farmers', 'farmers')}
            onOpenRegister={() => openAuth('register', 'farmer')}
          />
        )}

        {activeTab === 'about' && (
          <AboutAgriBridgeView
            teamMembers={teamMembers}
            onNavigateContact={() => navigateTo('contact')}
          />
        )}

        {activeTab === 'contact' && <ContactCoordinationView />}

        {activeTab === 'privacy' && <PrivacyPolicyView />}

        {activeTab === 'terms' && <TermsOfServiceView />}
      </main>

      <SiteFooter
        onNavigateTab={(tab, dirCat, anchorId) => navigateTo(tab, dirCat, anchorId)}
        onOpenAuth={(mode, roleCode) => openAuth(mode, roleCode)}
      />
    </div>
  );
}
