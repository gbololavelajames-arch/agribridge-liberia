import { useEffect, useState, type ReactNode } from 'react';
import {
  BadgeDollarSign,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  DollarSign,
  FileText,
  LayoutDashboard,
  LineChart,
  Lock,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  MessagesSquare,
  Package,
  PlusSquare,
  Receipt,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Sprout,
  Store,
  Tag,
  TrendingUp,
  Truck,
  User,
  UserPlus,
  Users,
  Warehouse,
  Wheat,
  X,
} from 'lucide-react';
import { getRoleMeta } from '../../shared/liberiaData.ts';
import type { UserProfile } from '../../types/agribridge.ts';
import { AgriBridgeLogo } from '../AgriBridgeLogo.tsx';
import { UserAvatar } from '../UserAvatar.tsx';
import type { WorkplaceIconName, WorkplaceNavItem } from './roleSidebarConfig.ts';

interface UnifiedWorkplaceLayoutProps {
  user: UserProfile;
  navItems: WorkplaceNavItem[];
  activeSection: string;
  onSelectSection: (sectionId: string) => void;
  unreadNotifications: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNavigatePublic: (
    page: 'marketplace' | 'market_prices' | 'privacy' | 'terms' | 'contact'
  ) => void;
  onLogout: () => void;
  children: ReactNode;
}

const ICON_MAP: Record<WorkplaceIconName, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  farms: Sprout,
  crops: Wheat,
  harvest: Package,
  listings: Tag,
  orders: ShoppingBag,
  offers: MessageSquare,
  transport: Truck,
  payments: DollarSign,
  reports: BarChart3,
  marketplace: Store,
  suppliers: Store,
  vehicles: Truck,
  cooperative: Users,
  warehouse: Warehouse,
  catalog: Boxes,
  add: PlusSquare,
  inventory: Boxes,
  advisories: BookOpen,
  users: Users,
  approvals: ClipboardCheck,
  staff: UserPlus,
  prices: TrendingUp,
  counties: MapPin,
  audit: FileText,
  organization: Shield,
  profile: User,
  notifications: Bell,
  settings: Settings,
  lock: Lock,
  messages: MessagesSquare,
  commissions: BadgeDollarSign,
  receipts: Receipt,
  financials: LineChart,
};

const GROUP_LABELS: Record<NonNullable<WorkplaceNavItem['group']>, string> = {
  operations: 'Operations',
  governance: 'Governance',
  network: 'Role Directories',
  account: 'Account',
};

export function UnifiedWorkplaceLayout({
  user,
  navItems,
  activeSection,
  onSelectSection,
  unreadNotifications,
  searchQuery,
  onSearchChange,
  onNavigatePublic,
  onLogout,
  children,
}: UnifiedWorkplaceLayoutProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);

  const roleMeta = getRoleMeta(user.roleCode);
  const currentNav = navItems.find((n) => n.id === activeSection) ?? navItems[0];
  const isApproved = user.approvalStatus === 'approved' && user.isActive;

  const verificationLabel = !user.isActive
    ? 'Suspended'
    : user.approvalStatus === 'approved'
      ? 'Verified Account'
      : user.approvalStatus === 'rejected'
        ? 'Verification Declined'
        : 'Pending Approval';

  const verificationColor = !user.isActive
    ? 'text-[#FCA5A5]'
    : user.approvalStatus === 'approved'
      ? 'text-[#6EE7B7]'
      : user.approvalStatus === 'rejected'
        ? 'text-[#FCA5A5]'
        : 'text-[#FCD34D]';

  const coverageLabel = user.countyName
    ? `${user.countyName} County${user.districtName ? ` · ${user.districtName}` : ''}`
    : 'National Coverage';

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMobileDrawerOpen(false);
        setAccountDropdownOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function handleNavClick(id: string) {
    setMobileDrawerOpen(false);
    if (id === 'browse_marketplace') {
      onNavigatePublic('marketplace');
      return;
    }
    onSelectSection(id);
  }

  function renderSidebarContent(isMobileDrawer: boolean) {
    const compact = !isMobileDrawer && sidebarCollapsed;
    const isSuperAdmin = user.roleCode === 'super_admin';

    return (
      <div className="flex flex-col h-full min-h-0 bg-[#123B2A] text-[#ECF3EE] select-none">
        {/* A. Brand Header */}
        <div
          className={`px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0 ${
            compact ? 'flex-col px-2 pt-3 pb-2 gap-2.5' : ''
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              onNavigatePublic('marketplace');
            }}
            className="flex items-center gap-2.5 text-left min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]/80 cursor-pointer"
            title="AgriBridge Liberia — Public Marketplace"
          >
            <AgriBridgeLogo size="sm" />
            {!compact && (
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-white tracking-tight leading-tight">
                  AgriBridge Liberia
                </p>
                <p className="text-[11px] text-[#A3C7B3] leading-tight mt-0.5">
                  {roleMeta.shortLabel} Workplace
                </p>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close workplace navigation"
              className="p-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#D5E6DC] hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]/80 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed((prev) => !prev)}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[#A3C7B3] hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]/80 transition-colors cursor-pointer shrink-0"
            >
              {compact ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          )}
        </div>

        {/* B. Compact User Role & Coverage Information (integrated directly on sidebar canvas) */}
        {!compact && (
          <div className="px-4 pb-3 pt-1 border-b border-white/[0.08] shrink-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="text-xs font-semibold text-white">{roleMeta.name}</p>
              <span className={`text-[11px] font-medium shrink-0 ${verificationColor}`}>
                {verificationLabel}
              </span>
            </div>
            <p className="text-[11px] text-[#A3C7B3] mt-0.5 leading-snug">{coverageLabel}</p>
            {user.organizationName && (
              <p className="text-[11px] text-[#8AB39C] mt-0.5 leading-snug">
                {user.organizationName}
              </p>
            )}
          </div>
        )}

        {/* C. Continuous Vertical Navigation Menu (single scroll container) */}
        <nav
          aria-label="Workplace navigation"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain sidebar-scroll px-2.5 py-2.5 space-y-0.5"
        >
          {navItems.map((item, idx) => {
            const Icon = ICON_MAP[item.icon] ?? LayoutDashboard;
            const active = activeSection === item.id;
            const prevGroup = idx > 0 ? navItems[idx - 1].group : undefined;
            const groupChanged = Boolean(item.group && item.group !== prevGroup);

            // Only show subtle text labels when necessary (all groups for Super Admin's 21-item menu,
            // or the quiet 'Account' label separating operational links from personal account settings)
            const showGroupLabel =
              !compact &&
              groupChanged &&
              (isSuperAdmin || item.group === 'account');

            return (
              <div key={item.id}>
                {showGroupLabel && (
                  <p
                    className={`px-3 text-[11px] font-medium text-[#8AB39C] ${
                      idx === 0 ? 'pb-1' : 'pt-3 pb-1'
                    }`}
                  >
                    {GROUP_LABELS[item.group!]}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? 'page' : undefined}
                  title={compact ? item.label : undefined}
                  className={`group w-full flex items-center gap-2.5 rounded-lg text-[13px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]/80 cursor-pointer ${
                    isMobileDrawer ? 'min-h-[44px] py-2.5 px-3' : 'min-h-[38px] py-2 px-3'
                  } ${compact ? 'justify-center px-2' : 'justify-between'} ${
                    active
                      ? 'bg-[#1D5A40] text-white font-semibold shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]'
                      : 'text-[#D5E6DC] font-medium hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  <span
                    className={`flex items-center gap-2.5 min-w-0 ${
                      compact ? 'justify-center' : 'flex-1 text-left'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 transition-colors ${
                        active ? 'text-[#6EE7B7]' : 'text-[#97BDA8] group-hover:text-white'
                      }`}
                    />
                    {!compact && <span className="break-words">{item.label}</span>}
                  </span>

                  {!compact && item.badgeCount && item.badgeCount > 0 ? (
                    <span
                      className={`font-mono tabular-nums text-[11px] px-1.5 py-0.5 rounded shrink-0 ${
                        active
                          ? 'bg-[#6EE7B7]/20 text-[#ECFDF5]'
                          : 'bg-[#D97706] text-white'
                      }`}
                    >
                      {item.badgeCount}
                    </span>
                  ) : null}
                </button>
              </div>
            );
          })}
        </nav>

        {/* E. Integrated Bottom Account Area */}
        <div className="px-2.5 py-2.5 border-t border-white/[0.08] space-y-0.5 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            title={compact ? `${user.fullName} — Profile` : 'Open Profile'}
            className={`w-full flex items-center gap-2.5 rounded-lg text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]/80 cursor-pointer ${
              isMobileDrawer ? 'min-h-[44px] py-2 px-2.5' : 'py-2 px-2.5'
            } ${compact ? 'justify-center px-1.5' : ''} ${
              activeSection === 'profile'
                ? 'bg-[#1D5A40] text-white'
                : 'hover:bg-white/[0.07]'
            }`}
          >
            <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="sm" />
            {!compact && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate leading-tight">
                  {user.fullName}
                </p>
                <p className="text-[11px] text-[#A3C7B3] truncate leading-tight mt-0.5">
                  {user.email}
                </p>
              </div>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              onNavigatePublic('marketplace');
            }}
            title={compact ? 'Public Marketplace' : undefined}
            className={`w-full flex items-center gap-2.5 px-3 rounded-lg text-[13px] font-medium text-[#D5E6DC] hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6EE7B7]/80 transition-colors cursor-pointer ${
              isMobileDrawer ? 'min-h-[44px] py-2.5' : 'min-h-[36px] py-1.5'
            } ${compact ? 'justify-center px-2' : ''}`}
          >
            <Store className="w-4 h-4 shrink-0 text-[#97BDA8]" />
            {!compact && <span>Public Marketplace</span>}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              onLogout();
            }}
            title={compact ? 'Logout' : undefined}
            className={`w-full flex items-center gap-2.5 px-3 rounded-lg text-[13px] font-medium text-[#FCA5A5] hover:bg-[#991B1B]/35 hover:text-[#FEE2E2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCA5A5]/80 transition-colors cursor-pointer ${
              isMobileDrawer ? 'min-h-[44px] py-2.5' : 'min-h-[36px] py-1.5'
            } ${compact ? 'justify-center px-2' : ''}`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!compact && <span>Logout</span>}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F0] text-[#202B27] overflow-x-clip">
      {/* Desktop & Tablet Persistent Full-Height Sidebar */}
      <aside
        className={`hidden md:flex md:flex-col fixed inset-y-0 left-0 z-40 h-dvh border-r border-[#1A4B37] transition-all duration-200 print:hidden ${
          sidebarCollapsed
            ? 'w-[72px]'
            : 'md:w-[236px] lg:w-[264px] xl:w-[276px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Out Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden print:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Workplace Content Column (scrolls independently from fixed sidebar) */}
      <div
        className={`min-h-screen flex flex-col transition-all duration-200 print:pl-0 ${
          sidebarCollapsed
            ? 'md:pl-[72px]'
            : 'md:pl-[236px] lg:pl-[264px] xl:pl-[276px]'
        }`}
      >
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-[#DCE2D8] px-4 sm:px-6 flex items-center justify-between gap-3 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open workplace menu"
              className="md:hidden p-2 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[#DCE2D8] text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 min-w-0 text-sm">
              <span className="hidden sm:inline font-medium text-[#51635B] whitespace-nowrap">
                {roleMeta.shortLabel} Workplace
              </span>
              <span className="hidden sm:inline text-[#D97706] font-semibold" aria-hidden="true">
                /
              </span>
              <h1 className="font-display text-sm sm:text-base font-bold text-[#123B2A] truncate">
                {currentNav?.label ?? 'Dashboard'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isApproved && (
              <div className="hidden md:block relative w-48 lg:w-64">
                <Search className="w-3.5 h-3.5 text-[#51635B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  placeholder="Filter workspace..."
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] focus:bg-white focus:outline-none focus:border-[#16834B]"
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => handleNavClick('notifications')}
              aria-label="Notifications"
              className="relative p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[#DCE2D8] bg-white text-[#123B2A] hover:bg-[#F8F7F0] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97706] text-white text-[10px] font-mono tabular-nums font-bold flex items-center justify-center">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountDropdownOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#DCE2D8] bg-white hover:bg-[#F8F7F0] cursor-pointer min-h-[40px]"
              >
                <UserAvatar name={user.fullName} avatarUrl={user.avatarUrl} size="xs" />
                <div className="hidden sm:block text-left max-w-[140px]">
                  <p className="text-xs font-semibold text-[#123B2A] truncate leading-tight">
                    {user.fullName}
                  </p>
                  <p className="text-[10px] text-[#51635B] truncate leading-tight">
                    {roleMeta.shortLabel}
                  </p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#51635B]" />
              </button>

              {accountDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setAccountDropdownOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 mt-2 w-60 bg-white border border-[#DCE2D8] rounded-xl shadow-lg py-1.5 z-50">
                    <div className="px-4 py-2.5 border-b border-[#E6ECE3]">
                      <p className="text-xs font-bold text-[#123B2A] truncate">{user.fullName}</p>
                      <p className="text-[11px] text-[#51635B] truncate">{user.email}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountDropdownOpen(false);
                        handleNavClick('profile');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#202B27] hover:bg-[#F8F7F0] flex items-center gap-2 cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-[#51635B]" />
                      <span>Profile &amp; Photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountDropdownOpen(false);
                        handleNavClick('security');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#202B27] hover:bg-[#F8F7F0] flex items-center gap-2 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-[#51635B]" />
                      <span>Security &amp; Password</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAccountDropdownOpen(false);
                        onNavigatePublic('marketplace');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#202B27] hover:bg-[#F8F7F0] flex items-center gap-2 cursor-pointer"
                    >
                      <Store className="w-3.5 h-3.5 text-[#51635B]" />
                      <span>Public Marketplace</span>
                    </button>

                    <div className="border-t border-[#E6ECE3] mt-1 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAccountDropdownOpen(false);
                          onLogout();
                        }}
                        className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] flex items-center gap-2 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">{children}</main>

        {/* Consistent Workplace Footer */}
        <footer className="border-t border-[#DCE2D8] bg-white px-4 sm:px-6 lg:px-8 py-4 text-xs text-[#51635B] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 print:hidden">
          <span>
            © {new Date().getFullYear()} AgriBridge Liberia · National Agricultural Supply Chain
            Network
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onNavigatePublic('marketplace')}
              className="hover:text-[#123B2A] cursor-pointer"
            >
              Marketplace
            </button>
            <button
              type="button"
              onClick={() => onNavigatePublic('market_prices')}
              className="hover:text-[#123B2A] cursor-pointer"
            >
              Market Prices
            </button>
            <button
              type="button"
              onClick={() => onNavigatePublic('privacy')}
              className="hover:text-[#123B2A] cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigatePublic('terms')}
              className="hover:text-[#123B2A] cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => onNavigatePublic('contact')}
              className="hover:text-[#123B2A] cursor-pointer"
            >
              Support
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
