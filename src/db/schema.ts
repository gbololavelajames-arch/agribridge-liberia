import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  numeric,
  jsonb,
} from 'drizzle-orm/pg-core';

// Matches existing live Neon PostgreSQL schema (UUID primary keys + exact column names)

export const counties = pgTable('counties', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: varchar('slug').notNull(),
  name: varchar('name').notNull(),
  capital: varchar('capital').notNull(),
  region: varchar('region').notNull(),
  country: varchar('country').notNull().default('Liberia'),
  isInitialFocus: boolean('is_initial_focus').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const districts = pgTable('districts', {
  id: uuid('id').defaultRandom().primaryKey(),
  countyId: uuid('county_id')
    .notNull()
    .references(() => counties.id),
  name: varchar('name').notNull(),
  isVerified: boolean('is_verified').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const localities = pgTable('localities', {
  id: uuid('id').defaultRandom().primaryKey(),
  districtId: uuid('district_id')
    .notNull()
    .references(() => districts.id),
  countyId: uuid('county_id')
    .notNull()
    .references(() => counties.id),
  name: varchar('name').notNull(),
  localityType: varchar('locality_type').notNull().default('Town'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const roles = pgTable('roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: varchar('code').notNull(),
  name: varchar('name').notNull(),
  description: text('description').notNull(),
  requiresApproval: boolean('requires_approval').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  fullName: varchar('full_name').notNull(),
  email: varchar('email').notNull(),
  phone: varchar('phone').notNull().default(''),
  passwordHash: text('password_hash').notNull(),
  countyId: uuid('county_id').references(() => counties.id),
  districtId: uuid('district_id').references(() => districts.id),
  localityId: uuid('locality_id').references(() => localities.id),
  districtName: varchar('district_name').notNull().default(''),
  communityName: varchar('community_name').notNull().default(''),
  roleMetadata: jsonb('role_metadata').notNull().default({}),
  resetTokenHash: text('reset_token_hash'),
  resetTokenExpiresAt: timestamp('reset_token_expires_at', { withTimezone: true }),
  // Additive Universal Profile & Profile Picture columns
  avatarData: text('avatar_data'),
  avatarMime: varchar('avatar_mime', { length: 64 }),
  avatarUpdatedAt: timestamp('avatar_updated_at', { withTimezone: true }),
  organizationName: varchar('organization_name', { length: 255 }).notNull().default(''),
  businessCategory: varchar('business_category').notNull().default(''),
  bio: text('bio').notNull().default(''),
  momoProvider: varchar('momo_provider').notNull().default(''),
  momoNumber: varchar('momo_number').notNull().default(''),
  momoAccountName: varchar('momo_account_name').notNull().default(''),
  momoInstructions: text('momo_instructions').notNull().default(''),
  momoVerified: boolean('momo_verified').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userRoles = pgTable('user_roles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => profiles.id),
  roleId: uuid('role_id')
    .notNull()
    .references(() => roles.id),
  assignedBy: uuid('assigned_by').references(() => profiles.id),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const userApprovals = pgTable('user_approvals', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => profiles.id),
  status: varchar('status').notNull().default('pending'),
  reviewedBy: uuid('reviewed_by').references(() => profiles.id),
  reviewNotes: text('review_notes').notNull().default(''),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const farms = pgTable('farms', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => profiles.id),
  name: varchar('name').notNull(),
  countyId: uuid('county_id')
    .notNull()
    .references(() => counties.id),
  districtId: uuid('district_id').references(() => districts.id),
  localityId: uuid('locality_id').references(() => localities.id),
  districtName: varchar('district_name').notNull().default(''),
  communityName: varchar('community_name').notNull().default(''),
  sizeAcres: numeric('size_acres'),
  ownershipType: varchar('ownership_type').notNull().default('Family / Customary'),
  primaryCrops: text('primary_crops').notNull().default(''),
  farmPhotos: jsonb('farm_photos').notNull().default([]),
  activityLogs: jsonb('activity_logs').notNull().default([]),
  status: varchar('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const farmCrops = pgTable('farm_crops', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => profiles.id),
  farmId: uuid('farm_id')
    .notNull()
    .references(() => farms.id),
  cropName: varchar('crop_name').notNull(),
  categorySlug: varchar('category_slug').notNull().default('grains-cereals'),
  plantingDate: varchar('planting_date').notNull().default(''),
  expectedHarvestDate: varchar('expected_harvest_date').notNull().default(''),
  productionDate: varchar('production_date').notNull().default(''),
  harvestDate: varchar('harvest_date').notNull().default(''),
  plantedQuantity: numeric('planted_quantity').notNull().default('0'),
  plantedAcreage: numeric('planted_acreage').notNull().default('0'),
  cropCondition: varchar('crop_condition').notNull().default('Healthy'),
  estimatedProduction: numeric('estimated_production').notNull().default('0'),
  producedQuantity: numeric('produced_quantity').notNull().default('0'),
  actualHarvestedQuantity: numeric('actual_harvested_quantity').notNull().default('0'),
  availableQuantity: numeric('available_quantity').notNull().default('0'),
  soldQuantity: numeric('sold_quantity').notNull().default('0'),
  unit: varchar('unit').notNull().default('kg'),
  farmLocation: varchar('farm_location').notNull().default(''),
  productionLogs: jsonb('production_logs').notNull().default([]),
  notes: text('notes').notNull().default(''),
  status: varchar('status').notNull().default('planted'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const listings = pgTable('listings', {
  id: uuid('id').defaultRandom().primaryKey(),
  sellerId: uuid('seller_id')
    .notNull()
    .references(() => profiles.id),
  farmId: uuid('farm_id').references(() => farms.id),
  farmCropId: uuid('farm_crop_id').references(() => farmCrops.id),
  cropName: varchar('crop_name').notNull(),
  categorySlug: varchar('category_slug').notNull().default('grains-cereals'),
  countyId: uuid('county_id')
    .notNull()
    .references(() => counties.id),
  districtName: varchar('district_name').notNull().default(''),
  communityName: varchar('community_name').notNull().default(''),
  quantity: numeric('quantity').notNull(),
  unit: varchar('unit').notNull().default('kg'),
  pricePerUnit: numeric('price_per_unit').notNull(),
  currency: varchar('currency').notNull().default('USD'),
  negotiable: boolean('negotiable').notNull().default(false),
  qualityGrade: varchar('quality_grade').notNull().default('Grade A'),
  condition: varchar('condition').notNull().default('Fresh Harvest'),
  harvestDate: varchar('harvest_date').notNull().default(''),
  availability: varchar('availability').notNull().default('Immediate'),
  description: text('description').notNull().default(''),
  productImages: jsonb('product_images').notNull().default([]),
  status: varchar('status').notNull().default('active'),
  moderationReason: text('moderation_reason').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const orders = pgTable('orders', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderCode: varchar('order_code').notNull(),
  buyerId: uuid('buyer_id')
    .notNull()
    .references(() => profiles.id),
  sellerId: uuid('seller_id')
    .notNull()
    .references(() => profiles.id),
  listingId: uuid('listing_id').references(() => listings.id),
  offerId: uuid('offer_id'),
  quotationId: uuid('quotation_id'),
  productName: varchar('product_name').notNull(),
  quantity: numeric('quantity').notNull(),
  unit: varchar('unit').notNull().default('kg'),
  agreedPricePerUnit: numeric('agreed_price_per_unit').notNull(),
  totalValue: numeric('total_value').notNull(),
  currency: varchar('currency').notNull().default('USD'),
  deliveryLocation: varchar('delivery_location').notNull(),
  agreedDeliveryDate: varchar('agreed_delivery_date').notNull().default(''),
  paymentStatus: varchar('payment_status').notNull().default('pending'),
  orderStatus: varchar('order_status').notNull().default('awaiting_payment'),
  commissionStatus: varchar('commission_status').notNull().default('not_yet_due'),
  statusHistory: jsonb('status_history').notNull().default([]),
  paymentConfirmedAt: timestamp('payment_confirmed_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  disputeReason: text('dispute_reason').notNull().default(''),
  isTest: boolean('is_test').notNull().default(false),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const offers = pgTable('offers', {
  id: uuid('id').defaultRandom().primaryKey(),
  referenceCode: varchar('reference_code').notNull().default(''),
  listingId: uuid('listing_id')
    .notNull()
    .references(() => listings.id),
  buyerId: uuid('buyer_id')
    .notNull()
    .references(() => profiles.id),
  sellerId: uuid('seller_id')
    .notNull()
    .references(() => profiles.id),
  offeredQuantity: numeric('offered_quantity').notNull(),
  unit: varchar('unit').notNull().default('kg'),
  offeredPricePerUnit: numeric('offered_price_per_unit').notNull(),
  counterQuantity: numeric('counter_quantity'),
  counterPricePerUnit: numeric('counter_price_per_unit'),
  currency: varchar('currency').notNull().default('USD'),
  deliveryCountyId: uuid('delivery_county_id').references(() => counties.id),
  deliveryDistrictId: uuid('delivery_district_id').references(() => districts.id),
  deliveryLocalityId: uuid('delivery_locality_id').references(() => localities.id),
  deliveryAddress: varchar('delivery_address').notNull().default(''),
  preferredDeliveryDate: varchar('preferred_delivery_date').notNull().default(''),
  message: text('message').notNull().default(''),
  sellerResponse: text('seller_response').notNull().default(''),
  expiresAt: varchar('expires_at').notNull().default(''),
  status: varchar('status').notNull().default('submitted'),
  convertedOrderId: uuid('converted_order_id'),
  isTest: boolean('is_test').notNull().default(false),
  negotiationHistory: jsonb('negotiation_history').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const payments = pgTable('payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  reference: varchar('reference').notNull(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id),
  payerId: uuid('payer_id')
    .notNull()
    .references(() => profiles.id),
  payeeId: uuid('payee_id')
    .notNull()
    .references(() => profiles.id),
  paymentType: varchar('payment_type').notNull().default('direct_produce'),
  amount: numeric('amount').notNull(),
  currency: varchar('currency').notNull().default('USD'),
  method: varchar('method').notNull().default('Direct Farmer Payment'),
  transactionReference: varchar('transaction_reference').notNull().default(''),
  paymentDate: varchar('payment_date').notNull().default(''),
  recipientName: varchar('recipient_name').notNull().default(''),
  recipientNumber: varchar('recipient_number').notNull().default(''),
  evidenceData: text('evidence_data'),
  evidenceMime: varchar('evidence_mime'),
  reportedById: uuid('reported_by_id').references(() => profiles.id),
  reportedAt: timestamp('reported_at', { withTimezone: true }),
  confirmedById: uuid('confirmed_by_id').references(() => profiles.id),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  disputedReason: text('disputed_reason').notNull().default(''),
  status: varchar('status').notNull().default('not_reported'),
  isTest: boolean('is_test').notNull().default(false),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const transportJobs = pgTable('transport_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id').references(() => orders.id),
  requesterId: uuid('requester_id')
    .notNull()
    .references(() => profiles.id),
  transporterId: uuid('transporter_id').references(() => profiles.id),
  vehicleId: uuid('vehicle_id'),
  pickupLocation: varchar('pickup_location').notNull(),
  destination: varchar('destination').notNull(),
  produceType: varchar('produce_type').notNull(),
  quantityLabel: varchar('quantity_label').notNull().default(''),
  weightKg: numeric('weight_kg').notNull().default('500'),
  quotedFee: numeric('quoted_fee').notNull().default('50'),
  currency: varchar('currency').notNull().default('USD'),
  preferredPickupDate: varchar('preferred_pickup_date').notNull().default(''),
  deliveryDeadline: varchar('delivery_deadline').notNull().default(''),
  handlingNotes: text('handling_notes').notNull().default(''),
  status: varchar('status').notNull().default('requested'),
  statusHistory: jsonb('status_history').notNull().default([]),
  quotations: jsonb('quotations').notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const warehouses = pgTable('warehouses', {
  id: uuid('id').defaultRandom().primaryKey(),
  operatorId: uuid('operator_id')
    .notNull()
    .references(() => profiles.id),
  name: varchar('name').notNull(),
  countyId: uuid('county_id').references(() => counties.id),
  districtName: varchar('district_name').notNull().default(''),
  capacityTons: numeric('capacity_tons').notNull().default('0'),
  storageType: varchar('storage_type').notNull().default('Dry Ambient'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const warehouseMovements = pgTable('warehouse_movements', {
  id: uuid('id').defaultRandom().primaryKey(),
  warehouseId: uuid('warehouse_id')
    .notNull()
    .references(() => warehouses.id),
  operatorId: uuid('operator_id')
    .notNull()
    .references(() => profiles.id),
  movementType: varchar('movement_type').notNull().default('intake'),
  cropName: varchar('crop_name').notNull(),
  grade: varchar('grade').notNull().default('Grade A'),
  quantityKg: numeric('quantity_kg').notNull(),
  sourceOrDestination: varchar('source_or_destination').notNull().default(''),
  notes: text('notes').notNull().default(''),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

export const supplierProducts = pgTable('supplier_products', {
  id: uuid('id').defaultRandom().primaryKey(),
  supplierId: uuid('supplier_id')
    .notNull()
    .references(() => profiles.id),
  name: varchar('name').notNull(),
  category: varchar('category').notNull(),
  unit: varchar('unit').notNull().default('bag'),
  pricePerUnit: numeric('price_per_unit').notNull(),
  currency: varchar('currency').notNull().default('USD'),
  stockQuantity: integer('stock_quantity').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  description: text('description').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const supplierOrders = pgTable('supplier_orders', {
  id: uuid('id').defaultRandom().primaryKey(),
  supplierId: uuid('supplier_id')
    .notNull()
    .references(() => profiles.id),
  productId: uuid('product_id')
    .notNull()
    .references(() => supplierProducts.id),
  buyerId: uuid('buyer_id').references(() => profiles.id),
  buyerName: varchar('buyer_name').notNull(),
  quantity: integer('quantity').notNull(),
  totalAmount: numeric('total_amount').notNull(),
  currency: varchar('currency').notNull().default('USD'),
  deliveryLocation: varchar('delivery_location').notNull().default(''),
  deliveryStatus: varchar('delivery_status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const vehicles = pgTable('vehicles', {
  id: uuid('id').defaultRandom().primaryKey(),
  transporterId: uuid('transporter_id')
    .notNull()
    .references(() => profiles.id),
  vehicleName: varchar('vehicle_name').notNull(),
  vehicleType: varchar('vehicle_type').notNull(),
  registrationNumber: varchar('registration_number').notNull().default(''),
  carryingCapacity: numeric('carrying_capacity').notNull().default('0'),
  capacityUnit: varchar('capacity_unit').notNull().default('tons'),
  operatingArea: varchar('operating_area').notNull().default(''),
  availabilityStatus: varchar('availability_status').notNull().default('available'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// farmCrops is declared above listings to satisfy FK topological ordering.

export const extensionRecords = pgTable('extension_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  officerId: uuid('officer_id')
    .notNull()
    .references(() => profiles.id),
  recordType: varchar('record_type').notNull().default('advisory'),
  countyId: uuid('county_id').references(() => counties.id),
  districtName: varchar('district_name').notNull().default(''),
  subjectName: varchar('subject_name').notNull(),
  cropOrTopic: varchar('crop_or_topic').notNull().default('All Crops'),
  attendeesCount: integer('attendees_count').notNull().default(0),
  severity: varchar('severity').notNull().default('Advisory'),
  status: varchar('status').notNull().default('published'),
  notes: text('notes').notNull().default(''),
  recordedDate: varchar('recorded_date').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cooperatives = pgTable('cooperatives', {
  id: uuid('id').defaultRandom().primaryKey(),
  adminUserId: uuid('admin_user_id')
    .notNull()
    .references(() => profiles.id),
  name: varchar('name').notNull(),
  countyId: uuid('county_id').references(() => counties.id),
  districtName: varchar('district_name').notNull().default(''),
  communityName: varchar('community_name').notNull().default(''),
  focusCommodities: varchar('focus_commodities').notNull().default(''),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const cooperativeMembers = pgTable('cooperative_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  cooperativeId: uuid('cooperative_id')
    .notNull()
    .references(() => cooperatives.id),
  memberName: varchar('member_name').notNull(),
  phone: varchar('phone').notNull().default(''),
  farmLocation: varchar('farm_location').notNull().default(''),
  primaryCrops: varchar('primary_crops').notNull().default(''),
  contributedQuantity: numeric('contributed_quantity').notNull().default('0'),
  unit: varchar('unit').notNull().default('kg'),
  payoutAmount: numeric('payout_amount').notNull().default('0'),
  status: varchar('status').notNull().default('active'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => profiles.id),
  title: varchar('title').notNull(),
  body: text('body').notNull(),
  category: varchar('category').notNull().default('system'),
  linkType: varchar('link_type').notNull().default(''),
  linkId: varchar('link_id').notNull().default(''),
  linkSection: varchar('link_section').notNull().default(''),
  dedupeKey: varchar('dedupe_key'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').references(() => profiles.id),
  action: varchar('action').notNull(),
  targetType: varchar('target_type').notNull(),
  targetId: varchar('target_id').notNull().default(''),
  metadata: jsonb('metadata').notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const marketPriceObservations = pgTable('market_price_observations', {
  id: uuid('id').defaultRandom().primaryKey(),
  productName: varchar('product_name').notNull(),
  categorySlug: varchar('category_slug').notNull().default('grains-cereals'),
  countyId: uuid('county_id').references(() => counties.id),
  marketLocation: varchar('market_location').notNull().default(''),
  pricePerUnit: numeric('price_per_unit').notNull(),
  unit: varchar('unit').notNull().default('kg'),
  currency: varchar('currency').notNull().default('USD'),
  observationDate: varchar('observation_date').notNull(),
  sourceName: varchar('source_name').notNull().default(''),
  verificationStatus: varchar('verification_status').notNull().default('submitted'),
  notes: text('notes').notNull().default(''),
  submittedById: uuid('submitted_by_id').references(() => profiles.id),
  verifiedById: uuid('verified_by_id').references(() => profiles.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const contactEnquiries = pgTable('contact_enquiries', {
  id: uuid('id').defaultRandom().primaryKey(),
  fullName: varchar('full_name').notNull(),
  email: varchar('email').notNull(),
  phone: varchar('phone').notNull().default(''),
  category: varchar('category').notNull().default('Platform Coordination'),
  subject: varchar('subject').notNull(),
  message: text('message').notNull(),
  status: varchar('status').notNull().default('open'),
  reviewedById: uuid('reviewed_by_id').references(() => profiles.id),
  adminNotes: text('admin_notes').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const teamMembers = pgTable('team_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: varchar('slug').notNull(),
  fullName: varchar('full_name').notNull(),
  roleTitle: varchar('role_title').notNull(),
  department: varchar('department').notNull().default(''),
  bio: text('bio').notNull().default(''),
  photoData: text('photo_data'),
  photoMime: varchar('photo_mime', { length: 64 }),
  photoUpdatedAt: timestamp('photo_updated_at', { withTimezone: true }),
  publicEmail: varchar('public_email').notNull().default(''),
  publicPhone: varchar('public_phone').notNull().default(''),
  contactUrl: varchar('contact_url').notNull().default(''),
  showEmail: boolean('show_email').notNull().default(false),
  showPhone: boolean('show_phone').notNull().default(false),
  showContactUrl: boolean('show_contact_url').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const commissionPolicies = pgTable('commission_policies', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name').notNull(),
  ratePercent: numeric('rate_percent').notNull(),
  minCommissionUsd: numeric('min_commission_usd').notNull().default('0'),
  maxCommissionUsd: numeric('max_commission_usd'),
  applicableTransactionTypes: jsonb('applicable_transaction_types')
    .notNull()
    .default(['produce_sale']),
  appliesToNewOnly: boolean('applies_to_new_only').notNull().default(true),
  effectiveFrom: timestamp('effective_from', { withTimezone: true }).notNull().defaultNow(),
  notes: text('notes').notNull().default(''),
  isActive: boolean('is_active').notNull().default(false),
  isTest: boolean('is_test').notNull().default(false),
  createdById: uuid('created_by_id').references(() => profiles.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const commissions = pgTable('commissions', {
  id: uuid('id').defaultRandom().primaryKey(),
  commissionCode: varchar('commission_code').notNull(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id),
  buyerId: uuid('buyer_id')
    .notNull()
    .references(() => profiles.id),
  farmerId: uuid('farmer_id')
    .notNull()
    .references(() => profiles.id),
  policyId: uuid('policy_id').references(() => commissionPolicies.id),
  grossOrderValue: numeric('gross_order_value').notNull(),
  ratePercent: numeric('rate_percent').notNull(),
  commissionAmount: numeric('commission_amount').notNull(),
  calculationBasis: text('calculation_basis').notNull().default(''),
  currency: varchar('currency').notNull().default('USD'),
  status: varchar('status').notNull().default('not_yet_due'),
  merchantPaymentMethod: varchar('merchant_payment_method').notNull().default(''),
  merchantAccountRef: varchar('merchant_account_ref').notNull().default(''),
  transactionReference: varchar('transaction_reference').notNull().default(''),
  paymentDate: varchar('payment_date').notNull().default(''),
  evidenceData: text('evidence_data'),
  evidenceMime: varchar('evidence_mime'),
  reportedAt: timestamp('reported_at', { withTimezone: true }),
  confirmedById: uuid('confirmed_by_id').references(() => profiles.id),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  notes: text('notes').notNull().default(''),
  historyJson: jsonb('history_json').notNull().default([]),
  isTest: boolean('is_test').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const receipts = pgTable('receipts', {
  id: uuid('id').defaultRandom().primaryKey(),
  receiptNumber: varchar('receipt_number').notNull(),
  receiptType: varchar('receipt_type').notNull(),
  orderId: uuid('order_id').references(() => orders.id),
  paymentId: uuid('payment_id').references(() => payments.id),
  commissionId: uuid('commission_id').references(() => commissions.id),
  payerId: uuid('payer_id')
    .notNull()
    .references(() => profiles.id),
  payeeId: uuid('payee_id')
    .notNull()
    .references(() => profiles.id),
  amount: numeric('amount').notNull(),
  currency: varchar('currency').notNull().default('USD'),
  paymentMethod: varchar('payment_method').notNull().default(''),
  transactionReference: varchar('transaction_reference').notNull().default(''),
  paymentDate: varchar('payment_date').notNull().default(''),
  verificationStatus: varchar('verification_status').notNull(),
  description: text('description').notNull().default(''),
  snapshotJson: jsonb('snapshot_json').notNull().default({}),
  issuedById: uuid('issued_by_id').references(() => profiles.id),
  isTest: boolean('is_test').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const conversations = pgTable('conversations', {
  id: uuid('id').defaultRandom().primaryKey(),
  contextType: varchar('context_type').notNull(),
  contextId: uuid('context_id').notNull(),
  participantAId: uuid('participant_a_id')
    .notNull()
    .references(() => profiles.id),
  participantBId: uuid('participant_b_id')
    .notNull()
    .references(() => profiles.id),
  subject: varchar('subject').notNull().default(''),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
  isTest: boolean('is_test').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const messages = pgTable('messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  conversationId: uuid('conversation_id')
    .notNull()
    .references(() => conversations.id),
  senderId: uuid('sender_id')
    .notNull()
    .references(() => profiles.id),
  recipientId: uuid('recipient_id')
    .notNull()
    .references(() => profiles.id),
  body: text('body').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at', { withTimezone: true }),
  reportedById: uuid('reported_by_id').references(() => profiles.id),
  reportReason: text('report_reason').notNull().default(''),
  moderationStatus: varchar('moderation_status').notNull().default('clean'),
  moderatedById: uuid('moderated_by_id').references(() => profiles.id),
  moderationNotes: text('moderation_notes').notNull().default(''),
  isTest: boolean('is_test').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const analyticsEvents = pgTable('analytics_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  eventType: varchar('event_type').notNull(),
  listingId: uuid('listing_id').references(() => listings.id),
  actorId: uuid('actor_id').references(() => profiles.id),
  countyId: uuid('county_id').references(() => counties.id),
  isTest: boolean('is_test').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const paymentProviderConfigs = pgTable('payment_provider_configs', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerCode: varchar('provider_code').notNull(),
  displayName: varchar('display_name').notNull(),
  mode: varchar('mode').notNull().default('disabled'),
  isEnabled: boolean('is_enabled').notNull().default(false),
  merchantName: varchar('merchant_name').notNull().default(''),
  merchantCode: varchar('merchant_code').notNull().default(''),
  instructions: text('instructions').notNull().default(''),
  updatedById: uuid('updated_by_id').references(() => profiles.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

