import type { RoleCode } from '../../shared/liberiaData.ts';

export type WorkplaceIconName =
  | 'dashboard'
  | 'farms'
  | 'crops'
  | 'harvest'
  | 'listings'
  | 'orders'
  | 'offers'
  | 'transport'
  | 'payments'
  | 'reports'
  | 'marketplace'
  | 'suppliers'
  | 'vehicles'
  | 'cooperative'
  | 'warehouse'
  | 'catalog'
  | 'add'
  | 'inventory'
  | 'advisories'
  | 'users'
  | 'approvals'
  | 'staff'
  | 'prices'
  | 'counties'
  | 'audit'
  | 'organization'
  | 'profile'
  | 'notifications'
  | 'settings'
  | 'lock'
  | 'messages'
  | 'commissions'
  | 'receipts'
  | 'financials';

export interface WorkplaceNavItem {
  id: string;
  label: string;
  icon: WorkplaceIconName;
  badgeCount?: number;
  group?: 'operations' | 'network' | 'governance' | 'account';
}

export interface SidebarCounters {
  unreadNotifications?: number;
  unreadMessages?: number;
  pendingApprovals?: number;
  pendingOffersOrOrders?: number;
  openTransportJobs?: number;
  lowStockSupplies?: number;
  showCommissions?: boolean;
}

export function getRoleSidebarItems(
  roleCode: RoleCode,
  isApproved: boolean,
  isActive: boolean,
  counters: SidebarCounters = {}
): WorkplaceNavItem[] {
  const accountTail: WorkplaceNavItem[] = [
    { id: 'profile', label: 'Profile', icon: 'profile', group: 'account' },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: 'notifications',
      badgeCount: counters.unreadNotifications || undefined,
      group: 'account',
    },
    { id: 'security', label: 'Settings', icon: 'settings', group: 'account' },
  ];

  // Strict security gate for unapproved / rejected / suspended accounts
  if (!isApproved || !isActive) {
    return [
      { id: 'status_gate', label: 'Account Status', icon: 'lock', group: 'operations' },
      ...accountTail,
    ];
  }

  switch (roleCode) {
    case 'farmer':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'operations' },
        { id: 'farms', label: 'My Farms', icon: 'farms', group: 'operations' },
        { id: 'crops', label: 'Crops', icon: 'crops', group: 'operations' },
        { id: 'harvest', label: 'Harvest & Production', icon: 'harvest', group: 'operations' },
        { id: 'listings', label: 'Produce Listings', icon: 'listings', group: 'operations' },
        {
          id: 'offers_orders',
          label: 'Quotations & Orders',
          icon: 'orders',
          badgeCount: counters.pendingOffersOrOrders || undefined,
          group: 'operations',
        },
        { id: 'transport', label: 'Transport Requests', icon: 'transport', group: 'operations' },
        ...(counters.showCommissions
          ? [{ id: 'commissions', label: 'Commissions', icon: 'commissions' as const, group: 'operations' as const }]
          : []),
        { id: 'receipts', label: 'Official Receipts', icon: 'receipts', group: 'operations' },
        {
          id: 'messages',
          label: 'AgriBridge Messages',
          icon: 'messages',
          badgeCount: counters.unreadMessages || undefined,
          group: 'operations',
        },
        { id: 'earnings', label: 'Earnings & Payments', icon: 'payments', group: 'operations' },
        { id: 'reports', label: 'Reports & Print', icon: 'reports', group: 'operations' },
        ...accountTail,
      ];

    case 'buyer':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'operations' },
        { id: 'browse_marketplace', label: 'Browse Marketplace', icon: 'marketplace', group: 'operations' },
        { id: 'offers', label: 'Quotations', icon: 'offers', group: 'operations' },
        {
          id: 'orders',
          label: 'My Orders',
          icon: 'orders',
          badgeCount: counters.pendingOffersOrOrders || undefined,
          group: 'operations',
        },
        { id: 'saved_suppliers', label: 'Saved Suppliers', icon: 'suppliers', group: 'operations' },
        { id: 'transport', label: 'Transport Requests', icon: 'transport', group: 'operations' },
        { id: 'payments', label: 'Payments', icon: 'payments', group: 'operations' },
        { id: 'receipts', label: 'Official Receipts', icon: 'receipts', group: 'operations' },
        {
          id: 'messages',
          label: 'AgriBridge Messages',
          icon: 'messages',
          badgeCount: counters.unreadMessages || undefined,
          group: 'operations',
        },
        ...accountTail,
      ];

    case 'transporter':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'operations' },
        {
          id: 'open_jobs',
          label: 'Available Transport Jobs',
          icon: 'transport',
          badgeCount: counters.openTransportJobs || undefined,
          group: 'operations',
        },
        { id: 'active_deliveries', label: 'Active Deliveries', icon: 'orders', group: 'operations' },
        { id: 'completed_deliveries', label: 'Completed Deliveries', icon: 'reports', group: 'operations' },
        { id: 'vehicles', label: 'Vehicles & Capacity', icon: 'vehicles', group: 'operations' },
        { id: 'earnings', label: 'Earnings', icon: 'payments', group: 'operations' },
        {
          id: 'messages',
          label: 'AgriBridge Messages',
          icon: 'messages',
          badgeCount: counters.unreadMessages || undefined,
          group: 'operations',
        },
        ...accountTail,
      ];

    case 'cooperative':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'operations' },
        { id: 'coop_profile', label: 'Cooperative Profile', icon: 'cooperative', group: 'operations' },
        { id: 'members', label: 'Members', icon: 'users', group: 'operations' },
        { id: 'aggregated_produce', label: 'Aggregated Produce', icon: 'listings', group: 'operations' },
        { id: 'bulk_orders', label: 'Bulk Orders', icon: 'orders', group: 'operations' },
        { id: 'warehouse', label: 'Warehouse Storage', icon: 'warehouse', group: 'operations' },
        { id: 'transport', label: 'Transport', icon: 'transport', group: 'operations' },
        ...accountTail,
      ];

    case 'supplier':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'operations' },
        { id: 'catalog', label: 'Product Catalog', icon: 'catalog', group: 'operations' },
        { id: 'add_product', label: 'Add Supply Product', icon: 'add', group: 'operations' },
        {
          id: 'orders_received',
          label: 'Orders Received',
          icon: 'orders',
          badgeCount: counters.pendingOffersOrOrders || undefined,
          group: 'operations',
        },
        {
          id: 'inventory',
          label: 'Inventory Stock',
          icon: 'inventory',
          badgeCount: counters.lowStockSupplies || undefined,
          group: 'operations',
        },
        ...accountTail,
      ];

    case 'extension_officer':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'operations' },
        { id: 'county_farmers', label: 'Assigned County Farmers', icon: 'users', group: 'operations' },
        { id: 'farm_visits', label: 'Farm Visits', icon: 'farms', group: 'operations' },
        { id: 'advisories', label: 'Crop Advisories', icon: 'advisories', group: 'operations' },
        { id: 'reports', label: 'Reports', icon: 'reports', group: 'operations' },
        ...accountTail,
      ];

    case 'warehouse_operator':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'operations' },
        { id: 'storage_inventory', label: 'Storage Inventory', icon: 'warehouse', group: 'operations' },
        { id: 'intake_logs', label: 'Intake Logs', icon: 'harvest', group: 'operations' },
        { id: 'dispatch_logs', label: 'Dispatch Logs', icon: 'transport', group: 'operations' },
        { id: 'facilities', label: 'Warehouse Facilities', icon: 'inventory', group: 'operations' },
        { id: 'reports', label: 'Reports', icon: 'reports', group: 'operations' },
        ...accountTail,
      ];

    case 'county_admin':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'governance' },
        {
          id: 'approvals',
          label: 'County Pending Approvals',
          icon: 'approvals',
          badgeCount: counters.pendingApprovals || undefined,
          group: 'governance',
        },
        { id: 'users', label: 'County Users', icon: 'users', group: 'governance' },
        { id: 'farmers_coops', label: 'Farmers & Cooperatives', icon: 'cooperative', group: 'governance' },
        { id: 'orders_transport', label: 'Orders & Transport', icon: 'transport', group: 'governance' },
        { id: 'advisories', label: 'Advisories', icon: 'advisories', group: 'governance' },
        { id: 'county_reports', label: 'County Reports', icon: 'reports', group: 'governance' },
        ...accountTail,
      ];

    case 'super_admin':
      return [
        { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'governance' },
        {
          id: 'approvals',
          label: 'Pending Approvals',
          icon: 'approvals',
          badgeCount: counters.pendingApprovals || undefined,
          group: 'governance',
        },
        { id: 'users', label: 'User Management', icon: 'users', group: 'governance' },
        { id: 'provision_staff', label: 'Provision Accounts', icon: 'staff', group: 'governance' },
        { id: 'farmers', label: 'Farmers', icon: 'farms', group: 'network' },
        { id: 'buyers', label: 'Buyers', icon: 'suppliers', group: 'network' },
        { id: 'transporters', label: 'Transporters', icon: 'vehicles', group: 'network' },
        { id: 'cooperatives', label: 'Cooperatives', icon: 'cooperative', group: 'network' },
        { id: 'suppliers', label: 'Suppliers', icon: 'catalog', group: 'network' },
        { id: 'extension_officers', label: 'Extension Officers', icon: 'advisories', group: 'network' },
        { id: 'warehouses', label: 'Warehouses', icon: 'warehouse', group: 'network' },
        { id: 'listings', label: 'Produce Listings', icon: 'listings', group: 'operations' },
        { id: 'orders', label: 'Orders', icon: 'orders', group: 'operations' },
        { id: 'transport', label: 'Transport Jobs', icon: 'transport', group: 'operations' },
        { id: 'financials', label: 'Financial Overview & Analytics', icon: 'financials', group: 'governance' },
        { id: 'receipts', label: 'Official Receipts', icon: 'receipts', group: 'governance' },
        {
          id: 'messages',
          label: 'AgriBridge Messages',
          icon: 'messages',
          badgeCount: counters.unreadMessages || undefined,
          group: 'governance',
        },
        { id: 'market_prices', label: 'Market Price Management', icon: 'prices', group: 'governance' },
        { id: 'counties', label: 'County & District Management', icon: 'counties', group: 'governance' },
        { id: 'audit', label: 'System Audit Logs', icon: 'audit', group: 'governance' },
        { id: 'organization', label: 'Enquiries & Team', icon: 'organization', group: 'governance' },
        ...accountTail.map((item) =>
          item.id === 'security' ? { ...item, label: 'System Settings' } : item
        ),
      ];
  }
}
