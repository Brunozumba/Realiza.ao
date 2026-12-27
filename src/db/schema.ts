import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
} from 'drizzle-orm/pg-core';

export interface StoredLineItem {
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventVenue: string;
  eventCity: string;
  tierId: string;
  tierName: string;
  unitPriceKz: number;
  quantity: number;
  source: 'official' | 'resale';
  resaleListingId?: string;
  sellerName?: string;
}

export interface StoredSignedTicket {
  id: string;
  code: string;
  signature: string;
  orderId: string;
  mcxReference: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventVenue: string;
  eventCity: string;
  tierId: string;
  tierName: string;
  unitPriceKz: number;
  holderName: string;
  holderEmail: string;
  holderPhone: string;
  issuedAt: string;
  checkedIn: boolean;
  checkedInAt?: string;
  source: 'official' | 'resale';
  sellerName?: string;
  safeTicketProtected: boolean;
}

export const usersTable = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  role: text('role').notNull().default('user'),
  status: text('status').notNull().default('ACTIVE'),
  permissions: jsonb('permissions').$type<string[]>(),
  department: text('department'),
  createdBy: text('created_by'),
  passwordSalt: text('password_salt').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: text('created_at').notNull(),
  lastLoginAt: text('last_login_at'),
});

export const adminCredentialsTable = pgTable('admin_credentials', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  passwordSalt: text('password_salt').notNull(),
  passwordHash: text('password_hash').notNull(),
  claimedAt: text('claimed_at').notNull(),
});

export const revokedTokensTable = pgTable('revoked_tokens', {
  jti: text('jti').primaryKey(),
  expiresAt: text('expires_at').notNull(),
});

export const platformSettingsTable = pgTable('platform_settings', {
  id: text('id').primaryKey(),
  serviceFeeRate: doublePrecision('service_fee_rate').notNull().default(0.05),
  mcxEntityCode: text('mcx_entity_code').notNull().default('00741'),
  maintenanceNotice: text('maintenance_notice').notNull().default(''),
  updatedAt: text('updated_at').notNull(),
});

export const couponsTable = pgTable('coupons', {
  code: text('code').primaryKey(),
  discountRate: doublePrecision('discount_rate').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const transactionsTable = pgTable('transactions', {
  txId: text('tx_id').primaryKey(),
  orderId: text('order_id').notNull().unique(),
  mode: text('mode').notNull(),
  method: text('method').notNull(),
  status: text('status').notNull(),
  subtotalKz: integer('subtotal_kz').notNull(),
  serviceFeeKz: integer('service_fee_kz').notNull(),
  discountKz: integer('discount_kz').notNull().default(0),
  couponCode: text('coupon_code'),
  amountKz: integer('amount_kz').notNull(),
  mcxReference: text('mcx_reference').notNull(),
  entityCode: text('entity_code').notNull(),
  phone: text('phone').notNull(),
  phoneMasked: text('phone_masked').notNull(),
  buyerName: text('buyer_name').notNull(),
  buyerEmail: text('buyer_email').notNull(),
  items: jsonb('items').$type<StoredLineItem[]>().notNull(),
  tickets: jsonb('tickets').$type<StoredSignedTicket[]>(),
  frameUrl: text('frame_url'),
  declineReason: text('decline_reason'),
  createdAt: text('created_at').notNull(),
  expiresAt: text('expires_at').notNull(),
  paidAt: text('paid_at'),
});

export const adminAuditLogsTable = pgTable('admin_audit_logs', {
  id: text('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  action: text('action').notNull(),
  target: text('target').notNull(),
  createdAt: text('created_at').notNull(),
});

export const platformPartnersTable = pgTable('platform_partners', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  sector: text('sector'),
  description: text('description'),
  logoUrl: text('logo_url'),
  websiteUrl: text('website_url'),
  featured: boolean('featured').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const platformTestimonialsTable = pgTable('platform_testimonials', {
  id: text('id').primaryKey(),
  authorName: text('author_name').notNull(),
  authorRole: text('author_role').notNull(),
  companyName: text('company_name').notNull(),
  quote: text('quote').notNull(),
  impactHighlight: text('impact_highlight'),
  rating: integer('rating').notNull().default(5),
  avatarUrl: text('avatar_url'),
  featured: boolean('featured').notNull().default(false),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
});


export const ticketCheckinsTable = pgTable('ticket_checkins', {
  ticketCode: text('ticket_code').primaryKey(),
  transactionId: text('transaction_id').notNull(),
  checkedInBy: text('checked_in_by').notNull(),
  checkedInAt: text('checked_in_at').notNull(),
});
