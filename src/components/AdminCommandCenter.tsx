import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Eye,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  getRoleMeta,
  MARKET_PRICE_CATEGORIES,
  PLATFORM_ROLES,
  type RoleCode,
} from '../shared/liberiaData.ts';
import type {
  AdminDashboardSummary,
  ApprovalRequestItem,
  AuditLogItem,
  ContactEnquiryItem,
  CountyBreakdownItem,
  CountyItem,
  MarketPriceObservationItem,
  OperationalRecordsSnapshot,
  RoleBreakdownItem,
  TeamMemberItem,
  UserProfile,
} from '../types/agribridge.ts';
import { LeadershipTeamManager } from './LeadershipTeamManager.tsx';
import { AdminFinancialOverviewPanel } from './transactions/AdminFinancialOverviewPanel.tsx';
import { UserAvatar } from './UserAvatar.tsx';

interface AdminCommandCenterProps {
  currentUser: UserProfile;
  counties: CountyItem[];
  summary: AdminDashboardSummary | null;
  roleBreakdown: RoleBreakdownItem[];
  countyBreakdown: CountyBreakdownItem[];
  operationalRecords: OperationalRecordsSnapshot | null;
  users: UserProfile[];
  approvals: ApprovalRequestItem[];
  auditLogs: AuditLogItem[];
  activeSection?: string;
  externalSearchQuery?: string;
  onSelectSection?: (sectionId: string) => void;
  onRefresh: () => Promise<void>;
  onFeedback: (type: 'success' | 'error', text: string) => void;
}

type ConfirmDecisionAction =
  | {
      kind: 'approval';
      reqItem: ApprovalRequestItem;
      decision: 'approved' | 'rejected';
    }
  | {
      kind: 'user_status';
      target: UserProfile;
      payload: { isActive?: boolean; approvalDecision?: 'approved' | 'rejected' };
      title: string;
      description: string;
      tone: 'primary' | 'danger';
    };

const ROLE_SECTION_MAP: Record<string, RoleCode> = {
  farmers: 'farmer',
  buyers: 'buyer',
  transporters: 'transporter',
  cooperatives: 'cooperative',
  suppliers: 'supplier',
  extension_officers: 'extension_officer',
  warehouses: 'warehouse_operator',
};

export function AdminCommandCenter({
  currentUser,
  counties,
  summary,
  roleBreakdown,
  countyBreakdown,
  operationalRecords,
  users,
  approvals,
  auditLogs,
  activeSection,
  externalSearchQuery = '',
  onSelectSection,
  onRefresh,
  onFeedback,
}: AdminCommandCenterProps) {
  const [internalTab, setInternalTab] = useState<
    | 'overview'
    | 'approvals'
    | 'users'
    | 'provision_staff'
    | 'operations'
    | 'financials'
    | 'market_prices'
    | 'counties'
    | 'organization'
    | 'audit'
  >('overview');

  const [enquiries, setEnquiries] = useState<ContactEnquiryItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberItem[]>([]);
  const [marketPrices, setMarketPrices] = useState<MarketPriceObservationItem[]>([]);

  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'approved' | 'rejected' | 'suspended'
  >('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [countyFilter, setCountyFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Inspection & Confirmation modals
  const [inspectingApproval, setInspectingApproval] = useState<ApprovalRequestItem | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmDecisionAction | null>(null);
  const [confirmReason, setConfirmReason] = useState('');

  // Provision Staff Account (Super Admin)
  const [staffRoleCode, setStaffRoleCode] = useState<
    'county_admin' | 'extension_officer' | 'warehouse_operator'
  >('county_admin');
  const [caFullName, setCaFullName] = useState('');
  const [caEmail, setCaEmail] = useState('');
  const [caPhone, setCaPhone] = useState('');
  const [caPassword, setCaPassword] = useState('');
  const [caCountyId, setCaCountyId] = useState<string>(() => counties[0]?.id ?? '');
  const [caOrganization, setCaOrganization] = useState('');
  const [provisioning, setProvisioning] = useState(false);

  // Market Price Management state
  const [priceProduct, setPriceProduct] = useState('');
  const [priceCategory, setPriceCategory] = useState('rice');
  const [priceCountyId, setPriceCountyId] = useState(counties[0]?.id ?? '');
  const [priceMarket, setPriceMarket] = useState('');
  const [priceValue, setPriceValue] = useState('2.50');
  const [priceUnit, setPriceUnit] = useState('kg');
  const [priceCurrency, setPriceCurrency] = useState<'USD' | 'LRD'>('USD');
  const [submittingPrice, setSubmittingPrice] = useState(false);

  const isSuperAdmin = currentUser.roleCode === 'super_admin';

  // Sync sidebar section -> active panel & role filter
  useEffect(() => {
    if (!activeSection) return;
    if (activeSection === 'dashboard') {
      setInternalTab('overview');
    } else if (activeSection === 'approvals') {
      setInternalTab('approvals');
    } else if (activeSection === 'users') {
      setRoleFilter('all');
      setInternalTab('users');
    } else if (activeSection === 'farmers_coops') {
      setRoleFilter('farmers_coops');
      setInternalTab('users');
    } else if (ROLE_SECTION_MAP[activeSection]) {
      setRoleFilter(ROLE_SECTION_MAP[activeSection]);
      setInternalTab('users');
    } else if (activeSection === 'provision_staff') {
      setInternalTab('provision_staff');
    } else if (
      ['listings', 'orders', 'transport', 'orders_transport', 'advisories'].includes(activeSection)
    ) {
      setInternalTab('operations');
    } else if (activeSection === 'financials') {
      setInternalTab('financials');
    } else if (activeSection === 'market_prices') {
      setInternalTab('market_prices');
    } else if (activeSection === 'counties' || activeSection === 'county_reports') {
      setInternalTab('counties');
    } else if (activeSection === 'organization') {
      setInternalTab('organization');
    } else if (activeSection === 'audit') {
      setInternalTab('audit');
    }
  }, [activeSection]);

  async function loadOrgAndPrices() {
    try {
      const [enqRes, teamRes, pricesRes] = await Promise.all([
        apiFetch<{ enquiries: ContactEnquiryItem[] }>('/api/admin/enquiries'),
        apiFetch<{ members: TeamMemberItem[] }>(isSuperAdmin ? '/api/admin/team' : '/api/team'),
        apiFetch<{ observations: MarketPriceObservationItem[] }>('/api/market-prices'),
      ]);
      setEnquiries(enqRes.enquiries);
      setTeamMembers(teamRes.members);
      setMarketPrices(pricesRes.observations);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    void loadOrgAndPrices();
  }, [currentUser.id]);

  const effectiveSearch = (searchQuery || externalSearchQuery).trim().toLowerCase();

  const pendingApprovals = useMemo(
    () =>
      approvals.filter((a) => {
        if (a.status !== 'pending') return false;
        if (!effectiveSearch) return true;
        return (
          a.applicantName.toLowerCase().includes(effectiveSearch) ||
          a.applicantEmail.toLowerCase().includes(effectiveSearch) ||
          a.countyName.toLowerCase().includes(effectiveSearch)
        );
      }),
    [approvals, effectiveSearch]
  );

  const maxRoleCount = useMemo(
    () => Math.max(1, ...roleBreakdown.map((r) => r.totalCount)),
    [roleBreakdown]
  );

  const activeCounties = useMemo(() => {
    const withData = countyBreakdown.filter(
      (c) => c.userCount > 0 || c.listingCount > 0 || c.isInitialFocus
    );
    return withData.length > 0 ? withData : countyBreakdown.slice(0, 6);
  }, [countyBreakdown]);

  const maxCountyUsers = useMemo(
    () => Math.max(1, ...activeCounties.map((c) => c.userCount)),
    [activeCounties]
  );

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (statusFilter === 'suspended' && u.isActive) return false;
      if (statusFilter === 'pending' && (!u.isActive || u.approvalStatus !== 'pending')) return false;
      if (statusFilter === 'approved' && (!u.isActive || u.approvalStatus !== 'approved')) return false;
      if (statusFilter === 'rejected' && (!u.isActive || u.approvalStatus !== 'rejected')) return false;
      if (roleFilter === 'farmers_coops') {
        if (u.roleCode !== 'farmer' && u.roleCode !== 'cooperative') return false;
      } else if (roleFilter !== 'all' && u.roleCode !== roleFilter) {
        return false;
      }
      if (countyFilter !== 'all' && u.countyId !== countyFilter) return false;
      if (!effectiveSearch) return true;
      return (
        u.fullName.toLowerCase().includes(effectiveSearch) ||
        u.email.toLowerCase().includes(effectiveSearch) ||
        (u.countyName ?? '').toLowerCase().includes(effectiveSearch) ||
        (u.districtName ?? '').toLowerCase().includes(effectiveSearch)
      );
    });
  }, [users, statusFilter, roleFilter, countyFilter, effectiveSearch]);

  async function handleApprovalDecision(
    approvalId: string,
    decision: 'approved' | 'rejected',
    name: string,
    note?: string
  ) {
    setBusyId(approvalId);
    try {
      await apiFetch(`/api/admin/approvals/${approvalId}/decision`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          reviewNotes: (note ?? reviewNotesMap[approvalId] ?? '').trim(),
        }),
      });
      onFeedback(
        'success',
        decision === 'approved' ? `Approved ${name}.` : `Rejected verification for ${name}.`
      );
      setInspectingApproval(null);
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to process decision.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleUserUpdate(
    target: UserProfile,
    payload: {
      isActive?: boolean;
      approvalDecision?: 'approved' | 'rejected';
      roleCode?: RoleCode;
      countyId?: string;
    },
    successMsg: string
  ) {
    setBusyId(target.id);
    try {
      await apiFetch(`/api/admin/users/${target.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      onFeedback('success', successMsg);
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to update user.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleExecuteConfirmedAction(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmAction) return;
    if (confirmAction.kind === 'approval') {
      await handleApprovalDecision(
        confirmAction.reqItem.id,
        confirmAction.decision,
        confirmAction.reqItem.applicantName,
        confirmReason || reviewNotesMap[confirmAction.reqItem.id]
      );
    } else {
      await handleUserUpdate(
        confirmAction.target,
        confirmAction.payload,
        `${confirmAction.title}: ${confirmAction.target.fullName}`
      );
    }
    setConfirmAction(null);
    setConfirmReason('');
  }

  async function handleProvisionStaff(e: React.FormEvent) {
    e.preventDefault();
    const targetCountyId = caCountyId || counties[0]?.id || '';
    if (!targetCountyId) {
      onFeedback('error', 'Select an assigned county for the staff account.');
      return;
    }
    setProvisioning(true);
    try {
      await apiFetch('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({
          fullName: caFullName,
          email: caEmail,
          phone: caPhone,
          password: caPassword,
          roleCode: staffRoleCode,
          countyId: targetCountyId,
          organizationName: caOrganization,
        }),
      });
      const assignedCountyName =
        counties.find((c) => c.id === targetCountyId)?.name ?? 'Selected County';
      onFeedback(
        'success',
        `Provisioned ${getRoleMeta(staffRoleCode).name} (${caFullName}) for ${assignedCountyName}.`
      );
      setCaFullName('');
      setCaEmail('');
      setCaPhone('');
      setCaPassword('');
      setCaOrganization('');
      await onRefresh();
    } catch (err: unknown) {
      onFeedback(
        'error',
        err instanceof Error ? err.message : 'Unable to provision staff account.'
      );
    } finally {
      setProvisioning(false);
    }
  }

  const [moderatingItem, setModeratingItem] = useState<
    | { kind: 'listing'; id: string; title: string; action: 'suspend' | 'archive' | 'reactivate' }
    | {
        kind: 'order';
        id: string;
        title: string;
        action: 'cancel' | 'resolve_dispute' | 'reassign_status';
        nextStatus?: string;
      }
    | {
        kind: 'transport';
        id: string;
        title: string;
        action: 'release_stalled' | 'cancel' | 'mark_delivered';
      }
    | null
  >(null);
  const [moderationReason, setModerationReason] = useState('');
  const [moderationNextStatus, setModerationNextStatus] = useState('completed');
  const [submittingModeration, setSubmittingModeration] = useState(false);

  async function handleSubmitModeration(e: React.FormEvent) {
    e.preventDefault();
    if (!moderatingItem) return;
    setSubmittingModeration(true);
    try {
      if (moderatingItem.kind === 'listing') {
        await apiFetch(`/api/admin/moderation/listings/${moderatingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            action: moderatingItem.action,
            reason: moderationReason,
          }),
        });
      } else if (moderatingItem.kind === 'order') {
        await apiFetch(`/api/admin/moderation/orders/${moderatingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            action: moderatingItem.action,
            nextStatus:
              moderatingItem.action === 'cancel' ? 'cancelled' : moderationNextStatus,
            reason: moderationReason,
          }),
        });
      } else {
        await apiFetch(`/api/admin/moderation/transport-jobs/${moderatingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            action: moderatingItem.action,
            reason: moderationReason,
          }),
        });
      }
      onFeedback('success', `Moderation action applied to ${moderatingItem.title}.`);
      setModeratingItem(null);
      setModerationReason('');
      await onRefresh();
    } catch (err: unknown) {
      onFeedback('error', err instanceof Error ? err.message : 'Unable to moderate record.');
    } finally {
      setSubmittingModeration(false);
    }
  }

  const showTopTabs = !activeSection;
  const showOperationsScopeNotice =
    !activeSection ||
    ['listings', 'orders', 'transport', 'orders_transport', 'advisories'].includes(activeSection);

  return (
    <section className="space-y-6">
      {showTopTabs && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#16834B]">
              {isSuperAdmin ? 'National Super Admin Command Center' : 'County Governance Console'}
            </p>
            <h2 className="text-xl font-bold text-[#123B2A] mt-0.5">
              Users, Approvals &amp; Live Neon Metrics
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F8F7F0] border border-[#DCE2D8] rounded-lg">
            {(
              [
                { id: 'overview', label: 'Dashboard' },
                { id: 'approvals', label: `Approvals (${pendingApprovals.length})` },
                { id: 'users', label: `Users (${users.length})` },
                { id: 'operations', label: 'Operations' },
                { id: 'organization', label: `Enquiries (${enquiries.length})` },
                { id: 'audit', label: 'Audit Trail' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setInternalTab(t.id)}
                className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  internalTab === t.id ? 'bg-[#123B2A] text-white' : 'text-[#51635B]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Live Neon KPI Strip */}
      {internalTab === 'financials' && isSuperAdmin && (
        <AdminFinancialOverviewPanel onRefreshGovernance={onRefresh} onFeedback={onFeedback} />
      )}

      {internalTab === 'overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
            <p className="text-xs text-[#51635B]">Registered Users</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#123B2A] mt-1">
              {summary?.totalUsers ?? users.length}
            </p>
            <p className="text-xs text-[#51635B] mt-1">
              {summary?.totalFarms ?? 0} farms · {summary?.totalCooperatives ?? 0} co-ops
            </p>
          </div>

          <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
            <p className="text-xs text-[#51635B]">Pending Approvals</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#D97706] mt-1">
              {summary?.pendingApprovals ?? pendingApprovals.length}
            </p>
            <p className="text-xs text-[#51635B] mt-1">Awaiting verification</p>
          </div>

          <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
            <p className="text-xs text-[#51635B]">Approved Active</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#16834B] mt-1">
              {summary?.approvedUsers ?? 0}
            </p>
            <p className="text-xs text-[#51635B] mt-1">
              {summary?.activeListings ?? 0} active lots · {summary?.totalOrders ?? 0} orders
            </p>
          </div>

          <div className="bg-white border border-[#DCE2D8] rounded-xl p-5">
            <p className="text-xs text-[#51635B]">Suspended / Rejected</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#991B1B] mt-1">
              {summary?.suspendedUsers ?? 0} / {summary?.rejectedUsers ?? 0}
            </p>
            <p className="text-xs text-[#51635B] mt-1">
              {summary?.totalAuditEvents ?? auditLogs.length} logged audit events
            </p>
          </div>
        </div>
      )}

      {/* OVERVIEW: 9-Role Live Chart + County Distribution */}
      {internalTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#123B2A]">
                    All 9 Platform Roles (Live Neon Counts)
                  </h3>
                  <p className="text-xs text-[#51635B]">
                    Exact user totals, approved, pending, and suspended per role
                  </p>
                </div>
                <ShieldCheck className="w-5 h-5 text-[#16834B]" />
              </div>

              {roleBreakdown.length === 0 ? (
                <p className="text-sm text-[#51635B]">No role statistics available.</p>
              ) : (
                <div className="space-y-3">
                  {roleBreakdown.map((r) => {
                    const pct = Math.round((r.totalCount / maxRoleCount) * 100);
                    return (
                      <div key={r.code} className="space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-semibold text-[#123B2A]">{r.name}</span>
                          <span className="font-mono tabular-nums text-[#51635B] text-right">
                            {r.totalCount} total · {r.approvedCount} approved · {r.pendingCount}{' '}
                            pending
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F8F7F0] border border-[#DCE2D8] overflow-hidden">
                          <div
                            className="h-full bg-[#16834B] transition-all"
                            style={{ width: `${r.totalCount === 0 ? 0 : Math.max(6, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
              <div>
                <h3 className="text-base font-bold text-[#123B2A]">
                  County Activity Distribution
                </h3>
                <p className="text-xs text-[#51635B]">
                  Registered accounts and active harvest lots across Liberian counties
                </p>
              </div>

              {users.length === 0 ? (
                <div className="p-6 rounded-lg border border-dashed border-[#DCE2D8] text-center space-y-1">
                  <p className="text-sm font-semibold text-[#123B2A]">
                    No user registrations across counties yet
                  </p>
                  <p className="text-xs text-[#51635B]">
                    Real counts appear automatically as users register in Nimba, Bong, and other
                    counties.
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                  {activeCounties.map((c) => {
                    const pct = Math.round((c.userCount / maxCountyUsers) * 100);
                    return (
                      <div key={c.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="font-semibold text-[#123B2A]">
                            {c.name} {c.isInitialFocus ? '(Launch County)' : ''}
                          </span>
                          <span className="font-mono tabular-nums text-[#51635B]">
                            {c.userCount} users · {c.listingCount} lots
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[#F8F7F0] border border-[#DCE2D8] overflow-hidden">
                          <div
                            className="h-full bg-[#123B2A] transition-all"
                            style={{ width: `${c.userCount === 0 ? 0 : Math.max(6, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {pendingApprovals.length > 0 && onSelectSection && (
            <div className="bg-white border border-[#DCE2D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#123B2A]">
                  {pendingApprovals.length} Account Verification Request(s) Pending Review
                </h3>
                <p className="text-xs text-[#51635B]">
                  Inspect applicant credentials, farm details, and county assignment before granting
                  workspace access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSelectSection('approvals')}
                className="px-4 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] whitespace-nowrap cursor-pointer"
              >
                Open Pending Approvals
              </button>
            </div>
          )}
        </div>
      )}

      {/* APPROVALS QUEUE */}
      {internalTab === 'approvals' && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#123B2A]">
              Pending Verification Queue ({pendingApprovals.length})
            </h3>
            <p className="text-xs text-[#51635B] mt-0.5">
              Inspect full registration details, profile photo, county, and district before
              approving or declining workspace access.
            </p>
          </div>

          {pendingApprovals.length === 0 ? (
            <div className="p-8 rounded-lg border border-dashed border-[#DCE2D8] text-center space-y-1">
              <p className="text-sm font-semibold text-[#123B2A]">
                All verification requests are cleared
              </p>
              <p className="text-xs text-[#51635B]">
                New Farmer, Buyer, Transporter, Cooperative, and Supplier registrations appear here
                automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DCE2D8]">
              {pendingApprovals.map((reqItem) => (
                <div
                  key={reqItem.id}
                  className="py-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <UserAvatar
                      name={reqItem.applicantName}
                      avatarUrl={reqItem.applicantAvatarUrl}
                      size="md"
                    />
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#123B2A]">
                        {reqItem.applicantName} · {getRoleMeta(reqItem.requestedRoleCode).name}
                      </p>
                      <p className="text-xs text-[#51635B]">
                        {reqItem.applicantEmail}
                        {reqItem.applicantPhone ? ` · ${reqItem.applicantPhone}` : ''}
                      </p>
                      <p className="text-xs text-[#51635B]">
                        County:{' '}
                        <span className="font-medium text-[#123B2A]">{reqItem.countyName}</span>
                        {reqItem.applicantDistrictName
                          ? ` · District: ${reqItem.applicantDistrictName}`
                          : ''}
                        {reqItem.applicantCommunityName
                          ? ` · Locality: ${reqItem.applicantCommunityName}`
                          : ''}
                        {reqItem.applicantOrg ? ` · Org: ${reqItem.applicantOrg}` : ''}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-[#51635B]">
                        Submitted {new Date(reqItem.submittedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="Review note (optional)"
                      value={reviewNotesMap[reqItem.id] ?? ''}
                      onChange={(e) =>
                        setReviewNotesMap((prev) => ({
                          ...prev,
                          [reqItem.id]: e.target.value,
                        }))
                      }
                      className="px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0] min-w-[180px]"
                    />
                    <button
                      type="button"
                      onClick={() => setInspectingApproval(reqItem)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE2D8] text-[#123B2A] text-xs font-semibold hover:bg-[#F8F7F0] whitespace-nowrap cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Details</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reqItem.id}
                      onClick={() => {
                        setConfirmReason(reviewNotesMap[reqItem.id] ?? '');
                        setConfirmAction({
                          kind: 'approval',
                          reqItem,
                          decision: 'approved',
                        });
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === reqItem.id}
                      onClick={() => {
                        setConfirmReason(reviewNotesMap[reqItem.id] ?? '');
                        setConfirmAction({
                          kind: 'approval',
                          reqItem,
                          decision: 'rejected',
                        });
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#E5D3D0] text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* PROVISION INTERNAL STAFF (SUPER ADMIN ONLY) */}
      {internalTab === 'provision_staff' && isSuperAdmin && (
        <form
          onSubmit={handleProvisionStaff}
          className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-5 max-w-4xl"
        >
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.08em] text-[#16834B]">
              Super Admin Provisioning
            </p>
            <h3 className="text-lg font-bold text-[#123B2A] mt-0.5">
              Create Internal Role Accounts (County Admin, Extension Officer, Warehouse Operator)
            </h3>
            <p className="text-xs text-[#51635B] mt-1">
              These institutional roles cannot self-register publicly. Accounts created here are
              immediately active, assigned to an explicit Liberian county, and logged to{' '}
              <code>audit_logs</code>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                Institutional Role
              </label>
              <select
                value={staffRoleCode}
                onChange={(e) =>
                  setStaffRoleCode(
                    e.target.value as 'county_admin' | 'extension_officer' | 'warehouse_operator'
                  )
                }
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
              >
                <option value="county_admin">County Administrator</option>
                <option value="extension_officer">Extension Officer</option>
                <option value="warehouse_operator">Warehouse / Storage Operator</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                Assigned County
              </label>
              <select
                required
                value={caCountyId || counties[0]?.id || ''}
                onChange={(e) => setCaCountyId(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8] bg-white"
              >
                {counties.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} County
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                placeholder="Official Full Name"
                value={caFullName}
                onChange={(e) => setCaFullName(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                Official Email
              </label>
              <input
                type="email"
                required
                placeholder="staff@agribridge.lr"
                value={caEmail}
                onChange={(e) => setCaEmail(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                Phone (+231)
              </label>
              <input
                type="tel"
                placeholder="+231..."
                value={caPhone}
                onChange={(e) => setCaPhone(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                Initial Password (8+ chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                placeholder="Minimum 8 characters"
                value={caPassword}
                onChange={(e) => setCaPassword(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                Office / Facility Assignment (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Gbarnga Regional Extension Desk or Sanniquellie Grain Depot"
                value={caOrganization}
                onChange={(e) => setCaOrganization(e.target.value)}
                className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={provisioning}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>
                {provisioning
                  ? 'Provisioning Account...'
                  : `Create ${getRoleMeta(staffRoleCode).shortLabel} Account`}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* ALL REGISTERED USERS MANAGEMENT */}
      {internalTab === 'users' && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-lg font-bold text-[#123B2A]">
                {roleFilter !== 'all' && roleFilter !== 'farmers_coops'
                  ? `${getRoleMeta(roleFilter).name} Accounts (${filteredUsers.length})`
                  : roleFilter === 'farmers_coops'
                    ? `Farmers & Cooperatives (${filteredUsers.length})`
                    : `Registered Accounts (${filteredUsers.length})`}
              </h3>
              {isSuperAdmin && onSelectSection && (
                <button
                  type="button"
                  onClick={() => onSelectSection('provision_staff')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Provision Staff</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#51635B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  placeholder="Search name, email, county..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'all' | 'pending' | 'approved' | 'rejected' | 'suspended'
                  )
                }
                className="px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="suspended">Suspended</option>
              </select>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
              >
                <option value="all">All 9 Roles</option>
                <option value="farmers_coops">Farmers &amp; Cooperatives</option>
                {PLATFORM_ROLES.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </select>

              {isSuperAdmin && (
                <select
                  value={countyFilter}
                  onChange={(e) => setCountyFilter(e.target.value)}
                  className="px-3 py-2 text-xs rounded-lg border border-[#DCE2D8] bg-[#F8F7F0]"
                >
                  <option value="all">All 15 Counties</option>
                  {counties.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {filteredUsers.length === 0 ? (
            <div className="p-8 rounded-lg border border-dashed border-[#DCE2D8] text-center space-y-1">
              <p className="text-sm font-semibold text-[#123B2A]">No matching accounts found</p>
              <p className="text-xs text-[#51635B]">
                Adjust your status, role, or search filters to view registered users.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-[#DCE2D8] text-xs text-[#51635B]">
                    <th className="py-2.5 pr-4">User &amp; Contact</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">County &amp; District</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE2D8]">
                  {filteredUsers.map((member) => {
                    const isSelf = member.id === currentUser.id;
                    const statusLabel = !member.isActive
                      ? 'Suspended'
                      : member.approvalStatus === 'approved'
                        ? 'Approved'
                        : member.approvalStatus === 'rejected'
                          ? 'Rejected'
                          : 'Pending Approval';

                    return (
                      <tr key={member.id}>
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              name={member.fullName}
                              avatarUrl={member.avatarUrl}
                              size="sm"
                            />
                            <div>
                              <p className="font-semibold text-[#123B2A]">{member.fullName}</p>
                              <p className="text-xs text-[#51635B]">
                                {member.email}
                                {member.phone ? ` · ${member.phone}` : ''}
                              </p>
                              {member.organizationName && (
                                <p className="text-[11px] text-[#51635B]">
                                  {member.organizationName}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 pr-4 text-xs">
                          {isSuperAdmin && !isSelf ? (
                            <select
                              aria-label={`Role for ${member.fullName}`}
                              disabled={busyId === member.id}
                              value={member.roleCode}
                              onChange={(e) =>
                                void handleUserUpdate(
                                  member,
                                  { roleCode: e.target.value as RoleCode },
                                  `Updated role for ${member.fullName}.`
                                )
                              }
                              className="px-2.5 py-1.5 rounded border border-[#DCE2D8] bg-[#F8F7F0]"
                            >
                              {PLATFORM_ROLES.map((r) => (
                                <option key={r.code} value={r.code}>
                                  {r.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            getRoleMeta(member.roleCode).name
                          )}
                        </td>

                        <td className="py-3.5 pr-4 text-xs text-[#51635B]">
                          {isSuperAdmin && !isSelf ? (
                            <div className="space-y-1">
                              <select
                                aria-label={`County for ${member.fullName}`}
                                disabled={busyId === member.id}
                                value={member.countyId ?? ''}
                                onChange={(e) => {
                                  if (!e.target.value) return;
                                  void handleUserUpdate(
                                    member,
                                    { countyId: e.target.value },
                                    `Updated county assignment for ${member.fullName}.`
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded border border-[#DCE2D8] bg-[#F8F7F0] text-[#123B2A]"
                              >
                                <option value="">Unassigned</option>
                                {counties.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                              {(member.districtName || member.communityName) && (
                                <p className="text-[11px]">
                                  {[member.districtName, member.communityName]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </div>
                          ) : (
                            <>
                              <p className="font-medium text-[#123B2A]">
                                {member.countyName || 'Unassigned'}
                              </p>
                              {(member.districtName || member.communityName) && (
                                <p className="text-[11px]">
                                  {[member.districtName, member.communityName]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              )}
                            </>
                          )}
                        </td>

                        <td className="py-3.5 pr-4 text-xs font-semibold">
                          <span
                            className={
                              !member.isActive || member.approvalStatus === 'rejected'
                                ? 'text-[#991B1B]'
                                : member.approvalStatus === 'approved'
                                  ? 'text-[#16834B]'
                                  : 'text-[#D97706]'
                            }
                          >
                            {statusLabel}
                          </span>
                        </td>

                        <td className="py-3.5 text-right">
                          {!isSelf && isSuperAdmin && (
                            <div className="inline-flex items-center justify-end gap-2">
                              {member.approvalStatus !== 'approved' && (
                                <button
                                  type="button"
                                  disabled={busyId === member.id}
                                  onClick={() =>
                                    setConfirmAction({
                                      kind: 'user_status',
                                      target: member,
                                      payload: { approvalDecision: 'approved' },
                                      title: 'Approve Account Access',
                                      description: `Grant verified workspace access to ${member.fullName}?`,
                                      tone: 'primary',
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
                                >
                                  Approve
                                </button>
                              )}
                              {member.approvalStatus === 'pending' && (
                                <button
                                  type="button"
                                  disabled={busyId === member.id}
                                  onClick={() =>
                                    setConfirmAction({
                                      kind: 'user_status',
                                      target: member,
                                      payload: { approvalDecision: 'rejected' },
                                      title: 'Reject Account Access',
                                      description: `Decline verification request for ${member.fullName}?`,
                                      tone: 'danger',
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded border border-[#E5D3D0] text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                                >
                                  Reject
                                </button>
                              )}
                              {member.isActive ? (
                                <button
                                  type="button"
                                  disabled={busyId === member.id}
                                  onClick={() =>
                                    setConfirmAction({
                                      kind: 'user_status',
                                      target: member,
                                      payload: { isActive: false },
                                      title: 'Suspend User Account',
                                      description: `Suspend ${member.fullName}? They will lose workspace access immediately until reinstated.`,
                                      tone: 'danger',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#E5D3D0] text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                                >
                                  <UserX className="w-3.5 h-3.5" />
                                  <span>Suspend</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === member.id}
                                  onClick={() =>
                                    setConfirmAction({
                                      kind: 'user_status',
                                      target: member,
                                      payload: { isActive: true },
                                      title: 'Reinstate User Account',
                                      description: `Restore active access for ${member.fullName}?`,
                                      tone: 'primary',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#1A4B37] cursor-pointer"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Reinstate</span>
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* OPERATIONAL RECORDS OVERSIGHT & MODERATION */}
      {internalTab === 'operations' && (
        <div className="space-y-6">
          {showOperationsScopeNotice && (
            <div className="px-4 py-3 rounded-xl border border-[#DCE2D8] bg-white text-xs text-[#51635B] flex flex-wrap items-center justify-between gap-2">
              <span>
                {isSuperAdmin
                  ? 'National Moderation Scope: Suspend, archive, reactivate, resolve disputes, or release stalled freight across all 15 counties.'
                  : `County Moderation Scope (${currentUser.countyName || 'Assigned County'}): View and moderate operational records strictly within your assigned county.`}
              </span>
              <span className="font-mono text-[#123B2A]">All actions logged to audit_logs</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {(!activeSection || activeSection === 'listings') && (
              <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3 lg:col-span-2">
                <h3 className="text-base font-bold text-[#123B2A]">
                  Produce Listings ({operationalRecords?.listings.length ?? 0})
                </h3>
                {!operationalRecords || operationalRecords.listings.length === 0 ? (
                  <p className="text-xs text-[#51635B]">No produce listings published yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCE2D8]">
                    {operationalRecords.listings.map((l) => (
                      <div key={l.id} className="py-3 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar name={l.sellerName} avatarUrl={l.sellerAvatarUrl} size="xs" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#123B2A] truncate">
                                {l.cropName} ({l.countyName})
                              </p>
                              <p className="text-[11px] text-[#51635B] truncate">
                                {l.sellerName} · {l.quantity} {l.unit} · Status:{' '}
                                <span className="font-semibold text-[#123B2A]">{l.status}</span>
                              </p>
                              {l.moderationReason && (
                                <p className="text-[11px] text-[#991B1B]">
                                  Note: {l.moderationReason}
                                </p>
                              )}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#16834B] shrink-0">
                            ${Number(l.pricePerUnit).toFixed(2)}/{l.unit}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pl-9">
                          {l.status !== 'suspended' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModerationReason('');
                                setModeratingItem({
                                  kind: 'listing',
                                  id: l.id,
                                  title: l.cropName,
                                  action: 'suspend',
                                });
                              }}
                              className="px-2.5 py-1 rounded border border-[#E5D3D0] text-[#991B1B] text-[11px] font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Suspend
                            </button>
                          )}
                          {l.status !== 'archived' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModerationReason('');
                                setModeratingItem({
                                  kind: 'listing',
                                  id: l.id,
                                  title: l.cropName,
                                  action: 'archive',
                                });
                              }}
                              className="px-2.5 py-1 rounded border border-[#DCE2D8] text-[#51635B] text-[11px] font-semibold hover:bg-[#F8F7F0] cursor-pointer"
                            >
                              Archive
                            </button>
                          )}
                          {l.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModerationReason('');
                                setModeratingItem({
                                  kind: 'listing',
                                  id: l.id,
                                  title: l.cropName,
                                  action: 'reactivate',
                                });
                              }}
                              className="px-2.5 py-1 rounded bg-[#16834B] text-white text-[11px] font-semibold hover:bg-[#12683B] cursor-pointer"
                            >
                              Reactivate
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(!activeSection || activeSection === 'orders' || activeSection === 'orders_transport') && (
              <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3">
                <h3 className="text-base font-bold text-[#123B2A]">
                  Trade Orders ({operationalRecords?.orders.length ?? 0})
                </h3>
                {!operationalRecords || operationalRecords.orders.length === 0 ? (
                  <p className="text-xs text-[#51635B]">No trade orders recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCE2D8]">
                    {operationalRecords.orders.map((o) => (
                      <div key={o.id} className="py-3 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar name={o.buyerName} avatarUrl={o.buyerAvatarUrl} size="xs" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#123B2A] truncate">
                                {o.orderCode} · {o.productName}
                              </p>
                              <p className="text-[11px] text-[#51635B] truncate">
                                {o.buyerName} → {o.sellerName} ·{' '}
                                <span className="font-semibold text-[#123B2A]">{o.orderStatus}</span>
                              </p>
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#16834B] shrink-0">
                            ${Number(o.totalValue).toFixed(2)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pl-9">
                          <button
                            type="button"
                            onClick={() => {
                              setModerationReason('');
                              setModerationNextStatus('completed');
                              setModeratingItem({
                                kind: 'order',
                                id: o.id,
                                title: o.orderCode,
                                action: 'resolve_dispute',
                              });
                            }}
                            className="px-2.5 py-1 rounded bg-[#123B2A] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Resolve Dispute
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setModerationReason('');
                              setModerationNextStatus('preparing');
                              setModeratingItem({
                                kind: 'order',
                                id: o.id,
                                title: o.orderCode,
                                action: 'reassign_status',
                              });
                            }}
                            className="px-2.5 py-1 rounded border border-[#DCE2D8] text-[#123B2A] text-[11px] font-semibold cursor-pointer"
                          >
                            Reassign Status
                          </button>
                          {o.orderStatus !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModerationReason('');
                                setModeratingItem({
                                  kind: 'order',
                                  id: o.id,
                                  title: o.orderCode,
                                  action: 'cancel',
                                });
                              }}
                              className="px-2.5 py-1 rounded border border-[#E5D3D0] text-[#991B1B] text-[11px] font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Cancel Order
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(!activeSection || activeSection === 'transport' || activeSection === 'orders_transport') && (
              <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3">
                <h3 className="text-base font-bold text-[#123B2A]">
                  Transport Dispatch Jobs ({operationalRecords?.transportJobs.length ?? 0})
                </h3>
                {!operationalRecords || operationalRecords.transportJobs.length === 0 ? (
                  <p className="text-xs text-[#51635B]">No freight jobs posted yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCE2D8]">
                    {operationalRecords.transportJobs.map((j) => (
                      <div key={j.id} className="py-3 space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <UserAvatar
                              name={j.requesterName}
                              avatarUrl={j.requesterAvatarUrl}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#123B2A] truncate">
                                {j.pickupLocation} → {j.destination}
                              </p>
                              <p className="text-[11px] text-[#51635B] truncate">
                                {j.produceType} ·{' '}
                                {j.transporterName ? `Driver: ${j.transporterName} · ` : 'Unclaimed · '}
                                <span className="font-semibold text-[#123B2A]">{j.status}</span>
                              </p>
                            </div>
                          </div>
                          <span className="font-mono tabular-nums text-xs font-semibold text-[#16834B] shrink-0">
                            ${Number(j.quotedFee).toFixed(2)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pl-9">
                          {(j.status === 'claimed' || j.status === 'in_transit') && (
                            <button
                              type="button"
                              onClick={() => {
                                setModerationReason('');
                                setModeratingItem({
                                  kind: 'transport',
                                  id: j.id,
                                  title: `${j.pickupLocation} → ${j.destination}`,
                                  action: 'release_stalled',
                                });
                              }}
                              className="px-2.5 py-1 rounded border border-[#DCE2D8] text-[#123B2A] text-[11px] font-semibold cursor-pointer"
                            >
                              Release Stalled
                            </button>
                          )}
                          {j.status !== 'delivered' && j.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModerationReason('');
                                setModeratingItem({
                                  kind: 'transport',
                                  id: j.id,
                                  title: `${j.pickupLocation} → ${j.destination}`,
                                  action: 'mark_delivered',
                                });
                              }}
                              className="px-2.5 py-1 rounded bg-[#16834B] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Mark Delivered
                            </button>
                          )}
                          {j.status !== 'cancelled' && j.status !== 'delivered' && (
                            <button
                              type="button"
                              onClick={() => {
                                setModerationReason('');
                                setModeratingItem({
                                  kind: 'transport',
                                  id: j.id,
                                  title: `${j.pickupLocation} → ${j.destination}`,
                                  action: 'cancel',
                                });
                              }}
                              className="px-2.5 py-1 rounded border border-[#E5D3D0] text-[#991B1B] text-[11px] font-semibold hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Cancel Run
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(!activeSection || activeSection === 'advisories') && (
              <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-3 lg:col-span-2">
                <h3 className="text-base font-bold text-[#123B2A]">
                  County Extension Advisories ({operationalRecords?.advisories.length ?? 0})
                </h3>
                {!operationalRecords || operationalRecords.advisories.length === 0 ? (
                  <p className="text-xs text-[#51635B]">No advisories published yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCE2D8]">
                    {operationalRecords.advisories.map((a) => (
                      <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar name={a.authorName} avatarUrl={a.authorAvatarUrl} size="xs" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#123B2A] truncate">
                              {a.subjectName} ({a.countyName})
                            </p>
                            <p className="text-[11px] text-[#51635B] truncate">
                              {a.authorName} · {a.severity}
                            </p>
                          </div>
                        </div>
                        <span className="text-[11px] font-mono text-[#51635B] shrink-0">
                          {a.recordedDate}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MARKET PRICE MANAGEMENT */}
      {internalTab === 'market_prices' && (
        <div className="space-y-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmittingPrice(true);
              try {
                await apiFetch('/api/market-prices', {
                  method: 'POST',
                  body: JSON.stringify({
                    productName: priceProduct,
                    categorySlug: priceCategory,
                    countyId: priceCountyId || counties[0]?.id,
                    marketLocation: priceMarket,
                    pricePerUnit: Number(priceValue),
                    unit: priceUnit,
                    currency: priceCurrency,
                  }),
                });
                onFeedback('success', `Published verified market price for ${priceProduct}.`);
                setPriceProduct('');
                setPriceMarket('');
                await loadOrgAndPrices();
                await onRefresh();
              } catch (err: unknown) {
                onFeedback('error', err instanceof Error ? err.message : 'Unable to add price.');
              } finally {
                setSubmittingPrice(false);
              }
            }}
            className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
          >
            <div>
              <h3 className="text-lg font-bold text-[#123B2A]">
                Publish Verified Market Price Observation
              </h3>
              <p className="text-xs text-[#51635B]">
                Feed the public Market Prices dashboard with verified county market benchmarks.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Commodity (e.g. Parboiled Rice)"
                value={priceProduct}
                onChange={(e) => setPriceProduct(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
              <select
                value={priceCategory}
                onChange={(e) => setPriceCategory(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              >
                {MARKET_PRICE_CATEGORIES.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.label}
                  </option>
                ))}
              </select>
              <select
                value={priceCountyId || counties[0]?.id || ''}
                onChange={(e) => setPriceCountyId(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              >
                {counties.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Market (e.g. Red Light Market)"
                value={priceMarket}
                onChange={(e) => setPriceMarket(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="Price"
                value={priceValue}
                onChange={(e) => setPriceValue(e.target.value)}
                className="px-3 py-2 text-sm font-mono rounded-lg border border-[#DCE2D8]"
              />
              <input
                type="text"
                required
                placeholder="Unit (kg, 50kg bag, gallon)"
                value={priceUnit}
                onChange={(e) => setPriceUnit(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
              <select
                value={priceCurrency}
                onChange={(e) => setPriceCurrency(e.target.value as 'USD' | 'LRD')}
                className="px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              >
                <option value="USD">USD ($)</option>
                <option value="LRD">LRD (L$)</option>
              </select>
              <button
                type="submit"
                disabled={submittingPrice}
                className="px-4 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
              >
                {submittingPrice ? 'Publishing...' : 'Publish Verified Price'}
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4 overflow-x-auto">
            <h3 className="text-base font-bold text-[#123B2A]">
              All Market Price Observations ({marketPrices.length})
            </h3>
            {marketPrices.length === 0 ? (
              <p className="text-sm text-[#51635B]">No market price observations logged yet.</p>
            ) : (
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-[#DCE2D8] text-[#51635B]">
                    <th className="py-2 pr-3">Commodity</th>
                    <th className="py-2 pr-3">County &amp; Market</th>
                    <th className="py-2 pr-3 text-right">Price</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE2D8]">
                  {marketPrices.map((obs) => (
                    <tr key={obs.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#123B2A]">
                        {obs.productName}
                      </td>
                      <td className="py-2.5 pr-3 text-[#51635B]">
                        {obs.countyName} · {obs.marketLocation}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-bold text-[#16834B]">
                        {obs.currency} {Number(obs.pricePerUnit).toFixed(2)}/{obs.unit}
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{obs.verificationStatus}</td>
                      <td className="py-2.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const nextStatus =
                                obs.verificationStatus === 'verified' ? 'submitted' : 'verified';
                              await apiFetch(`/api/market-prices/${obs.id}/verify`, {
                                method: 'PATCH',
                                body: JSON.stringify({ verificationStatus: nextStatus }),
                              });
                              onFeedback('success', `Marked ${obs.productName} as ${nextStatus}.`);
                              await loadOrgAndPrices();
                            } catch (err: unknown) {
                              onFeedback(
                                'error',
                                err instanceof Error ? err.message : 'Unable to update price.'
                              );
                            }
                          }}
                          className="px-2.5 py-1 rounded border border-[#DCE2D8] text-[#123B2A] font-semibold cursor-pointer"
                        >
                          {obs.verificationStatus === 'verified' ? 'Unverify' : 'Verify'}
                        </button>
                        {isSuperAdmin && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/market-prices/${obs.id}`, {
                                  method: 'DELETE',
                                });
                                onFeedback('success', `Deleted price entry for ${obs.productName}.`);
                                await loadOrgAndPrices();
                              } catch (err: unknown) {
                                onFeedback(
                                  'error',
                                  err instanceof Error ? err.message : 'Unable to delete entry.'
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#E5D3D0] text-[#991B1B] font-semibold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* COUNTIES & DISTRICTS / COUNTY REPORTS */}
      {internalTab === 'counties' && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4 overflow-x-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-[#123B2A]">
                Liberian Counties, Districts &amp; Operational Coverage
              </h3>
              <p className="text-xs text-[#51635B]">
                Live Neon distribution across all 15 counties, districts, localities, users, and
                active harvest lots.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#123B2A] text-white text-xs font-semibold hover:bg-[#1A4B37] cursor-pointer print:hidden"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print County Report</span>
            </button>
          </div>

          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-[#DCE2D8] text-[#51635B]">
                <th className="py-2 pr-4">County</th>
                <th className="py-2 pr-4">Region</th>
                <th className="py-2 pr-4 text-right">Districts</th>
                <th className="py-2 pr-4 text-right">Localities</th>
                <th className="py-2 pr-4 text-right">Registered Users</th>
                <th className="py-2 text-right">Active Lots</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE2D8]">
              {countyBreakdown.map((c) => (
                <tr key={c.id}>
                  <td className="py-2.5 pr-4 font-semibold text-[#123B2A]">
                    {c.name} {c.isInitialFocus ? '· Launch Focus' : ''}
                  </td>
                  <td className="py-2.5 pr-4 text-[#51635B]">{c.region}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {c.districtCount ?? 0}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {c.localityCount ?? 0}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-bold text-[#123B2A]">
                    {c.userCount}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-[#16834B] font-semibold">
                    {c.listingCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ORGANIZATION: CONTACT ENQUIRIES & LEADERSHIP TEAM */}
      {internalTab === 'organization' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
            <div>
              <h3 className="text-lg font-bold text-[#123B2A]">Contact Coordination Enquiries</h3>
              <p className="text-xs text-[#51635B] mt-0.5">
                Messages submitted through the public Contact Coordination form persisted in Neon
                PostgreSQL.
              </p>
            </div>

            {enquiries.length === 0 ? (
              <p className="text-sm text-[#51635B]">No contact enquiries submitted yet.</p>
            ) : (
              <div className="divide-y divide-[#DCE2D8]">
                {enquiries.map((enq) => (
                  <div key={enq.id} className="py-4 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#123B2A]">
                          {enq.subject}{' '}
                          <span className="text-xs font-normal text-[#51635B]">
                            · {enq.category}
                          </span>
                        </p>
                        <p className="text-xs text-[#51635B]">
                          From {enq.fullName} ({enq.email}
                          {enq.phone ? ` · ${enq.phone}` : ''})
                        </p>
                      </div>
                      <select
                        aria-label={`Status for ${enq.subject}`}
                        value={enq.status}
                        onChange={async (e) => {
                          const nextStatus = e.target.value;
                          try {
                            await apiFetch(`/api/admin/enquiries/${enq.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: nextStatus }),
                            });
                            onFeedback('success', `Updated enquiry status to ${nextStatus}.`);
                            await loadOrgAndPrices();
                          } catch (err: unknown) {
                            onFeedback(
                              'error',
                              err instanceof Error ? err.message : 'Unable to update enquiry.'
                            );
                          }
                        }}
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-[#DCE2D8] bg-white"
                      >
                        <option value="open">Open</option>
                        <option value="reviewed">Reviewed</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </div>
                    <p className="text-sm text-[#202B27] leading-relaxed">{enq.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isSuperAdmin && (
            <LeadershipTeamManager
              teamMembers={teamMembers}
              onReloadTeam={loadOrgAndPrices}
              onRefreshPublic={onRefresh}
              onFeedback={onFeedback}
            />
          )}
        </div>
      )}

      {/* AUDIT TRAIL */}
      {internalTab === 'audit' && (
        <div className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-[#123B2A]">
              Administrative &amp; System Audit Trail
            </h3>
            <p className="text-xs text-[#51635B] mt-0.5">
              Immutable record of registrations, approvals, rejections, suspensions, reinstatements,
              and role changes in Neon PostgreSQL.
            </p>
          </div>

          {auditLogs.length === 0 ? (
            <p className="text-sm text-[#51635B]">No audit log entries recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#DCE2D8]">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <UserAvatar name={log.actorName} avatarUrl={log.actorAvatarUrl} size="xs" />
                    <div className="text-xs text-[#123B2A]">
                      <span className="font-semibold">{log.actorName}</span> ·{' '}
                      <span className="font-mono font-semibold">{log.action}</span> ·{' '}
                      <span>{log.targetType}</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-[#51635B]">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW APPLICANT DETAILS MODAL */}
      {inspectingApproval && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <UserAvatar
                  name={inspectingApproval.applicantName}
                  avatarUrl={inspectingApproval.applicantAvatarUrl}
                  size="lg"
                />
                <div>
                  <p className="text-xs font-mono uppercase text-[#16834B]">
                    {getRoleMeta(inspectingApproval.requestedRoleCode).name}
                  </p>
                  <h3 className="text-lg font-bold text-[#123B2A]">
                    {inspectingApproval.applicantName}
                  </h3>
                  <p className="text-xs text-[#51635B]">{inspectingApproval.applicantEmail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectingApproval(null)}
                aria-label="Close applicant details"
                className="p-2 rounded-lg text-[#51635B] hover:bg-[#F8F7F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-[#F8F7F0] border border-[#DCE2D8] text-xs">
              <div>
                <p className="text-[#51635B]">Phone Number</p>
                <p className="font-semibold text-[#123B2A]">
                  {inspectingApproval.applicantPhone || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="text-[#51635B]">Location</p>
                <p className="font-semibold text-[#123B2A]">
                  {[
                    inspectingApproval.countyName,
                    inspectingApproval.applicantDistrictName,
                    inspectingApproval.applicantCommunityName,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div>
                <p className="text-[#51635B]">Farm / Business Name</p>
                <p className="font-semibold text-[#123B2A]">
                  {inspectingApproval.applicantOrg || 'Not provided'}
                </p>
              </div>
              <div>
                <p className="text-[#51635B]">Submitted At</p>
                <p className="font-mono text-[#123B2A]">
                  {new Date(inspectingApproval.submittedAt).toLocaleString()}
                </p>
              </div>
            </div>

            {inspectingApproval.applicantRoleMetadata &&
              Object.keys(inspectingApproval.applicantRoleMetadata).length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#123B2A]">
                    Role Registration Details
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs p-3 rounded-lg border border-[#DCE2D8]">
                    {Object.entries(inspectingApproval.applicantRoleMetadata).map(([k, v]) =>
                      v ? (
                        <div key={k}>
                          <span className="text-[#51635B] capitalize">
                            {k.replace(/([A-Z])/g, ' $1')}:{' '}
                          </span>
                          <span className="font-semibold text-[#123B2A]">{String(v)}</span>
                        </div>
                      ) : null
                    )}
                  </div>
                </div>
              )}

            {inspectingApproval.applicantBio && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#123B2A]">Profile Description</p>
                <p className="text-xs text-[#51635B] leading-relaxed">
                  {inspectingApproval.applicantBio}
                </p>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#DCE2D8]">
              <button
                type="button"
                onClick={() => setInspectingApproval(null)}
                className="px-3.5 py-2 rounded-lg border border-[#DCE2D8] text-xs font-semibold text-[#51635B] cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const item = inspectingApproval;
                  setInspectingApproval(null);
                  setConfirmReason(reviewNotesMap[item.id] ?? '');
                  setConfirmAction({ kind: 'approval', reqItem: item, decision: 'rejected' });
                }}
                className="px-3.5 py-2 rounded-lg border border-[#E5D3D0] text-[#991B1B] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={() => {
                  const item = inspectingApproval;
                  setInspectingApproval(null);
                  setConfirmReason(reviewNotesMap[item.id] ?? '');
                  setConfirmAction({ kind: 'approval', reqItem: item, decision: 'approved' });
                }}
                className="px-4 py-2 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
              >
                Approve Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL FOR APPROVAL / REJECTION / SUSPENSION / REINSTATEMENT */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleExecuteConfirmedAction(e)}
            className="w-full max-w-md bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-mono uppercase text-[#16834B]">
                Confirmation Required · Audited Action
              </p>
              <h3 className="text-lg font-bold text-[#123B2A] mt-0.5">
                {confirmAction.kind === 'approval'
                  ? confirmAction.decision === 'approved'
                    ? `Approve ${confirmAction.reqItem.applicantName}?`
                    : `Reject ${confirmAction.reqItem.applicantName}?`
                  : confirmAction.title}
              </h3>
              <p className="text-xs text-[#51635B] mt-1">
                {confirmAction.kind === 'approval'
                  ? confirmAction.decision === 'approved'
                    ? `This grants ${getRoleMeta(confirmAction.reqItem.requestedRoleCode).name} workspace permissions in ${confirmAction.reqItem.countyName} County and records the decision in audit_logs.`
                    : `This declines workspace access for ${confirmAction.reqItem.applicantName} and records your review note in audit_logs.`
                  : confirmAction.description}
              </p>
            </div>

            {confirmAction.kind === 'approval' && (
              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                  Review Note {confirmAction.decision === 'rejected' ? '(Recommended)' : '(Optional)'}
                </label>
                <textarea
                  rows={2}
                  value={confirmReason}
                  onChange={(e) => setConfirmReason(e.target.value)}
                  placeholder="Enter verification note or reason..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DCE2D8]"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#DCE2D8] text-[#51635B] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className={`px-4 py-2 text-xs font-semibold rounded-lg text-white cursor-pointer ${
                  (confirmAction.kind === 'approval' && confirmAction.decision === 'rejected') ||
                  (confirmAction.kind === 'user_status' && confirmAction.tone === 'danger')
                    ? 'bg-[#991B1B] hover:bg-[#7F1D1D]'
                    : 'bg-[#16834B] hover:bg-[#12683B]'
                }`}
              >
                Confirm Action
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODERATION MODAL */}
      {moderatingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitModeration}
            className="w-full max-w-md bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-medium text-[#16834B]">
                Administrative Moderation · Audited Action
              </p>
              <h3 className="text-lg font-bold text-[#123B2A] mt-0.5">
                {moderatingItem.action.replace('_', ' ')} — {moderatingItem.title}
              </h3>
            </div>

            {moderatingItem.kind === 'order' && moderatingItem.action !== 'cancel' && (
              <div>
                <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                  Target Order Status
                </label>
                <select
                  value={moderationNextStatus}
                  onChange={(e) => setModerationNextStatus(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="preparing">Preparing</option>
                  <option value="dispatched">Dispatched</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#123B2A] mb-1">
                Mandatory Moderation Reason (4+ characters)
              </label>
              <textarea
                rows={3}
                required
                minLength={4}
                placeholder="Document why this action is being taken..."
                value={moderationReason}
                onChange={(e) => setModerationReason(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#DCE2D8]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModeratingItem(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#DCE2D8] text-[#51635B] cursor-pointer"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={submittingModeration}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#123B2A] text-white hover:bg-[#1A4B37] cursor-pointer"
              >
                {submittingModeration ? 'Applying...' : 'Confirm Moderation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
