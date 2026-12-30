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
  qrToken: string;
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
  status: 'VALIDO' | 'USADO' | 'CANCELADO';
  checkedIn: boolean;
  checkedInAt?: string;
  checkedInBy?: string;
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
  statusReason: text('status_reason'),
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
  severity: text('severity').notNull().default('info'),
  category: text('category').notNull().default('system'),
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

export const ticketInventoryTable = pgTable('ticket_inventory', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  tierId: text('tier_id').notNull(),
  tierName: text('tier_name').notNull(),
  ownerUserId: text('owner_user_id'),
  quantidadeTotal: integer('quantidade_total').notNull(),
  quantidadeVendida: integer('quantidade_vendida').notNull().default(0),
  quantidadeReservada: integer('quantidade_reservada').notNull().default(0),
  status: text('status').notNull().default('ATIVO'),
  updatedAt: text('updated_at').notNull(),
});

export const issuedTicketsTable = pgTable('issued_tickets', {
  id: text('id').primaryKey(),
  qrToken: text('qr_token').notNull().unique(),
  code: text('code').notNull().unique(),
  signature: text('signature').notNull(),
  orderId: text('order_id').notNull(),
  mcxReference: text('mcx_reference').notNull(),
  eventId: text('event_id').notNull(),
  eventTitle: text('event_title').notNull(),
  eventDate: text('event_date').notNull(),
  eventVenue: text('event_venue').notNull(),
  eventCity: text('event_city').notNull(),
  tierId: text('tier_id').notNull(),
  tierName: text('tier_name').notNull(),
  unitPriceKz: integer('unit_price_kz').notNull(),
  holderName: text('holder_name').notNull(),
  holderEmail: text('holder_email').notNull(),
  holderPhone: text('holder_phone').notNull(),
  status: text('status').notNull().default('VALIDO'),
  issuedAt: text('issued_at').notNull(),
  checkedInAt: text('checked_in_at'),
  checkedInBy: text('checked_in_by'),
  source: text('source').notNull().default('official'),
  sellerName: text('seller_name'),
});

export const checkInLogsTable = pgTable('checkin_logs', {
  id: text('id').primaryKey(),
  ticketCode: text('ticket_code').notNull(),
  holderName: text('holder_name').notNull(),
  eventId: text('event_id'),
  eventTitle: text('event_title').notNull(),
  tierName: text('tier_name').notNull(),
  result: text('result').notNull(),
  scannedAt: text('scanned_at').notNull(),
  scannedBy: text('scanned_by'),
  firstUsedAt: text('first_used_at'),
  note: text('note').notNull(),
});

export const eventWaitlistTable = pgTable('event_waitlist', {
  id: text('id').primaryKey(),
  eventId: text('event_id').notNull(),
  eventTitle: text('event_title').notNull(),
  tierId: text('tier_id'),
  tierName: text('tier_name'),
  name: text('name').notNull(),
  contact: text('contact').notNull(),
  createdAt: text('created_at').notNull(),
});

export const systemNotificationsTable = pgTable('system_notifications', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('info'),
  audience: text('audience').notNull().default('all'),
  targetUserId: text('target_user_id'),
  targetUserEmail: text('target_user_email'),
  ctaLabel: text('cta_label'),
  ctaUrl: text('cta_url'),
  active: boolean('active').notNull().default(true),
  readByUserIds: jsonb('read_by_user_ids').$type<string[]>().notNull().default([]),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

export const siteContentTable = pgTable('site_content', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: text('updated_at').notNull(),
});

export const promoCampaignsTable = pgTable('promo_campaigns', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle'),
  ctaLabel: text('cta_label'),
  targetEventId: text('target_event_id'),
  externalUrl: text('external_url'),
  imageUrl: text('image_url'),
  kind: text('kind').notNull().default('banner'),
  targetScreen: text('target_screen').notNull().default('all'),
  behavior: text('behavior').notNull().default('slide'),
  accentTone: text('accent_tone').notNull().default('orange'),
  autoHideSeconds: integer('auto_hide_seconds').notNull().default(0),
  impressions: integer('impressions').notNull().default(0),
  clicks: integer('clicks').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: text('created_at').notNull(),
});

export const pageVisitsTable = pgTable('page_visits', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  page: text('page').notNull(),
  path: text('path').notNull(),
  eventId: text('event_id'),
  userId: text('user_id'),
  deviceType: text('device_type').notNull().default('desktop'),
  referrer: text('referrer'),
  createdAt: text('created_at').notNull(),
});
