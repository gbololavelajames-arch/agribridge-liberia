import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, CheckCircle2, Clock, Lock, ShieldAlert, User } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { getRoleMeta } from '../shared/liberiaData.ts';
import type {
  AdminDashboardSummary,
  AdvisoryItem,
  ApprovalRequestItem,
  AuditLogItem,
  AvailableTransporterItem,
  CommissionItem,
  CommissionPolicyItem,
  ConversationItem,
  CooperativeItem,
  CountyBreakdownItem,
  CountyItem,
  DistrictItem,
  FarmCropItem,
  FarmerSalesSummary,
  FarmItem,
  InputSupplyItem,
  LocalityItem,
  NotificationItem,
  OfferItem,
  OperationalRecordsSnapshot,
  OrderItem,
  PaymentItem,
  PaymentProviderStatusItem,
  ProduceListingItem,
  PublicDirectoriesData,
  ReceiptItem,
  RoleBreakdownItem,
  SupplyOrderItem,
  TransportJobItem,
  UserProfile,
  VehicleItem,
  WarehouseBalanceItem,
  WarehouseLotItem,
  WarehouseSummary,
} from '../types/agribridge.ts';
import { AdminCommandCenter } from './AdminCommandCenter.tsx';
import { ProfileWorkspace } from './ProfileWorkspace.tsx';
import { AgriBridgeMessagesPanel } from './transactions/AgriBridgeMessagesPanel.tsx';
import {
  CommissionsPanel,
  ReceiptModal,
  ReceiptsPanel,
} from './transactions/CommissionsAndReceiptsPanel.tsx';
import { UnifiedWorkplaceLayout } from './workplace/UnifiedWorkplaceLayout.tsx';
import { getRoleSidebarItems } from './workplace/roleSidebarConfig.ts';
import { BuyerWorkspaceSection, type BuyerSectionId } from './workspaces/BuyerWorkspaceSection.tsx';
import { CooperativeWorkspaceSection } from './workspaces/CooperativeWorkspaceSection.tsx';
import { ExtensionWorkspaceSection } from './workspaces/ExtensionWorkspaceSection.tsx';
import { FarmerWorkspaceSection } from './workspaces/FarmerWorkspaceSection.tsx';
import { SupplierWorkspaceSection } from './workspaces/SupplierWorkspaceSection.tsx';
import { TransporterWorkspaceSection } from './workspaces/TransporterWorkspaceSection.tsx';
import { WarehouseWorkspaceSection } from './workspaces/WarehouseWorkspaceSection.tsx';

interface RoleWorkspacesProps {
  user: UserProfile;
  counties: CountyItem[];
  districts: DistrictItem[];
  localities: LocalityItem[];
  initialSubTab?: 'role' | 'profile' | 'notifications' | 'security';
  onUserUpdated: (updated: UserProfile) => void;
  onRefreshMarketplace: () => Promise<void>;
  onNavigatePublic: (
    page: 'marketplace' | 'market_prices' | 'privacy' | 'terms' | 'contact'
  ) => void;
  onLogout: () => void;
}

export function RoleWorkspaces({
  user,
  counties,
  districts,
  localities,
  initialSubTab = 'role',
  onUserUpdated,
  onRefreshMarketplace,
  onNavigatePublic,
  onLogout,
}: RoleWorkspacesProps) {
  const isApproved = user.approvalStatus === 'approved' && user.isActive;
  const role = user.roleCode;
  const roleMeta = getRoleMeta(role);

  function resolveInitialSection(tab: 'role' | 'profile' | 'notifications' | 'security'): string {
    if (tab === 'profile') return 'profile';
    if (tab === 'notifications') return 'notifications';
    if (tab === 'security') return 'security';
    return isApproved ? 'dashboard' : 'status_gate';
  }

  const [activeSection, setActiveSection] = useState<string>(() =>
    resolveInitialSection(initialSubTab)
  );
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setActiveSection(resolveInitialSection(initialSubTab));
  }, [initialSubTab, isApproved, user.id, user.roleCode]);

  const [farms, setFarms] = useState<FarmItem[]>([]);
  const [farmCrops, setFarmCrops] = useState<FarmCropItem[]>([]);
  const [myListings, setMyListings] = useState<ProduceListingItem[]>([]);
  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [quotations, setQuotations] = useState<OfferItem[]>([]);
  const [activePolicy, setActivePolicy] = useState<CommissionPolicyItem | null>(null);
  const [commissions, setCommissions] = useState<CommissionItem[]>([]);
  const [merchantProviders, setMerchantProviders] = useState<PaymentProviderStatusItem[]>([]);
  const [receipts, setReceipts] = useState<ReceiptItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [activeReceiptModal, setActiveReceiptModal] = useState<ReceiptItem | null>(null);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [salesSummary, setSalesSummary] = useState<FarmerSalesSummary | null>(null);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [supplyOrders, setSupplyOrders] = useState<SupplyOrderItem[]>([]);
  const [transportJobs, setTransportJobs] = useState<TransportJobItem[]>([]);
  const [availableTransporters, setAvailableTransporters] = useState<AvailableTransporterItem[]>(
    []
  );
  const [vehicles, setVehicles] = useState<VehicleItem[]>([]);
  const [warehouseLots, setWarehouseLots] = useState<WarehouseLotItem[]>([]);
  const [warehouseBalances, setWarehouseBalances] = useState<WarehouseBalanceItem[]>([]);
  const [warehouseSummary, setWarehouseSummary] = useState<WarehouseSummary | null>(null);
  const [mySupplies, setMySupplies] = useState<InputSupplyItem[]>([]);
  const [myCooperatives, setMyCooperatives] = useState<CooperativeItem[]>([]);
  const [myExtensionRecords, setMyExtensionRecords] = useState<AdvisoryItem[]>([]);
  const [directories, setDirectories] = useState<PublicDirectoriesData>({
    farmers: [],
    cooperatives: [],
    businesses: [],
    transporters: [],
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [adminSummary, setAdminSummary] = useState<AdminDashboardSummary | null>(null);
  const [roleBreakdown, setRoleBreakdown] = useState<RoleBreakdownItem[]>([]);
  const [countyBreakdown, setCountyBreakdown] = useState<CountyBreakdownItem[]>([]);
  const [operationalRecords, setOperationalRecords] = useState<OperationalRecordsSnapshot | null>(
    null
  );
  const [adminUsers, setAdminUsers] = useState<UserProfile[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequestItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function loadWorkspaceData() {
    try {
      const notifRes = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(notifRes.notifications);

      if (!isApproved) {
        setFarms([]);
        setFarmCrops([]);
        setMyListings([]);
        setOffers([]);
        setQuotations([]);
        setActivePolicy(null);
        setCommissions([]);
        setMerchantProviders([]);
        setReceipts([]);
        setConversations([]);
        setPayments([]);
        setSalesSummary(null);
        setOrders([]);
        setSupplyOrders([]);
        setTransportJobs([]);
        setAvailableTransporters([]);
        setVehicles([]);
        setWarehouseLots([]);
        setWarehouseBalances([]);
        setWarehouseSummary(null);
        setMySupplies([]);
        setMyCooperatives([]);
        setMyExtensionRecords([]);
        setAdminSummary(null);
        setRoleBreakdown([]);
        setCountyBreakdown([]);
        setOperationalRecords(null);
        setAdminUsers([]);
        setApprovals([]);
        setAuditLogs([]);
        return;
      }

      const [ordersRes, supplyOrdersRes, jobsRes, offersRes, quotesRes, receiptsRes, convsRes, policyRes] =
        await Promise.all([
          apiFetch<{ orders: OrderItem[] }>('/api/orders'),
          apiFetch<{ supplyOrders: SupplyOrderItem[] }>('/api/supply-orders'),
          apiFetch<{ jobs: TransportJobItem[] }>('/api/transport-jobs'),
          apiFetch<{ offers: OfferItem[] }>('/api/offers'),
          apiFetch<{ quotations: OfferItem[]; activePolicy?: CommissionPolicyItem | null }>(
            '/api/quotations'
          ),
          apiFetch<{ receipts: ReceiptItem[] }>('/api/receipts'),
          apiFetch<{ conversations: ConversationItem[] }>('/api/messages/conversations'),
          apiFetch<{ policy: CommissionPolicyItem | null }>('/api/commission-policies/active'),
        ]);
      setOrders(ordersRes.orders);
      setSupplyOrders(supplyOrdersRes.supplyOrders);
      setTransportJobs(jobsRes.jobs);
      setOffers(offersRes.offers);
      setQuotations(quotesRes.quotations ?? []);
      setActivePolicy(policyRes.policy ?? quotesRes.activePolicy ?? null);
      setReceipts(receiptsRes.receipts ?? []);
      setConversations(convsRes.conversations ?? []);

      if (role === 'farmer' || role === 'cooperative' || role === 'super_admin') {
        const [farmRes, listRes, cropRes, salesRes, transportersRes, commRes] = await Promise.all([
          apiFetch<{ farms: FarmItem[] }>('/api/farms'),
          apiFetch<{ listings: ProduceListingItem[] }>('/api/listings/mine'),
          apiFetch<{ crops: FarmCropItem[] }>('/api/farm-crops'),
          apiFetch<{ summary: FarmerSalesSummary; payments: PaymentItem[] }>('/api/farmer/sales'),
          apiFetch<{ transporters: AvailableTransporterItem[] }>('/api/transporters/available'),
          apiFetch<{
            commissions: CommissionItem[];
            merchantProviders: PaymentProviderStatusItem[];
          }>('/api/commissions/mine'),
        ]);
        setFarms(farmRes.farms);
        setMyListings(listRes.listings);
        setFarmCrops(cropRes.crops);
        setSalesSummary(salesRes.summary);
        setPayments(salesRes.payments);
        setAvailableTransporters(transportersRes.transporters);
        setCommissions(commRes.commissions ?? []);
        setMerchantProviders(commRes.merchantProviders ?? []);
      }

      if (role === 'buyer') {
        const [payRes, dirRes] = await Promise.all([
          apiFetch<{ payments: PaymentItem[] }>('/api/payments/mine'),
          apiFetch<PublicDirectoriesData>('/api/directories'),
        ]);
        setPayments(payRes.payments);
        setDirectories(dirRes);
      }

      if (role === 'transporter') {
        const vehRes = await apiFetch<{ vehicles: VehicleItem[] }>('/api/vehicles');
        setVehicles(vehRes.vehicles);
      }

      if (role === 'supplier' || role === 'cooperative') {
        const supRes = await apiFetch<{ supplies: InputSupplyItem[] }>('/api/supplies/mine');
        setMySupplies(supRes.supplies);
      }

      if (role === 'cooperative') {
        const coopRes = await apiFetch<{ cooperatives: CooperativeItem[] }>('/api/cooperatives/mine');
        setMyCooperatives(coopRes.cooperatives);
      }

      if (role === 'extension_officer') {
        const extRes = await apiFetch<{ records: AdvisoryItem[] }>('/api/advisories/mine');
        setMyExtensionRecords(extRes.records);
      }

      if (role === 'warehouse_operator' || role === 'cooperative' || role === 'super_admin') {
        const whRes = await apiFetch<{
          inventory: WarehouseLotItem[];
          balances: WarehouseBalanceItem[];
          summary: WarehouseSummary;
        }>('/api/warehouse-inventory');
        setWarehouseLots(whRes.inventory);
        setWarehouseBalances(whRes.balances ?? []);
        setWarehouseSummary(whRes.summary ?? null);
      }

      if (role === 'county_admin' || role === 'super_admin') {
        const govRes = await apiFetch<{
          summary: AdminDashboardSummary;
          roleBreakdown: RoleBreakdownItem[];
          countyBreakdown: CountyBreakdownItem[];
          operationalRecords: OperationalRecordsSnapshot;
          users: UserProfile[];
          approvals: ApprovalRequestItem[];
          auditLogs: AuditLogItem[];
        }>('/api/admin/governance');
        setAdminSummary(govRes.summary);
        setRoleBreakdown(govRes.roleBreakdown);
        setCountyBreakdown(govRes.countyBreakdown);
        setOperationalRecords(govRes.operationalRecords);
        setAdminUsers(govRes.users);
        setApprovals(govRes.approvals);
        setAuditLogs(govRes.auditLogs);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load workspace data.');
    }
  }

  useEffect(() => {
    void loadWorkspaceData();
  }, [user.id, user.roleCode, user.approvalStatus, user.isActive]);

  async function runAction(fn: () => Promise<void>, successText: string) {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await fn();
      setStatusMessage(successText);
      await loadWorkspaceData();
      await onRefreshMarketplace();
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Action failed.');
    }
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const unreadMessages = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);

  function handleFeedback(type: 'success' | 'error', text: string) {
    if (type === 'success') {
      setErrorMessage(null);
      setStatusMessage(text);
    } else {
      setStatusMessage(null);
      setErrorMessage(text);
    }
  }

  async function handleRefreshAll() {
    await loadWorkspaceData();
    await onRefreshMarketplace();
  }

  async function handleOpenMessage(
    contextType: 'listing' | 'quotation' | 'order' | 'transport_job',
    contextId: string
  ) {
    try {
      const res = await apiFetch<{ conversation: { id: string } }>('/api/messages/conversations', {
        method: 'POST',
        body: JSON.stringify({ contextType, contextId }),
      });
      setSelectedConversationId(res.conversation.id);
      await loadWorkspaceData();
      setActiveSection('messages');
    } catch (err: unknown) {
      handleFeedback('error', err instanceof Error ? err.message : 'Unable to open message thread.');
    }
  }

  async function handleViewReceipt(receiptId: string) {
    try {
      const res = await apiFetch<{ receipt: ReceiptItem }>(`/api/receipts/${receiptId}`);
      setActiveReceiptModal(res.receipt);
    } catch (err: unknown) {
      handleFeedback('error', err instanceof Error ? err.message : 'Unable to load official receipt.');
    }
  }

  function handleNotificationNavigate(n: NotificationItem) {
    if (!n.linkSection) return;
    let targetSection = n.linkSection;
    if ((role === 'farmer' || role === 'cooperative') && (targetSection === 'offers' || targetSection === 'orders')) {
      targetSection = 'offers_orders';
    }
    if (role === 'cooperative' && targetSection === 'offers_orders') {
      targetSection = 'bulk_orders';
    }
    if (targetSection === 'messages' && n.linkId) {
      setSelectedConversationId(n.linkId);
    }
    if (targetSection === 'receipts' && n.linkId) {
      void handleViewReceipt(n.linkId);
    }
    setActiveSection(targetSection);
    if (!n.isRead) {
      void apiFetch('/api/notifications/mark-read', { method: 'POST' }).then(() =>
        loadWorkspaceData()
      );
    }
  }

  const sidebarItems = useMemo(() => {
    const activeQuoteStatuses = new Set([
      'pending',
      'submitted',
      'awaiting_farmer_response',
      'countered',
      'counteroffer_received',
    ]);
    const sourceQuotes = quotations.length > 0 ? quotations : offers;
    const pendingOffersOrOrders =
      role === 'farmer' || role === 'cooperative'
        ? sourceQuotes.filter((o) => activeQuoteStatuses.has(o.status) && o.sellerId === user.id)
            .length +
          orders.filter(
            (o) =>
              o.sellerId === user.id &&
              o.orderStatus !== 'completed' &&
              o.orderStatus !== 'cancelled'
          ).length
        : role === 'buyer'
          ? orders.filter(
              (o) =>
                o.buyerId === user.id &&
                o.orderStatus !== 'completed' &&
                o.orderStatus !== 'cancelled'
            ).length
          : role === 'supplier'
            ? supplyOrders.filter(
                (o) =>
                  o.supplierId === user.id &&
                  o.deliveryStatus !== 'delivered' &&
                  o.deliveryStatus !== 'cancelled'
              ).length
            : 0;

    const showCommissions =
      Number(activePolicy?.ratePercent ?? 0) > 0 ||
      commissions.some((c) => Number(c.commissionAmount) > 0);

    return getRoleSidebarItems(role, user.approvalStatus === 'approved', user.isActive, {
      unreadNotifications: unreadCount,
      unreadMessages,
      pendingApprovals: approvals.filter((a) => a.status === 'pending').length,
      pendingOffersOrOrders,
      openTransportJobs: transportJobs.filter((j) => j.status === 'requested').length,
      lowStockSupplies: mySupplies.filter((s) => s.lowStock).length,
      showCommissions,
    });
  }, [
    role,
    user.approvalStatus,
    user.isActive,
    user.id,
    unreadCount,
    unreadMessages,
    approvals,
    quotations,
    offers,
    orders,
    supplyOrders,
    transportJobs,
    mySupplies,
    activePolicy,
    commissions,
  ]);

  function handleSelectSection(id: string) {
    if (id === 'browse_marketplace') {
      onNavigatePublic('marketplace');
      return;
    }
    if (!isApproved && !['status_gate', 'profile', 'notifications', 'security'].includes(id)) {
      setActiveSection('status_gate');
      return;
    }
    setActiveSection(id);
    setStatusMessage(null);
    setErrorMessage(null);
  }

  const isAccountSection =
    activeSection === 'profile' ||
    activeSection === 'security' ||
    activeSection === 'notifications';

  return (
    <UnifiedWorkplaceLayout
      user={user}
      navItems={sidebarItems}
      activeSection={activeSection}
      onSelectSection={handleSelectSection}
      unreadNotifications={unreadCount}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      onNavigatePublic={onNavigatePublic}
      onLogout={onLogout}
    >
      <div className="space-y-6">
        {!isApproved && (
          <div className="p-4 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] flex items-start gap-3">
            <Clock className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">
                {!user.isActive
                  ? 'Account Suspended'
                  : user.approvalStatus === 'rejected'
                    ? 'Verification Declined'
                    : 'Pending Approval — Verification In Progress'}
              </p>
              <p className="text-xs mt-0.5">
                {!user.isActive
                  ? 'Your workspace access has been suspended by an administrator. Contact AgriBridge support or review your notifications.'
                  : user.approvalStatus === 'rejected'
                    ? 'Your verification request was declined. Review your notifications or update your profile details.'
                    : `Your ${roleMeta.name} account is pending County Administrator or Super Administrator verification. You can update your profile photo, contact details, or password while awaiting approval.`}
              </p>
            </div>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="p-3.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] text-sm font-medium text-[#166534] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-sm font-medium text-[#991B1B] flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* PROFILE & SECURITY SETTINGS */}
        {(activeSection === 'profile' || activeSection === 'security') && (
          <ProfileWorkspace
            user={user}
            counties={counties}
            districts={districts}
            localities={localities}
            initialTab={activeSection === 'security' ? 'security' : 'profile'}
            onUserUpdated={onUserUpdated}
          />
        )}

        {/* NOTIFICATIONS */}
        {activeSection === 'notifications' && (
          <section className="bg-white border border-[#DCE2D8] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-[#16834B]" />
                <h2 className="text-lg font-bold text-[#123B2A]">Notifications</h2>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void runAction(
                      () => apiFetch('/api/notifications/mark-read', { method: 'POST' }),
                      'All notifications marked as read.'
                    )
                  }
                  className="text-xs font-semibold text-[#16834B] hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
              )}
            </div>
            {notifications.length === 0 ? (
              <p className="text-sm text-[#51635B]">No notifications yet.</p>
            ) : (
              <div className="divide-y divide-[#DCE2D8]">
                {notifications.map((n) => (
                  <div key={n.id} className="py-3.5 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#123B2A]">{n.title}</p>
                      <p className="text-sm text-[#51635B] mt-0.5">{n.body}</p>
                      {n.linkSection && isApproved && (
                        <button
                          type="button"
                          onClick={() => handleNotificationNavigate(n)}
                          className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#16834B] hover:underline cursor-pointer"
                        >
                          <span>Open linked record</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <span className="text-xs font-mono text-[#51635B] whitespace-nowrap">
                      {n.isRead ? 'Read' : 'Unread'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* STRICT ACCOUNT STATUS GATE WHEN UNAPPROVED OR SUSPENDED */}
        {!isAccountSection && !isApproved && (
          <section className="bg-white border border-[#DCE2D8] rounded-xl p-8 max-w-2xl space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center text-[#92400E] shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#123B2A]">
                  {!user.isActive
                    ? 'Workspace Suspended'
                    : user.approvalStatus === 'rejected'
                      ? 'Workspace Verification Declined'
                      : 'Protected Workspace Locked Pending Approval'}
                </h2>
                <p className="text-xs text-[#51635B]">
                  Requested Role: {roleMeta.name} · County: {user.countyName || 'Unassigned'}
                </p>
              </div>
            </div>

            <p className="text-sm text-[#51635B] leading-relaxed">
              {!user.isActive
                ? 'Your account is currently suspended. Operational actions, listings, and order creation are disabled.'
                : user.approvalStatus === 'rejected'
                  ? 'Your verification request was declined by an administrator. Please review your notifications or update your profile details before contacting support.'
                  : 'To safeguard agricultural trade across Liberia, operational workspaces remain locked until a County Administrator or Super Administrator reviews and approves your account.'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setActiveSection('profile')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#16834B] text-white text-xs font-semibold hover:bg-[#12683B] cursor-pointer"
              >
                <User className="w-3.5 h-3.5" />
                <span>Update Profile &amp; Photo</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('notifications')}
                className="px-4 py-2.5 rounded-lg border border-[#DCE2D8] text-[#123B2A] text-xs font-semibold hover:bg-[#F8F7F0] cursor-pointer"
              >
                View Notifications
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('security')}
                className="px-4 py-2.5 rounded-lg border border-[#DCE2D8] text-[#123B2A] text-xs font-semibold hover:bg-[#F8F7F0] cursor-pointer"
              >
                Security Settings
              </button>
            </div>
          </section>
        )}

        {/* APPROVED ROLE WORKSPACES */}
        {!isAccountSection && isApproved && (
          <>
            {activeSection === 'messages' && (
              <AgriBridgeMessagesPanel
                user={user}
                conversations={conversations}
                selectedConversationId={selectedConversationId}
                onSelectConversation={setSelectedConversationId}
                onRefresh={handleRefreshAll}
                onFeedback={handleFeedback}
              />
            )}

            {activeSection === 'receipts' && (
              <ReceiptsPanel receipts={receipts} onViewReceipt={handleViewReceipt} />
            )}

            {activeSection === 'commissions' && (
              <CommissionsPanel
                user={user}
                commissions={commissions}
                merchantProviders={merchantProviders}
                activePolicy={activePolicy}
                onRefresh={handleRefreshAll}
                onFeedback={handleFeedback}
              />
            )}

            {(role === 'county_admin' || role === 'super_admin') &&
              activeSection !== 'messages' &&
              activeSection !== 'receipts' &&
              activeSection !== 'commissions' && (
                <AdminCommandCenter
                  currentUser={user}
                  counties={counties}
                  summary={adminSummary}
                  roleBreakdown={roleBreakdown}
                  countyBreakdown={countyBreakdown}
                  operationalRecords={operationalRecords}
                  users={adminUsers}
                  approvals={approvals}
                  auditLogs={auditLogs}
                  activeSection={activeSection}
                  externalSearchQuery={searchQuery}
                  onSelectSection={handleSelectSection}
                  onRefresh={handleRefreshAll}
                  onFeedback={handleFeedback}
                />
              )}

            {role === 'farmer' &&
              !['messages', 'receipts', 'commissions'].includes(activeSection) && (
                <FarmerWorkspaceSection
                  user={user}
                  counties={counties}
                  districts={districts}
                  localities={localities}
                  farms={farms}
                  farmCrops={farmCrops}
                  myListings={myListings}
                  offers={offers}
                  quotations={quotations}
                  activePolicy={activePolicy}
                  orders={orders}
                  supplyOrders={supplyOrders}
                  transportJobs={transportJobs}
                  availableTransporters={availableTransporters}
                  payments={payments}
                  salesSummary={salesSummary}
                  notifications={notifications}
                  isApproved={isApproved}
                  activeSection={activeSection}
                  onSelectSection={handleSelectSection}
                  onRunAction={runAction}
                  onRefresh={handleRefreshAll}
                  onFeedback={handleFeedback}
                  onOpenMessage={handleOpenMessage}
                  onViewReceipt={handleViewReceipt}
                />
              )}

            {role === 'buyer' &&
              activeSection !== 'messages' &&
              activeSection !== 'receipts' && (
                <BuyerWorkspaceSection
                  user={user}
                  activeSection={
                    (
                      [
                        'dashboard',
                        'offers',
                        'orders',
                        'saved_suppliers',
                        'transport',
                        'payments',
                      ].includes(activeSection)
                        ? activeSection
                        : 'dashboard'
                    ) as BuyerSectionId
                  }
                  orders={orders}
                  supplyOrders={supplyOrders}
                  offers={offers}
                  quotations={quotations}
                  activePolicy={activePolicy}
                  payments={payments}
                  transportJobs={transportJobs}
                  directories={directories}
                  searchQuery={searchQuery}
                  onNavigateMarketplace={() => onNavigatePublic('marketplace')}
                  onSelectSection={(sec) => handleSelectSection(sec)}
                  onRunAction={runAction}
                  onRefresh={handleRefreshAll}
                  onFeedback={handleFeedback}
                  onOpenMessage={handleOpenMessage}
                  onViewReceipt={handleViewReceipt}
                />
              )}

            {role === 'transporter' && activeSection !== 'messages' && (
              <TransporterWorkspaceSection
                user={user}
                isApproved={isApproved}
                transportJobs={transportJobs}
                vehicles={vehicles}
                activeSection={activeSection}
                onSelectSection={handleSelectSection}
                onOpenMessage={handleOpenMessage}
                onRunAction={runAction}
              />
            )}

            {role === 'cooperative' &&
              !['messages', 'receipts', 'commissions'].includes(activeSection) && (
                <>
                  {(activeSection === 'dashboard' ||
                    activeSection === 'coop_profile' ||
                    activeSection === 'members') && (
                    <CooperativeWorkspaceSection
                      user={user}
                      counties={counties}
                      isApproved={isApproved}
                      cooperatives={myCooperatives}
                      activeSection={activeSection}
                      onSelectSection={handleSelectSection}
                      searchQuery={searchQuery}
                      onRunAction={runAction}
                    />
                  )}

                  {(activeSection === 'aggregated_produce' || activeSection === 'bulk_orders') && (
                    <FarmerWorkspaceSection
                      user={user}
                      counties={counties}
                      districts={districts}
                      localities={localities}
                      farms={farms}
                      farmCrops={farmCrops}
                      myListings={myListings}
                      offers={offers}
                      quotations={quotations}
                      activePolicy={activePolicy}
                      orders={orders}
                      supplyOrders={supplyOrders}
                      transportJobs={transportJobs}
                      availableTransporters={availableTransporters}
                      payments={payments}
                      salesSummary={salesSummary}
                      notifications={notifications}
                      isApproved={isApproved}
                      activeSection={
                        activeSection === 'aggregated_produce' ? 'listings' : 'offers_orders'
                      }
                      onSelectSection={handleSelectSection}
                      onRunAction={runAction}
                      onRefresh={handleRefreshAll}
                      onFeedback={handleFeedback}
                      onOpenMessage={handleOpenMessage}
                      onViewReceipt={handleViewReceipt}
                    />
                  )}

                  {activeSection === 'warehouse' && (
                    <WarehouseWorkspaceSection
                      user={user}
                      counties={counties}
                      isApproved={isApproved}
                      warehouseLots={warehouseLots}
                      warehouseBalances={warehouseBalances}
                      warehouseSummary={warehouseSummary}
                      searchQuery={searchQuery}
                      onRunAction={runAction}
                    />
                  )}

                  {activeSection === 'transport' && (
                    <TransporterWorkspaceSection
                      user={user}
                      isApproved={isApproved}
                      transportJobs={transportJobs}
                      vehicles={vehicles}
                      onOpenMessage={handleOpenMessage}
                      onRunAction={runAction}
                    />
                  )}
                </>
              )}

            {role === 'supplier' && (
              <SupplierWorkspaceSection
                user={user}
                isApproved={isApproved}
                mySupplies={mySupplies}
                supplyOrders={supplyOrders}
                activeSection={activeSection}
                onRunAction={runAction}
              />
            )}

            {role === 'extension_officer' && (
              <ExtensionWorkspaceSection
                user={user}
                counties={counties}
                isApproved={isApproved}
                myRecords={myExtensionRecords}
                activeSection={activeSection}
                searchQuery={searchQuery}
                onRunAction={runAction}
              />
            )}

            {role === 'warehouse_operator' && (
              <WarehouseWorkspaceSection
                user={user}
                counties={counties}
                isApproved={isApproved}
                warehouseLots={warehouseLots}
                warehouseBalances={warehouseBalances}
                warehouseSummary={warehouseSummary}
                activeSection={activeSection}
                searchQuery={searchQuery}
                onRunAction={runAction}
              />
            )}
          </>
        )}
      </div>

      <ReceiptModal
        receipt={activeReceiptModal}
        onClose={() => setActiveReceiptModal(null)}
      />
    </UnifiedWorkplaceLayout>
  );
}
