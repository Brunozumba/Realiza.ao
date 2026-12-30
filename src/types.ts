export type EventCategory =
  | 'Música'
  | 'Festivais'
  | 'Teatro & Cultura'
  | 'Conferências'
  | 'Desporto';

export type TierStockStatus = 'ATIVO' | 'ESGOTADO' | 'PAUSADO';

export type SoldOutAction = 'SOLD_OUT_ONLY' | 'WAITLIST' | 'WHATSAPP_CONTACT';

export interface EventSalesConfig {
  limite_alerta_escassez: number;
  scarcityUnit: 'units' | 'percent';
  mostrar_quantidade_exata: boolean;
  texto_cta_escassez: string;
  acao_quando_esgotado: SoldOutAction;
  whatsappContact?: string;
  contactLabel?: string;
}

export interface TicketTier {
  id: string;
  name: string;
  description: string;
  priceKz: number;
  previousPriceKz?: number;
  priceUpdatedAt?: string;
  ticketBannerUrl?: string;
  capacity: number;
  sold: number;
  quantidade_total?: number;
  quantidade_vendida?: number;
  quantidade_reservada?: number;
  status?: TierStockStatus;
  perks: string[];
}

export interface TicketEvent {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: EventCategory;
  dateLabel: string;
  isoDate: string;
  timeLabel: string;
  doorsOpen: string;
  venue: string;
  city: string;
  organizer: string;
  ownerUserId?: string;
  imageUrl: string;
  bannerUrl?: string;
  featured?: boolean;
  ageRating: string;
  description: string;
  highlights: string[];
  salesConfig?: EventSalesConfig;
  tiers: TicketTier[];
}

export type ResaleDeliveryType = 'Transferência Digital' | 'QR Code Verificado';

export interface ResaleListing {
  id: string;
  eventId: string;
  tierId: string;
  tierName: string;
  ticketType: 'Inteira' | 'Meia / Estudante' | 'VIP' | 'Camarote';
  sellerName: string;
  sellerRating: number;
  sellerSalesCount: number;
  sellerPhone: string;
  sellerVerified: boolean;
  isUserListing?: boolean;
  deliveryType: ResaleDeliveryType;
  faceValueKz: number;
  priceKz: number;
  previousPriceKz?: number;
  priceUpdatedAt?: string;
  ticketArtworkUrl?: string;
  quantityAvailable: number;
  quantityInitial: number;
  notes?: string;
  status: 'ACTIVE' | 'SOLD' | 'PAUSED';
  createdAt: string;
}

export interface SellerEscrowEntry {
  id: string;
  listingId: string;
  orderId: string;
  eventTitle: string;
  tierName: string;
  quantity: number;
  grossKz: number;
  platformFeeKz: number;
  netPayoutKz: number;
  sellerPhone: string;
  status: 'IN_ESCROW' | 'RELEASED' | 'WITHDRAWN';
  createdAt: string;
  releaseEstimate: string;
}

export interface CartItem {
  eventId: string;
  eventTitle: string;
  eventDate: string;
  eventVenue: string;
  eventCity: string;
  eventImageUrl: string;
  tierId: string;
  tierName: string;
  unitPriceKz: number;
  quantity: number;
  source?: 'official' | 'resale';
  resaleListingId?: string;
  sellerName?: string;
}

export type PaymentMethod = 'mcx_express' | 'mcx_reference';

export type PaymentStatus = 'PENDING' | 'AUTHORIZED' | 'DECLINED' | 'EXPIRED';

export type TicketValidationStatus = 'VALIDO' | 'USADO' | 'CANCELADO';

export interface IssuedTicket {
  id: string;
  qrToken?: string;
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
  status?: TicketValidationStatus;
  checkedIn: boolean;
  checkedInAt?: string;
  checkedInBy?: string;
  source?: 'official' | 'resale';
  sellerName?: string;
  safeTicketProtected?: boolean;
  ticketBannerUrl?: string;
}

export interface OrderRecord {
  id: string;
  txId: string;
  mcxReference: string;
  entityCode: string;
  method: PaymentMethod;
  status: PaymentStatus;
  totalKz: number;
  serviceFeeKz: number;
  discountKz: number;
  couponCode?: string;
  subtotalKz: number;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  createdAt: string;
  paidAt?: string;
  items: Array<{
    eventId: string;
    eventTitle: string;
    tierId: string;
    tierName: string;
    quantity: number;
    unitPriceKz: number;
    source?: 'official' | 'resale';
    resaleListingId?: string;
    sellerName?: string;
  }>;
  ticketIds: string[];
}

export interface McxTransactionResponse {
  txId: string;
  orderId: string;
  mode: 'live' | 'sandbox';
  method: PaymentMethod;
  status: PaymentStatus;
  amountKz: number;
  subtotalKz: number;
  serviceFeeKz: number;
  discountKz: number;
  couponCode?: string;
  mcxReference: string;
  entityCode: string;
  phoneMasked: string;
  expiresAt: string;
  createdAt: string;
  frameUrl?: string;
  tickets?: IssuedTicket[];
  declineReason?: string;
}

export interface CheckInLog {
  id: string;
  ticketCode: string;
  holderName: string;
  eventId?: string;
  eventTitle: string;
  tierName: string;
  result: 'VALID' | 'ALREADY_USED' | 'INVALID';
  scannedAt: string;
  scannedBy?: string;
  firstUsedAt?: string;
  note: string;
}

export interface TierInventoryRecord {
  eventId: string;
  tierId: string;
  tierName: string;
  ownerUserId?: string;
  quantidade_total: number;
  quantidade_vendida: number;
  quantidade_reservada: number;
  status: TierStockStatus;
  updatedAt: string;
}

export interface WaitlistEntry {
  id: string;
  eventId: string;
  eventTitle: string;
  tierId?: string;
  tierName?: string;
  name: string;
  contact: string;
  createdAt: string;
}

export interface EventCheckInStats {
  eventId: string;
  totalCapacity: number;
  totalSold: number;
  totalReserved: number;
  totalIssued: number;
  totalCheckedIn: number;
  waitlistCount: number;
  tiers: TierInventoryRecord[];
  recentLogs: CheckInLog[];
}

export type UserRole = 'user' | 'organizer' | 'staff' | 'admin' | 'super_admin';
export type UserAccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BLOCKED' | 'BANNED';

export type StaffPermission =
  | 'manage_events'
  | 'manage_campaigns'
  | 'manage_notifications'
  | 'manage_cms'
  | 'manage_partners'
  | 'manage_users'
  | 'view_transactions'
  | 'manage_resales'
  | 'manage_coupons'
  | 'manage_settings'
  | 'view_analytics'
  | 'view_audit';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserAccountStatus;
  statusReason?: string;
  permissions?: StaffPermission[];
  department?: string;
  createdBy?: string;
  createdAt: string;
  lastLoginAt?: string;
}

export type PartnerCategory =
  | 'partner'
  | 'sponsor'
  | 'supporter'
  | 'client_company';

export interface PlatformPartner {
  id: string;
  name: string;
  category: PartnerCategory;
  sector?: string;
  description?: string;
  logoUrl?: string;
  websiteUrl?: string;
  featured: boolean;
  active: boolean;
  createdAt: string;
}

export interface PlatformTestimonial {
  id: string;
  authorName: string;
  authorRole: string;
  companyName: string;
  quote: string;
  impactHighlight?: string;
  rating: number;
  avatarUrl?: string;
  featured: boolean;
  active: boolean;
  createdAt: string;
}

export interface PlatformCoupon {
  code: string;
  discountRate: number;
  active: boolean;
  createdAt: string;
}

export interface PlatformSettings {
  serviceFeeRate: number;
  mcxEntityCode: string;
  mcxMode: 'live' | 'sandbox';
  maintenanceNotice: string;
}

export type AuditSeverity = 'info' | 'warning' | 'security' | 'error';

export type AuditCategory =
  | 'auth'
  | 'users'
  | 'events'
  | 'payments'
  | 'cms'
  | 'notifications'
  | 'campaigns'
  | 'security'
  | 'system';

export interface AdminAuditEntry {
  id: string;
  actorEmail: string;
  action: string;
  target: string;
  severity?: AuditSeverity;
  category?: AuditCategory;
  createdAt: string;
}

export type NotificationType = 'info' | 'promo' | 'warning' | 'urgent';
export type NotificationAudience = 'all' | 'users' | 'organizers' | 'specific';

export interface SystemNotification {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  audience: NotificationAudience;
  targetUserId?: string;
  targetUserEmail?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  active: boolean;
  readByUserIds: string[];
  createdBy: string;
  createdAt: string;
}

export type SiteContentMap = Record<string, string>;

export interface PageVisitRecord {
  id: string;
  sessionId: string;
  page: string;
  path: string;
  eventId?: string;
  userId?: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  referrer?: string;
  createdAt: string;
}

export interface SystemAnalyticsSummary {
  totalVisits: number;
  uniqueVisitors: number;
  visitsToday: number;
  visitsLast7Days: number;
  dailySeries: Array<{ date: string; label: string; visits: number; unique: number }>;
  topPages: Array<{ page: string; label: string; visits: number; sharePct: number }>;
  devices: Array<{ device: 'desktop' | 'mobile' | 'tablet'; label: string; count: number; pct: number }>;
  recentVisits: PageVisitRecord[];
}

export interface ServerTransactionSummary {
  txId: string;
  orderId: string;
  mode: 'live' | 'sandbox';
  method: PaymentMethod;
  status: PaymentStatus;
  amountKz: number;
  subtotalKz: number;
  serviceFeeKz: number;
  discountKz: number;
  couponCode?: string;
  mcxReference: string;
  phoneMasked: string;
  buyerName: string;
  buyerEmail: string;
  itemCount: number;
  createdAt: string;
  paidAt?: string;
}

export interface AdminOverviewResponse {
  actor?: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    permissions: StaffPermission[];
    department?: string;
  };
  users: AuthUser[];
  transactions: ServerTransactionSummary[];
  coupons: PlatformCoupon[];
  settings: PlatformSettings;
  auditLogs: AdminAuditEntry[];
  partners: PlatformPartner[];
  testimonials: PlatformTestimonial[];
  campaigns?: PromoCampaign[];
  notifications?: SystemNotification[];
  siteContent?: SiteContentMap;
  analytics?: SystemAnalyticsSummary;
}

export type PromoCreativeKind =
  | 'banner'
  | 'flyer'
  | 'popup'
  | 'ticker'
  | 'floating_card'
  | 'cta_bar'
  | 'ad_spotlight';

export type PromoTargetScreen =
  | 'all'
  | 'home'
  | 'event_detail'
  | 'agenda_ofertas'
  | 'user_dashboard';

export type PromoBehavior =
  | 'slide'
  | 'fade'
  | 'stretch'
  | 'float'
  | 'zoom'
  | 'sticky_bar';

export type PromoAccentTone = 'orange' | 'dark' | 'blue';

export interface PromoCampaign {
  id: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  targetEventId?: string;
  externalUrl?: string;
  imageUrl?: string;
  kind: PromoCreativeKind;
  targetScreen: PromoTargetScreen;
  behavior: PromoBehavior;
  accentTone: PromoAccentTone;
  autoHideSeconds?: number;
  impressions?: number;
  clicks?: number;
  active: boolean;
  createdAt: string;
}


