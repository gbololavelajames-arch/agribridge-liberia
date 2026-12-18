import type { RoleCode } from '../shared/liberiaData.ts';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  roleCode: RoleCode;
  countyId: string | null;
  districtId: string | null;
  localityId: string | null;
  districtName?: string;
  communityName?: string;
  organizationName: string;
  businessCategory?: string;
  bio: string;
  momoProvider?: string;
  momoNumber?: string;
  momoAccountName?: string;
  momoInstructions?: string;
  momoVerified?: boolean;
  avatarUrl: string | null;
  hasAvatar: boolean;
  approvalStatus: 'approved' | 'pending' | 'rejected' | string;
  isActive: boolean;
  roleMetadata?: Record<string, unknown>;
  createdAt: string;
  countyName?: string;
  approvalId?: string | null;
  reviewNotes?: string;
  reviewedAt?: string | null;
}

export interface AdminDashboardSummary {
  totalUsers: number;
  pendingApprovals: number;
  approvedUsers: number;
  rejectedUsers: number;
  suspendedUsers: number;
  activeListings: number;
  totalOrders: number;
  openTransportJobs: number;
  totalFarms: number;
  totalCooperatives: number;
  totalAuditEvents: number;
}

export interface RoleBreakdownItem {
  code: RoleCode;
  name: string;
  requiresApproval: boolean;
  totalCount: number;
  approvedCount: number;
  pendingCount: number;
  suspendedCount: number;
}

export interface CountyBreakdownItem {
  id: string;
  name: string;
  region: string;
  isInitialFocus: boolean;
  userCount: number;
  listingCount: number;
  districtCount?: number;
  localityCount?: number;
}

export interface OperationalRecordsSnapshot {
  listings: Array<{
    id: string;
    cropName: string;
    quantity: string;
    unit: string;
    pricePerUnit: string;
    status: string;
    moderationReason?: string;
    countyName: string;
    sellerName: string;
    sellerAvatarUrl: string | null;
    createdAt: string;
  }>;
  orders: Array<{
    id: string;
    orderCode: string;
    productName: string;
    totalValue: string;
    orderStatus: string;
    notes?: string;
    buyerName: string;
    buyerAvatarUrl: string | null;
    sellerName: string;
    sellerAvatarUrl: string | null;
    createdAt: string;
  }>;
  transportJobs: Array<{
    id: string;
    pickupLocation: string;
    destination: string;
    produceType: string;
    quotedFee: string;
    status: string;
    handlingNotes?: string;
    requesterName: string;
    requesterAvatarUrl: string | null;
    transporterName: string | null;
    transporterAvatarUrl: string | null;
    createdAt: string;
  }>;
  farms: Array<{
    id: string;
    name: string;
    sizeAcres: string | null;
    primaryCrops: string;
    countyName: string;
    ownerName: string;
    ownerAvatarUrl: string | null;
  }>;
  warehouseMovements: Array<{
    id: string;
    facilityName: string;
    cropName: string;
    quantityKg: string;
    movementType: string;
    countyName: string;
    operatorName: string;
    operatorAvatarUrl: string | null;
    recordedAt: string;
  }>;
  cooperatives: Array<{
    id: string;
    name: string;
    focusCommodities: string;
    countyName: string;
    managerName: string;
    managerAvatarUrl: string | null;
  }>;
  supplies: Array<{
    id: string;
    name: string;
    category: string;
    pricePerUnit: string;
    stockQuantity: number;
    supplierName: string;
    supplierAvatarUrl: string | null;
  }>;
  advisories: Array<{
    id: string;
    subjectName: string;
    severity: string;
    countyName: string;
    authorName: string;
    authorAvatarUrl: string | null;
    recordedDate: string;
  }>;
}

export interface CountyItem {
  id: string;
  slug: string;
  name: string;
  capital: string;
  region: string;
  isInitialFocus: boolean;
}

export interface DistrictItem {
  id: string;
  countyId: string;
  name: string;
}

export interface LocalityItem {
  id: string;
  countyId: string;
  districtId: string | null;
  name: string;
  localityType: string;
}

export interface RoleItem {
  id?: string;
  code: RoleCode;
  name: string;
  shortLabel?: string;
  description: string;
  requiresApproval: boolean;
  isAdmin?: boolean;
  publicRegistrationAllowed?: boolean;
}

export interface ListingImageItem {
  id: string;
  url: string;
  caption?: string;
  uploadedAt?: string;
}

export interface ProduceListingItem {
  id: string;
  sellerId: string;
  farmId?: string | null;
  farmCropId?: string | null;
  countyId: string;
  cropName: string;
  categorySlug: string;
  quantity: string;
  unit: string;
  pricePerUnit: string;
  currency: string;
  negotiable?: boolean;
  harvestDate: string;
  qualityGrade: string;
  districtName?: string;
  communityName?: string;
  pickupLocation?: string;
  status: string;
  moderationReason?: string;
  description: string;
  images?: ListingImageItem[];
  primaryImageUrl?: string | null;
  createdAt: string;
  sellerName?: string;
  sellerOrg?: string;
  sellerRole?: string;
  sellerAvatarUrl?: string | null;
  countyName: string;
}

export interface InputSupplyItem {
  id: string;
  supplierId: string;
  name: string;
  category: string;
  unit: string;
  pricePerUnit: string;
  currency: string;
  stockQuantity: number;
  lowStockThreshold?: number;
  lowStock?: boolean;
  isActive?: boolean;
  description: string;
  supplierName?: string;
  supplierOrg?: string;
  supplierAvatarUrl?: string | null;
  countyName?: string;
}

export interface SupplyOrderItem {
  id: string;
  supplierId: string;
  productId: string;
  buyerId: string | null;
  buyerName: string;
  quantity: number;
  totalAmount: string;
  currency: string;
  deliveryLocation: string;
  deliveryStatus: string;
  createdAt: string;
  productName: string;
  unit: string;
  supplierName: string;
  supplierAvatarUrl: string | null;
  buyerAvatarUrl: string | null;
}

export interface AdvisoryItem {
  id: string;
  officerId: string;
  recordType?: string;
  countyId: string | null;
  districtName?: string;
  subjectName: string;
  cropOrTopic: string;
  attendeesCount?: number;
  severity: string;
  status?: string;
  notes: string;
  recordedDate: string;
  authorName?: string;
  authorOrg?: string;
  authorAvatarUrl?: string | null;
  countyName: string;
}

export interface CooperativeMemberItem {
  id: string;
  cooperativeId: string;
  memberName: string;
  phone: string;
  farmLocation: string;
  primaryCrops: string;
  contributedQuantity: string;
  unit: string;
  payoutAmount: string;
  status: string;
  createdAt: string;
}

export interface CooperativeItem {
  id: string;
  adminUserId: string;
  countyId: string | null;
  districtName?: string;
  communityName?: string;
  name: string;
  focusCommodities: string;
  description: string;
  managerName?: string;
  managerAvatarUrl?: string | null;
  countyName: string;
  members?: CooperativeMemberItem[];
  activeMemberCount?: number;
  totalContributedKg?: number;
  totalPayouts?: number;
}

export interface FarmActivityEntry {
  id: string;
  activityType: string;
  activityDate: string;
  notes: string;
  recordedAt: string;
}

export interface FarmItem {
  id: string;
  ownerId: string;
  name: string;
  countyId: string;
  districtId: string | null;
  localityId: string | null;
  districtName?: string;
  communityName?: string;
  sizeAcres: string | null;
  ownershipType: string;
  primaryCrops: string;
  images?: ListingImageItem[];
  primaryImageUrl?: string | null;
  activityLogs?: FarmActivityEntry[];
  status: string;
}

export interface ProductionLogEntry {
  id: string;
  type: 'production' | 'harvest' | 'sale';
  quantity: number;
  unit: string;
  date: string;
  farmLocation: string;
  notes: string;
  recordedAt: string;
}

export interface FarmCropItem {
  id: string;
  ownerId: string;
  farmId: string;
  farmName?: string;
  farmCountyName?: string;
  cropName: string;
  categorySlug: string;
  plantingDate: string;
  expectedHarvestDate: string;
  productionDate: string;
  harvestDate: string;
  plantedQuantity: string;
  plantedAcreage: string;
  cropCondition: string;
  estimatedProduction: string;
  producedQuantity: string;
  actualHarvestedQuantity: string;
  availableQuantity: string;
  soldQuantity: string;
  unit: string;
  farmLocation: string;
  productionLogs: ProductionLogEntry[];
  notes: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface OfferNegotiationEntry {
  id: string;
  action: 'submitted' | 'countered' | 'accepted' | 'accepted_counter' | 'rejected' | 'withdrawn';
  actorId: string;
  actorName: string;
  actorRole: 'buyer' | 'seller' | 'admin';
  quantity: number;
  pricePerUnit: number;
  note: string;
  at: string;
}

export interface OfferItem {
  id: string;
  referenceCode?: string;
  listingId: string;
  buyerId: string;
  sellerId: string;
  offeredQuantity: string;
  offeredPricePerUnit: string;
  counterQuantity: string | null;
  counterPricePerUnit: string | null;
  currency: string;
  deliveryCountyId?: string | null;
  deliveryDistrictId?: string | null;
  deliveryLocalityId?: string | null;
  deliveryAddress?: string;
  preferredDeliveryDate?: string;
  deliveryCountyName?: string;
  deliveryDistrictName?: string;
  deliveryLocalityName?: string;
  message: string;
  sellerResponse: string;
  expiresAt: string;
  status: string;
  convertedOrderId?: string | null;
  negotiationHistory?: OfferNegotiationEntry[];
  createdAt: string;
  updatedAt: string;
  cropName: string;
  unit: string;
  askingPricePerUnit: string;
  listingAvailableQuantity: string;
  listingStatus: string;
  listingCountyName?: string;
  grossTotalUsd?: number;
  estimatedCommissionUsd?: number;
  estimatedCommissionRate?: number;
  estimatedNetAfterCommissionUsd?: number;
  commissionBasisPreview?: string;
  buyerName: string;
  buyerOrganization?: string;
  buyerAvatarUrl: string | null;
  sellerName: string;
  sellerOrganization?: string;
  sellerAvatarUrl: string | null;
}

export interface PaymentItem {
  id: string;
  reference: string;
  orderId: string;
  orderCode: string;
  productName: string;
  orderStatus: string;
  payerId: string;
  payerName: string;
  payerAvatarUrl: string | null;
  payeeId: string;
  amount: string;
  currency: string;
  method: string;
  transactionReference?: string;
  paymentDate?: string;
  disputedReason?: string;
  status: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FarmerSalesSummary {
  grossSalesUsd: number;
  settledEarningsUsd: number;
  outstandingPaymentsUsd: number;
  completedOrdersCount: number;
  activeOrdersCount: number;
  cancelledOrdersCount: number;
  averageOrderValueUsd: number;
}

export interface OrderHistoryEntry {
  status: string;
  actorId: string | null;
  actorName: string;
  note: string;
  at: string;
}

export interface OrderItem {
  id: string;
  orderCode: string;
  listingId: string | null;
  quotationId?: string | null;
  buyerId: string;
  sellerId: string;
  productName: string;
  quantity: string;
  unit: string;
  agreedPricePerUnit: string;
  totalValue: string;
  currency: string;
  deliveryLocation: string;
  agreedDeliveryDate?: string;
  paymentStatus: string;
  orderStatus: string;
  commissionStatus?: string;
  disputeReason?: string;
  statusHistory?: OrderHistoryEntry[];
  paymentConfirmedAt?: string | null;
  completedAt?: string | null;
  notes?: string;
  createdAt: string;
  buyerName: string;
  buyerOrganization?: string;
  buyerAvatarUrl: string | null;
  sellerName: string;
  sellerOrganization?: string;
  sellerAvatarUrl: string | null;
  sellerMomo?: {
    provider: string;
    number: string;
    accountName: string;
    instructions: string;
    verified: boolean;
  } | null;
  paymentDetail?: {
    id: string;
    reference: string;
    amount: string;
    method: string;
    transactionReference: string;
    paymentDate: string;
    status: string;
    disputedReason: string;
    reportedAt: string | null;
    confirmedAt: string | null;
    notes: string;
    hasEvidence: boolean;
  } | null;
  commissionDetail?: {
    id: string;
    commissionCode: string;
    ratePercent: string;
    commissionAmount: string;
    status: string;
    calculationBasis: string;
  } | null;
  receipts?: Array<{
    id: string;
    receiptNumber: string;
    receiptType: string;
    amount: string;
    verificationStatus: string;
    createdAt: string;
  }>;
}

export interface TransportHistoryEntry {
  status: string;
  actorId: string;
  actorName: string;
  note: string;
  at: string;
}

export interface TransportQuotationItem {
  id: string;
  transporterId: string;
  transporterName: string;
  transporterAvatarUrl: string | null;
  vehicleId: string | null;
  vehicleLabel: string;
  quotedFee: number;
  estimatedHours: string;
  notes: string;
  status: 'pending' | 'accepted' | 'declined';
  submittedAt: string;
}

export interface AvailableTransporterItem {
  id: string;
  fullName: string;
  organizationName: string;
  phone: string;
  countyName: string;
  avatarUrl: string | null;
  vehicles: VehicleItem[];
}

export interface TransportJobItem {
  id: string;
  orderId?: string | null;
  requesterId: string;
  transporterId: string | null;
  vehicleId?: string | null;
  pickupLocation: string;
  destination: string;
  produceType: string;
  quantityLabel: string;
  weightKg: string;
  quotedFee: string;
  currency: string;
  handlingNotes?: string;
  status: string;
  statusHistory?: TransportHistoryEntry[];
  quotations?: TransportQuotationItem[];
  requesterName: string;
  requesterAvatarUrl: string | null;
  transporterName: string | null;
  transporterAvatarUrl: string | null;
}

export interface VehicleItem {
  id: string;
  transporterId: string;
  vehicleName: string;
  vehicleType: string;
  registrationNumber: string;
  carryingCapacity: string;
  capacityUnit: string;
  operatingArea: string;
  availabilityStatus: string;
  createdAt: string;
}

export interface WarehouseLotItem {
  id: string;
  warehouseId?: string;
  facilityName: string;
  cropName: string;
  grade: string;
  quantityKg: string;
  movementType: string;
  sourceOrDestination?: string;
  notes: string;
  recordedAt: string;
  countyName: string;
}

export interface WarehouseBalanceItem {
  warehouseId: string;
  facilityName: string;
  countyName: string;
  cropName: string;
  grade: string;
  balanceKg: number;
  intakeKg: number;
  dispatchKg: number;
  adjustmentKg: number;
  lastRecordedAt: string;
}

export interface WarehouseSummary {
  totalStockKg: number;
  totalIntakeKg: number;
  totalDispatchKg: number;
  totalFacilities: number;
}

export interface ApprovalRequestItem {
  id: string;
  userId: string;
  requestedRoleCode: RoleCode;
  status: string;
  reviewNotes: string;
  submittedAt: string;
  reviewedAt?: string | null;
  applicantName: string;
  applicantEmail: string;
  applicantPhone?: string;
  applicantOrg: string;
  applicantDistrictName?: string;
  applicantCommunityName?: string;
  applicantBio?: string;
  applicantRoleMetadata?: Record<string, unknown>;
  applicantIsActive?: boolean;
  applicantAvatarUrl: string | null;
  countyName: string;
  reviewerName?: string | null;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  actorName: string;
  actorAvatarUrl: string | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: string;
  linkType?: string;
  linkId?: string;
  linkSection?: string;
  isRead: boolean;
  createdAt: string;
}

export interface HealthStatus {
  ok: boolean;
  databaseConfigured: boolean;
  databaseConnected: boolean;
  tablesCount: number;
  countiesCount: number;
  rolesCount: number;
  profilesCount: number;
  hasSuperAdmin: boolean;
  adminSetupCodeRequired: boolean;
  jwtSecretConfigured?: boolean;
  error?: string;
}

export interface DirectoryFarmerItem {
  id: string;
  fullName: string;
  organizationName: string;
  countyId: string | null;
  countyName: string;
  districtName: string;
  communityName: string;
  bio: string;
  avatarUrl: string | null;
  farmsCount: number;
  activeListingsCount: number;
  crops: string[];
}

export interface DirectoryCooperativeItem {
  id: string;
  name: string;
  countyId: string | null;
  countyName: string;
  districtName: string;
  communityName: string;
  focusCommodities: string;
  description: string;
  managerName: string;
  managerAvatarUrl: string | null;
}

export interface DirectoryBusinessItem {
  id: string;
  displayName: string;
  contactName: string;
  roleCode: string;
  businessCategory: string;
  countyId: string | null;
  countyName: string;
  districtName: string;
  communityName: string;
  bio: string;
  avatarUrl: string | null;
}

export interface DirectoryTransporterItem {
  id: string;
  fullName: string;
  organizationName: string;
  countyId: string | null;
  countyName: string;
  districtName: string;
  communityName: string;
  bio: string;
  avatarUrl: string | null;
  vehicleCount: number;
  vehicles: Array<{
    id: string;
    vehicleName: string;
    vehicleType: string;
    carryingCapacity: string;
    capacityUnit: string;
    operatingArea: string;
    availabilityStatus: string;
  }>;
}

export interface PublicDirectoriesData {
  farmers: DirectoryFarmerItem[];
  cooperatives: DirectoryCooperativeItem[];
  businesses: DirectoryBusinessItem[];
  transporters: DirectoryTransporterItem[];
}

export interface MarketPriceObservationItem {
  id: string;
  productName: string;
  categorySlug: string;
  countyId: string | null;
  countyName: string;
  marketLocation: string;
  pricePerUnit: string;
  unit: string;
  currency: string;
  observationDate: string;
  sourceName: string;
  verificationStatus: 'verified' | 'submitted' | string;
  notes: string;
  submitterName: string;
  createdAt: string;
}

export interface TeamMemberItem {
  id: string;
  slug: string;
  fullName: string;
  roleTitle: string;
  department: string;
  bio: string;
  displayOrder: number;
  hasPhoto: boolean;
  photoUrl: string | null;
  publicEmail: string;
  publicPhone: string;
  contactUrl: string;
  showEmail?: boolean;
  showPhone?: boolean;
  showContactUrl?: boolean;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ContactEnquiryItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'reviewed' | 'resolved' | string;
  adminNotes: string;
  createdAt: string;
}

export interface CountyDirectoryFarmerItem {
  id: string;
  fullName: string;
  phone: string;
  email: string;
  organizationName: string;
  countyName: string;
  districtName: string;
  communityName: string;
  avatarUrl: string | null;
  farmsCount: number;
  primaryCrops: string;
}

export interface CountyFarmerDirectoryData {
  countyName: string;
  farmers: CountyDirectoryFarmerItem[];
  cooperatives: Array<{
    id: string;
    name: string;
    focusCommodities: string;
    countyName: string;
    managerName: string;
    managerAvatarUrl: string | null;
  }>;
}

export interface CommissionPolicyItem {
  id: string;
  name: string;
  ratePercent: string | number;
  minCommissionUsd: string | number;
  maxCommissionUsd: string | number | null;
  applicableTransactionTypes: string[];
  appliesToNewOnly: boolean;
  effectiveFrom: string;
  notes: string;
  isActive?: boolean;
}

export interface PaymentProviderStatusItem {
  providerCode: 'orange_money_liberia' | 'mtn_momo_liberia';
  displayName: string;
  isEnabled: boolean;
  mode: 'disabled' | 'sandbox_ready' | 'manual_merchant';
  merchantName: string;
  merchantCode: string;
  instructions: string;
  supportsDirectTransfer: boolean;
  supportsApiSettlement: boolean;
  envCredentialsConfigured: boolean;
  readinessLabel: string;
  updatedAt: string | null;
}

export interface CommissionItem {
  id: string;
  commissionCode: string;
  orderId: string;
  orderCode: string;
  productName: string;
  orderStatus: string;
  buyerId: string;
  buyerName: string;
  farmerId: string;
  farmerName: string;
  grossOrderValue: string;
  ratePercent: string;
  commissionAmount: string;
  calculationBasis: string;
  currency: string;
  status: string;
  merchantPaymentMethod: string;
  merchantAccountRef: string;
  transactionReference: string;
  paymentDate: string;
  hasEvidence: boolean;
  reportedAt: string | null;
  confirmedAt: string | null;
  notes: string;
  createdAt: string;
}

export interface ReceiptItem {
  id: string;
  receiptNumber: string;
  receiptType: 'direct_payment' | 'commission_payment' | 'completed_order' | string;
  orderId: string | null;
  paymentId: string | null;
  commissionId: string | null;
  payerId: string;
  payeeId: string;
  payerName: string;
  payeeName: string;
  payerOrganization?: string;
  payeeOrganization?: string;
  amount: string;
  currency: string;
  paymentMethod: string;
  transactionReference: string;
  paymentDate: string;
  verificationStatus: string;
  description: string;
  snapshotJson: Record<string, unknown>;
  createdAt: string;
}

export interface ConversationItem {
  id: string;
  contextType: 'listing' | 'quotation' | 'order' | 'transport_job';
  contextId: string;
  subject: string;
  counterpartId: string;
  counterpartName: string;
  counterpartOrganization: string;
  counterpartAvatarUrl: string | null;
  unreadCount: number;
  lastMessageSnippet: string;
  messageCount: number;
  lastMessageAt: string;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  body: string;
  isRead: boolean;
  readAt: string | null;
  moderationStatus: string;
  reportReason?: string;
  senderName: string;
  senderAvatarUrl: string | null;
  createdAt: string;
}

export interface AdminFinancialOverviewData {
  filter: { period: string; from: string | null; to: string | null };
  marketplacePerformance: {
    approvedFarmersCount: number;
    approvedBuyersCount: number;
    approvedTransportersCount: number;
    totalListingsCount: number;
    activeListingsCount: number;
    listingViewsCount: number;
    quotationsSubmittedCount: number;
    quotationsAcceptedOrConvertedCount: number;
    quotationConversionRatePercent: number;
    totalOrdersCount: number;
    completedOrdersCount: number;
    completedSalesValueUsd?: number;
    cancelledOrdersCount: number;
    disputedOrdersCount: number;
    averageOrderValueUsd: number;
    totalReceiptsIssuedCount: number;
  };
  financialPerformance: {
    isFreeLaunchActive?: boolean;
    currentCommissionRatePercent?: number;
    otherPlatformRevenueUsd?: number;
    directFarmerPayments: {
      grossProduceOrderValueUsd: number;
      completedSalesValueUsd?: number;
      confirmedDirectPaymentsUsd: number;
      reportedAwaitingConfirmationUsd: number;
      disputedDirectPaymentsUsd: number;
    };
    agriBridgeCommissions: {
      commissionEarnedUsd: number;
      commissionCollectedUsd: number;
      commissionReportedAwaitingAdminUsd: number;
      commissionOutstandingPayableUsd: number;
      commissionNotYetDueUsd: number;
      commissionWaivedUsd: number;
      commissionDisputedUsd: number;
    };
  };
  activePolicy: CommissionPolicyItem | null;
  scheduledPolicy?: CommissionPolicyItem | null;
  allPolicies: CommissionPolicyItem[];
  paymentProviders: PaymentProviderStatusItem[];
  timeSeries: Array<{
    label: string;
    ordersCount: number;
    confirmedDirectFarmerUsd: number;
    commissionEarnedUsd: number;
    commissionCollectedUsd: number;
  }>;
  countyBreakdown: Array<{
    countyId: string;
    countyName: string;
    activeListingsCount: number;
    ordersCount: number;
    directFarmerVolumeUsd: number;
    commissionEarnedUsd: number;
  }>;
  mostViewedListings: Array<{
    listingId: string;
    cropName: string;
    sellerName: string;
    countyName: string;
    views: number;
    status: string;
  }>;
  popularCrops: Array<{
    cropName: string;
    ordersCount: number;
    volumeUsd: number;
    quantitySum: number;
  }>;
  topFarmers: Array<{
    userId: string;
    name: string;
    countyName: string;
    ordersCount: number;
    directConfirmedUsd: number;
    commissionDueUsd: number;
  }>;
  topBuyers: Array<{
    userId: string;
    name: string;
    countyName: string;
    ordersCount: number;
    totalSpentUsd: number;
  }>;
}



