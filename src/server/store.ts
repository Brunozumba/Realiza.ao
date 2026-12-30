import crypto from 'node:crypto';
import { and, desc, eq, or } from 'drizzle-orm';
import { ensureNeonSchema, getNeonDb, getNeonSql } from '../db/index.ts';
import {
  adminAuditLogsTable,
  adminCredentialsTable,
  checkInLogsTable,
  couponsTable,
  eventWaitlistTable,
  issuedTicketsTable,
  pageVisitsTable,
  platformPartnersTable,
  platformSettingsTable,
  platformTestimonialsTable,
  promoCampaignsTable,
  revokedTokensTable,
  siteContentTable,
  systemNotificationsTable,
  ticketInventoryTable,
  transactionsTable,
  usersTable,
  type StoredLineItem,
  type StoredSignedTicket,
} from '../db/schema.ts';
import { INITIAL_EVENTS } from '../data/events.ts';
import type {
  AuditCategory,
  AuditSeverity,
  CheckInLog,
  EventCheckInStats,
  NotificationAudience,
  NotificationType,
  PageVisitRecord,
  PartnerCategory,
  PlatformPartner,
  PlatformTestimonial,
  PromoAccentTone,
  PromoBehavior,
  PromoCampaign,
  PromoCreativeKind,
  PromoTargetScreen,
  SiteContentMap,
  StaffPermission,
  SystemAnalyticsSummary,
  SystemNotification,
  TierInventoryRecord,
  TierStockStatus,
  UserAccountStatus,
  UserRole,
  WaitlistEntry,
} from '../types.ts';
import { sanitizePermissionsList } from '../utils/rbac.ts';
import { DEFAULT_SITE_CONTENT, VALID_SITE_CONTENT_KEYS } from '../utils/siteContent.ts';

export type {
  AuditCategory,
  AuditSeverity,
  NotificationAudience,
  NotificationType,
  PageVisitRecord,
  PartnerCategory,
  PlatformPartner,
  PlatformTestimonial,
  PromoCampaign,
  SiteContentMap,
  StaffPermission,
  SystemAnalyticsSummary,
  SystemNotification,
  UserAccountStatus,
  UserRole,
};

export interface StoredUser {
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
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt?: string;
}

export interface ClaimedAdminCredential {
  id: string;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  claimedAt: string;
}

export interface CouponRecord {
  code: string;
  discountRate: number;
  active: boolean;
  createdAt: string;
}

export interface PlatformSettingsRecord {
  serviceFeeRate: number;
  mcxEntityCode: string;
  maintenanceNotice: string;
}

export interface AdminAuditEntry {
  id: string;
  actorEmail: string;
  action: string;
  target: string;
  severity: AuditSeverity;
  category: AuditCategory;
  createdAt: string;
}

export interface StoredTransaction {
  txId: string;
  orderId: string;
  mode: 'live' | 'sandbox';
  method: 'mcx_express' | 'mcx_reference';
  status: 'PENDING' | 'AUTHORIZED' | 'DECLINED' | 'EXPIRED';
  subtotalKz: number;
  serviceFeeKz: number;
  discountKz: number;
  couponCode?: string;
  amountKz: number;
  mcxReference: string;
  entityCode: string;
  phone: string;
  phoneMasked: string;
  buyerName: string;
  buyerEmail: string;
  items: StoredLineItem[];
  createdAt: string;
  expiresAt: string;
  paidAt?: string;
  frameUrl?: string;
  declineReason?: string;
  tickets?: StoredSignedTicket[];
}

const MAX_MEMORY_TXS = 500;
const MAX_MEMORY_USERS = 1000;

const INITIAL_PARTNERS: PlatformPartner[] = [
  {
    id: 'prt-emis-mcx',
    name: 'Rede Multicaixa Express',
    category: 'partner',
    sector: 'Pagamentos Digitais',
    description: 'Liquidação imediata em Kwanza e referências de pagamento seguras para todo o país.',
    featured: true,
    active: true,
    createdAt: '2026-12-01T09:00:00.000Z',
  },
  {
    id: 'prt-baia-live',
    name: 'Baía Live Produções',
    category: 'client_company',
    sector: 'Festivais & Concertos',
    description: 'Mais de 45.000 bilhetes emitidos e validados na portaria sem filas com a realiza.ao.',
    featured: true,
    active: true,
    createdAt: '2026-12-02T10:00:00.000Z',
  },
  {
    id: 'prt-kwanza-beverages',
    name: 'Cervejas Atlântico AO',
    category: 'sponsor',
    sector: 'Patrocinador Oficial',
    description: 'Patrocinador principal dos grandes festivais de verão na Marginal e Ilha de Luanda.',
    featured: true,
    active: true,
    createdAt: '2026-12-03T11:00:00.000Z',
  },
  {
    id: 'prt-cultura-luanda',
    name: 'Fórum Cultural de Luanda',
    category: 'supporter',
    sector: 'Apoio Institucional',
    description: 'Apoio institucional à digitalização de espectáculos, teatro e concertos nacionais.',
    featured: true,
    active: true,
    createdAt: '2026-12-04T12:00:00.000Z',
  },
  {
    id: 'prt-angotech-summit',
    name: 'AngoTech Summit',
    category: 'client_company',
    sector: 'Conferências & B2B',
    description: 'Credenciação de 3.200 participantes e gestão de lotes corporativos em tempo real.',
    featured: false,
    active: true,
    createdAt: '2026-12-05T14:00:00.000Z',
  },
  {
    id: 'prt-benguela-arena',
    name: 'Benguela Arena Eventos',
    category: 'client_company',
    sector: 'Recintos & Desporto',
    description: 'Controlo anti-fraude por QR Code assinado em jogos e concertos regionais.',
    featured: false,
    active: true,
    createdAt: '2026-12-06T16:00:00.000Z',
  },
];

const INITIAL_TESTIMONIALS: PlatformTestimonial[] = [
  {
    id: 'tst-baia-live',
    authorName: 'Carlos Mateus',
    authorRole: 'Director de Produção',
    companyName: 'Baía Live Produções',
    quote:
      'Reduzimos o tempo de entrada na portaria em mais de 70% e esgotámos 3 lotes em 48 horas com pagamento directo no Multicaixa Express.',
    impactHighlight: '+70% rapidez na portaria',
    rating: 5,
    featured: true,
    active: true,
    createdAt: '2026-12-08T10:00:00.000Z',
  },
  {
    id: 'tst-angotech',
    authorName: 'Helena Domingos',
    authorRole: 'Coordenadora de Eventos',
    companyName: 'AngoTech Summit',
    quote:
      'A realiza.ao permitiu-nos ajustar preços por lote, acompanhar vendas ao segundo e oferecer revenda segura sem bilhetes duplicados.',
    impactHighlight: '0 bilhetes duplicados',
    rating: 5,
    featured: true,
    active: true,
    createdAt: '2026-12-10T11:30:00.000Z',
  },
  {
    id: 'tst-teatro-luanda',
    authorName: 'João Baptista',
    authorRole: 'Gestor Cultural',
    companyName: 'Companhia Atlântico Teatro',
    quote:
      'Os nossos espectadores compram em segundos pelo telemóvel e os relatórios financeiros facilitaram completamente o fecho de bilheteira.',
    impactHighlight: '3x mais vendas online',
    rating: 5,
    featured: true,
    active: true,
    createdAt: '2026-12-12T15:15:00.000Z',
  },
];

function parseUserRole(raw: string | null | undefined): UserRole {
  if (
    raw === 'organizer' ||
    raw === 'staff' ||
    raw === 'admin' ||
    raw === 'super_admin'
  ) {
    return raw;
  }
  return 'user';
}

function parsePartnerCategory(raw: string | null | undefined): PartnerCategory {
  if (
    raw === 'partner' ||
    raw === 'sponsor' ||
    raw === 'supporter' ||
    raw === 'client_company'
  ) {
    return raw;
  }
  return 'partner';
}

function parseUserStatus(raw: string | null | undefined): UserAccountStatus {
  if (raw === 'SUSPENDED' || raw === 'BLOCKED' || raw === 'BANNED') return raw;
  return 'ACTIVE';
}

function parseAuditSeverity(raw: string | null | undefined): AuditSeverity {
  if (raw === 'warning' || raw === 'security' || raw === 'error') return raw;
  return 'info';
}

function parseAuditCategory(raw: string | null | undefined): AuditCategory {
  if (
    raw === 'auth' ||
    raw === 'users' ||
    raw === 'events' ||
    raw === 'payments' ||
    raw === 'cms' ||
    raw === 'notifications' ||
    raw === 'campaigns' ||
    raw === 'security'
  ) {
    return raw;
  }
  return 'system';
}

const INITIAL_CAMPAIGNS: PromoCampaign[] = [
  {
    id: 'cmp-user-panel-banner',
    title: 'Use o cupão BUYTICKET10 e ganhe 10% OFF nos próximos eventos em Luanda',
    subtitle: 'Válido para pagamentos instantâneos via Multicaixa Express e revenda SafeTicket.',
    ctaLabel: 'Ver Festival Baía',
    targetEventId: 'evt-sons-da-baia',
    imageUrl: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
    kind: 'banner',
    targetScreen: 'user_dashboard',
    behavior: 'stretch',
    accentTone: 'dark',
    autoHideSeconds: 0,
    impressions: 0,
    clicks: 0,
    active: true,
    createdAt: '2026-12-20T10:00:00.000Z',
  },
  {
    id: 'cmp-home-popup-demo',
    title: 'Novos lotes VIP libertados para o Festival Sons da Baía',
    subtitle: 'Active esta campanha no Painel Admin para exibir o popup promocional na tela inicial.',
    ctaLabel: 'Explorar bilhetes',
    targetEventId: 'evt-sons-da-baia',
    imageUrl: '/src/assets/images/hero_luanda_festival_1797204352361.jpg',
    kind: 'popup',
    targetScreen: 'home',
    behavior: 'zoom',
    accentTone: 'orange',
    autoHideSeconds: 0,
    impressions: 0,
    clicks: 0,
    active: false,
    createdAt: '2026-12-21T12:00:00.000Z',
  },
];

const INITIAL_NOTIFICATIONS: SystemNotification[] = [
  {
    id: 'ntf-welcome-safeticket',
    title: 'Proteção Anti-Clonagem SafeTicket Activa',
    message:
      'Todos os bilhetes emitidos na realiza.ao possuem QR Code criptográfico único verificado na portaria em tempo real.',
    type: 'info',
    audience: 'all',
    active: true,
    readByUserIds: [],
    createdBy: 'sistema@realiza.ao',
    createdAt: '2026-12-22T09:00:00.000Z',
  },
];

const PAGE_LABELS: Record<string, string> = {
  eventos: 'Página Inicial / Eventos',
  event_detail: 'Detalhe do Evento',
  agenda: 'Agenda',
  ofertas: 'Ofertas & Revenda',
  'como-funciona': 'Como Funciona',
  conta: 'Painel do Utilizador',
};

export function createDataStore(initialMcxEntityCode: string) {
  // In-memory fallback used ONLY when DATABASE_URL is not configured (e.g. local preview)
  const memUsers = new Map<string, StoredUser>();
  const memUserEmailIndex = new Map<string, string>();
  let memClaimedAdmin: ClaimedAdminCredential | null = null;
  const memRevokedTokens = new Set<string>();
  const memAuditLogs: AdminAuditEntry[] = [];
  const memTransactions = new Map<string, StoredTransaction>();
  const memPartners = new Map<string, PlatformPartner>(
    INITIAL_PARTNERS.map((p) => [p.id, p])
  );
  const memTestimonials = new Map<string, PlatformTestimonial>(
    INITIAL_TESTIMONIALS.map((t) => [t.id, t])
  );
  const memCampaigns = new Map<string, PromoCampaign>(
    INITIAL_CAMPAIGNS.map((c) => [c.id, c])
  );
  const memNotifications = new Map<string, SystemNotification>(
    INITIAL_NOTIFICATIONS.map((n) => [n.id, n])
  );
  const memSiteContent = new Map<string, string>(
    Object.entries(DEFAULT_SITE_CONTENT)
  );
  const memPageVisits: PageVisitRecord[] = [];
  const memInventory = new Map<string, TierInventoryRecord>();
  const memIssuedTickets = new Map<string, StoredSignedTicket>();
  const memCheckInLogs: CheckInLog[] = [];
  const memWaitlist: WaitlistEntry[] = [];
  let dbSeededShowcase = false;
  let dbSeededInventory = false;
  let dbSeededCmsAndCampaigns = false;

  // Seed initial catalog inventory in memory
  const seedTime = new Date().toISOString();
  for (const evt of INITIAL_EVENTS) {
    for (const tier of evt.tiers) {
      const total = tier.quantidade_total ?? tier.capacity;
      const sold = tier.quantidade_vendida ?? tier.sold;
      const status: TierStockStatus =
        tier.status === 'PAUSADO'
          ? 'PAUSADO'
          : sold >= total
            ? 'ESGOTADO'
            : 'ATIVO';
      memInventory.set(`${evt.id}::${tier.id}`, {
        eventId: evt.id,
        tierId: tier.id,
        tierName: tier.name,
        ownerUserId: evt.ownerUserId,
        quantidade_total: total,
        quantidade_vendida: sold,
        quantidade_reservada: 0,
        status,
        updatedAt: seedTime,
      });
    }
  }

  // Serialized async mutex to prevent race conditions in single-process / in-memory fallback
  let inventoryMutexChain: Promise<unknown> = Promise.resolve();
  function withInventoryMutex<T>(fn: () => Promise<T>): Promise<T> {
    const next = inventoryMutexChain.then(fn, fn);
    inventoryMutexChain = next.catch(() => {});
    return next;
  }

  function parseStockStatus(raw: string | null | undefined, total: number, sold: number, reserved: number): TierStockStatus {
    if (raw === 'PAUSADO') return 'PAUSADO';
    if (sold + reserved >= total || raw === 'ESGOTADO') return 'ESGOTADO';
    return 'ATIVO';
  }

  const memSettings: PlatformSettingsRecord = {
    serviceFeeRate: 0.05,
    mcxEntityCode: initialMcxEntityCode,
    maintenanceNotice: '',
  };
  const memCoupons = new Map<string, CouponRecord>([
    [
      'BUYTICKET10',
      {
        code: 'BUYTICKET10',
        discountRate: 0.1,
        active: true,
        createdAt: '2026-12-01T09:00:00.000Z',
      },
    ],
    [
      'SAFETICKET5',
      {
        code: 'SAFETICKET5',
        discountRate: 0.05,
        active: true,
        createdAt: '2026-12-01T09:00:00.000Z',
      },
    ],
  ]);

  async function readyDb() {
    const db = getNeonDb();
    if (!db) return null;
    try {
      await ensureNeonSchema(initialMcxEntityCode);
      if (!dbSeededShowcase) {
        dbSeededShowcase = true;
        const existingPartners = await db
          .select({ id: platformPartnersTable.id })
          .from(platformPartnersTable)
          .limit(1);
        if (existingPartners.length === 0) {
          for (const partner of INITIAL_PARTNERS) {
            await db
              .insert(platformPartnersTable)
              .values({
                id: partner.id,
                name: partner.name,
                category: partner.category,
                sector: partner.sector || null,
                description: partner.description || null,
                logoUrl: partner.logoUrl || null,
                websiteUrl: partner.websiteUrl || null,
                featured: partner.featured,
                active: partner.active,
                createdAt: partner.createdAt,
              })
              .onConflictDoNothing({ target: platformPartnersTable.id });
          }
        }
        const existingTestimonials = await db
          .select({ id: platformTestimonialsTable.id })
          .from(platformTestimonialsTable)
          .limit(1);
        if (existingTestimonials.length === 0) {
          for (const tst of INITIAL_TESTIMONIALS) {
            await db
              .insert(platformTestimonialsTable)
              .values({
                id: tst.id,
                authorName: tst.authorName,
                authorRole: tst.authorRole,
                companyName: tst.companyName,
                quote: tst.quote,
                impactHighlight: tst.impactHighlight || null,
                rating: tst.rating,
                avatarUrl: tst.avatarUrl || null,
                featured: tst.featured,
                active: tst.active,
                createdAt: tst.createdAt,
              })
              .onConflictDoNothing({ target: platformTestimonialsTable.id });
          }
        }
      }
      if (!dbSeededInventory) {
        dbSeededInventory = true;
        const nowIso = new Date().toISOString();
        for (const evt of INITIAL_EVENTS) {
          for (const tier of evt.tiers) {
            const total = tier.quantidade_total ?? tier.capacity;
            const sold = tier.quantidade_vendida ?? tier.sold;
            const status: TierStockStatus =
              tier.status === 'PAUSADO'
                ? 'PAUSADO'
                : sold >= total
                  ? 'ESGOTADO'
                  : 'ATIVO';
            await db
              .insert(ticketInventoryTable)
              .values({
                id: `${evt.id}::${tier.id}`,
                eventId: evt.id,
                tierId: tier.id,
                tierName: tier.name,
                ownerUserId: evt.ownerUserId || null,
                quantidadeTotal: total,
                quantidadeVendida: sold,
                quantidadeReservada: 0,
                status,
                updatedAt: nowIso,
              })
              .onConflictDoNothing({ target: ticketInventoryTable.id });
          }
        }
      }
      if (!dbSeededCmsAndCampaigns) {
        dbSeededCmsAndCampaigns = true;
        const existingCampaigns = await db
          .select({ id: promoCampaignsTable.id })
          .from(promoCampaignsTable)
          .limit(1);
        if (existingCampaigns.length === 0) {
          for (const cmp of INITIAL_CAMPAIGNS) {
            await db
              .insert(promoCampaignsTable)
              .values({
                id: cmp.id,
                title: cmp.title,
                subtitle: cmp.subtitle || null,
                ctaLabel: cmp.ctaLabel || null,
                targetEventId: cmp.targetEventId || null,
                externalUrl: cmp.externalUrl || null,
                imageUrl: cmp.imageUrl || null,
                kind: cmp.kind,
                targetScreen: cmp.targetScreen,
                behavior: cmp.behavior,
                accentTone: cmp.accentTone,
                autoHideSeconds: cmp.autoHideSeconds || 0,
                impressions: cmp.impressions || 0,
                clicks: cmp.clicks || 0,
                active: cmp.active,
                createdAt: cmp.createdAt,
              })
              .onConflictDoNothing({ target: promoCampaignsTable.id });
          }
        }
        const existingNotifications = await db
          .select({ id: systemNotificationsTable.id })
          .from(systemNotificationsTable)
          .limit(1);
        if (existingNotifications.length === 0) {
          for (const ntf of INITIAL_NOTIFICATIONS) {
            await db
              .insert(systemNotificationsTable)
              .values({
                id: ntf.id,
                title: ntf.title,
                message: ntf.message,
                type: ntf.type,
                audience: ntf.audience,
                targetUserId: ntf.targetUserId || null,
                targetUserEmail: ntf.targetUserEmail || null,
                ctaLabel: ntf.ctaLabel || null,
                ctaUrl: ntf.ctaUrl || null,
                active: ntf.active,
                readByUserIds: ntf.readByUserIds,
                createdBy: ntf.createdBy,
                createdAt: ntf.createdAt,
              })
              .onConflictDoNothing({ target: systemNotificationsTable.id });
          }
        }
      }
      return db;
    } catch (error) {
      dbSeededShowcase = false;
      dbSeededInventory = false;
      dbSeededCmsAndCampaigns = false;
      console.error('Database initialization failed:', error);
      throw new Error('Falha ao conectar à base de dados.', { cause: error });
    }
  }

  function mapDbUser(row: typeof usersTable.$inferSelect): StoredUser {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: parseUserRole(row.role),
      status: parseUserStatus(row.status),
      statusReason: row.statusReason || undefined,
      permissions: sanitizePermissionsList(row.permissions),
      department: row.department || undefined,
      createdBy: row.createdBy || undefined,
      passwordSalt: row.passwordSalt,
      passwordHash: row.passwordHash,
      createdAt: row.createdAt,
      lastLoginAt: row.lastLoginAt || undefined,
    };
  }

  function mapDbPartner(row: typeof platformPartnersTable.$inferSelect): PlatformPartner {
    return {
      id: row.id,
      name: row.name,
      category: parsePartnerCategory(row.category),
      sector: row.sector || undefined,
      description: row.description || undefined,
      logoUrl: row.logoUrl || undefined,
      websiteUrl: row.websiteUrl || undefined,
      featured: Boolean(row.featured),
      active: Boolean(row.active),
      createdAt: row.createdAt,
    };
  }

  function mapDbTestimonial(
    row: typeof platformTestimonialsTable.$inferSelect
  ): PlatformTestimonial {
    return {
      id: row.id,
      authorName: row.authorName,
      authorRole: row.authorRole,
      companyName: row.companyName,
      quote: row.quote,
      impactHighlight: row.impactHighlight || undefined,
      rating: Math.min(5, Math.max(1, Number(row.rating) || 5)),
      avatarUrl: row.avatarUrl || undefined,
      featured: Boolean(row.featured),
      active: Boolean(row.active),
      createdAt: row.createdAt,
    };
  }

  function mapDbTx(row: typeof transactionsTable.$inferSelect): StoredTransaction {
    return {
      txId: row.txId,
      orderId: row.orderId,
      mode: row.mode === 'live' ? 'live' : 'sandbox',
      method: row.method === 'mcx_reference' ? 'mcx_reference' : 'mcx_express',
      status:
        row.status === 'AUTHORIZED' ||
        row.status === 'DECLINED' ||
        row.status === 'EXPIRED'
          ? row.status
          : 'PENDING',
      subtotalKz: row.subtotalKz,
      serviceFeeKz: row.serviceFeeKz,
      discountKz: row.discountKz,
      couponCode: row.couponCode || undefined,
      amountKz: row.amountKz,
      mcxReference: row.mcxReference,
      entityCode: row.entityCode,
      phone: row.phone,
      phoneMasked: row.phoneMasked,
      buyerName: row.buyerName,
      buyerEmail: row.buyerEmail,
      items: Array.isArray(row.items) ? row.items : [],
      tickets: Array.isArray(row.tickets) ? row.tickets : undefined,
      frameUrl: row.frameUrl || undefined,
      declineReason: row.declineReason || undefined,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      paidAt: row.paidAt || undefined,
    };
  }

  return {
    async findUserByEmail(email: string): Promise<StoredUser | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(usersTable)
            .where(eq(usersTable.email, email))
            .limit(1);
          return rows[0] ? mapDbUser(rows[0]) : null;
        } catch (error) {
          console.error('DB findUserByEmail error:', error);
          throw new Error('Erro interno na base de dados.', { cause: error });
        }
      }
      const userId = memUserEmailIndex.get(email);
      return userId ? memUsers.get(userId) || null : null;
    },

    async findUserById(id: string): Promise<StoredUser | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(usersTable)
            .where(eq(usersTable.id, id))
            .limit(1);
          return rows[0] ? mapDbUser(rows[0]) : null;
        } catch (error) {
          console.error('DB findUserById error:', error);
          throw new Error('Erro interno na base de dados.', { cause: error });
        }
      }
      return memUsers.get(id) || null;
    },

    async createUser(
      user: StoredUser
    ): Promise<{ ok: true } | { ok: false; reason: 'DUPLICATE' | 'LIMIT' }> {
      const db = await readyDb();
      if (db) {
        try {
          const inserted = await db
            .insert(usersTable)
            .values({
              id: user.id,
              name: user.name,
              email: user.email,
              phone: user.phone,
              role: user.role,
              status: user.status,
              statusReason: user.statusReason || null,
              permissions: user.permissions || [],
              department: user.department || null,
              createdBy: user.createdBy || null,
              passwordSalt: user.passwordSalt,
              passwordHash: user.passwordHash,
              createdAt: user.createdAt,
              lastLoginAt: user.lastLoginAt || null,
            })
            .onConflictDoNothing({ target: usersTable.email })
            .returning({ id: usersTable.id });
          if (inserted.length === 0) {
            return { ok: false, reason: 'DUPLICATE' };
          }
          return { ok: true };
        } catch (error) {
          console.error('DB createUser error:', error);
          throw new Error('Erro interno ao criar conta.', { cause: error });
        }
      }

      if (memUserEmailIndex.has(user.email)) {
        return { ok: false, reason: 'DUPLICATE' };
      }
      if (memUsers.size >= MAX_MEMORY_USERS) {
        return { ok: false, reason: 'LIMIT' };
      }
      memUsers.set(user.id, user);
      memUserEmailIndex.set(user.email, user.id);
      return { ok: true };
    },

    async updateUser(
      id: string,
      patch: Partial<
        Pick<
          StoredUser,
          | 'name'
          | 'phone'
          | 'role'
          | 'status'
          | 'statusReason'
          | 'permissions'
          | 'department'
          | 'passwordSalt'
          | 'passwordHash'
          | 'lastLoginAt'
        >
      >
    ): Promise<StoredUser | null> {
      const db = await readyDb();
      if (db) {
        try {
          const dbPatch: Record<string, unknown> = {};
          if (patch.name !== undefined) dbPatch.name = patch.name;
          if (patch.phone !== undefined) dbPatch.phone = patch.phone;
          if (patch.role !== undefined) dbPatch.role = patch.role;
          if (patch.status !== undefined) dbPatch.status = patch.status;
          if (patch.statusReason !== undefined)
            dbPatch.statusReason = patch.statusReason || null;
          if (patch.permissions !== undefined) dbPatch.permissions = patch.permissions;
          if (patch.department !== undefined) dbPatch.department = patch.department || null;
          if (patch.passwordSalt !== undefined) dbPatch.passwordSalt = patch.passwordSalt;
          if (patch.passwordHash !== undefined) dbPatch.passwordHash = patch.passwordHash;
          if (patch.lastLoginAt !== undefined) dbPatch.lastLoginAt = patch.lastLoginAt;

          const rows = await db
            .update(usersTable)
            .set(dbPatch)
            .where(eq(usersTable.id, id))
            .returning();
          return rows[0] ? mapDbUser(rows[0]) : null;
        } catch (error) {
          console.error('DB updateUser error:', error);
          throw new Error('Erro interno ao actualizar utilizador.', { cause: error });
        }
      }

      const existing = memUsers.get(id);
      if (!existing) return null;
      const updated: StoredUser = { ...existing, ...patch };
      memUsers.set(id, updated);
      return updated;
    },

    async deleteUser(id: string): Promise<StoredUser | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .delete(usersTable)
            .where(eq(usersTable.id, id))
            .returning();
          return rows[0] ? mapDbUser(rows[0]) : null;
        } catch (error) {
          console.error('DB deleteUser error:', error);
          throw new Error('Erro interno ao remover utilizador.', { cause: error });
        }
      }

      const existing = memUsers.get(id);
      if (!existing) return null;
      memUsers.delete(id);
      memUserEmailIndex.delete(existing.email);
      return existing;
    },

    async listUsers(): Promise<StoredUser[]> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(usersTable)
            .orderBy(desc(usersTable.createdAt));
          return rows.map(mapDbUser);
        } catch (error) {
          console.error('DB listUsers error:', error);
          throw new Error('Erro interno ao listar utilizadores.', { cause: error });
        }
      }

      return Array.from(memUsers.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    },

    async getClaimedAdmin(): Promise<ClaimedAdminCredential | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(adminCredentialsTable)
            .where(eq(adminCredentialsTable.id, 'admin-master'))
            .limit(1);
          return rows[0] || null;
        } catch (error) {
          console.error('DB getClaimedAdmin error:', error);
          throw new Error('Erro interno na verificação administrativa.', { cause: error });
        }
      }
      return memClaimedAdmin;
    },

    async claimAdminOnce(cred: ClaimedAdminCredential): Promise<boolean> {
      const db = await readyDb();
      if (db) {
        try {
          const inserted = await db
            .insert(adminCredentialsTable)
            .values(cred)
            .onConflictDoNothing({ target: adminCredentialsTable.id })
            .returning({ id: adminCredentialsTable.id });
          return inserted.length > 0;
        } catch (error) {
          console.error('DB claimAdminOnce error:', error);
          throw new Error('Erro interno ao activar administrador.', { cause: error });
        }
      }

      if (memClaimedAdmin) return false;
      memClaimedAdmin = cred;
      return true;
    },

    async isTokenRevoked(jti: string): Promise<boolean> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select({ jti: revokedTokensTable.jti })
            .from(revokedTokensTable)
            .where(eq(revokedTokensTable.jti, jti))
            .limit(1);
          return rows.length > 0;
        } catch (error) {
          console.error('DB isTokenRevoked error:', error);
          return false;
        }
      }
      return memRevokedTokens.has(jti);
    },

    async revokeToken(jti: string, expMs: number): Promise<void> {
      const db = await readyDb();
      if (db) {
        try {
          await db
            .insert(revokedTokensTable)
            .values({
              jti,
              expiresAt: new Date(expMs).toISOString(),
            })
            .onConflictDoNothing({ target: revokedTokensTable.jti });
          return;
        } catch (error) {
          console.error('DB revokeToken error:', error);
          return;
        }
      }

      memRevokedTokens.add(jti);
      if (memRevokedTokens.size > 2000) {
        memRevokedTokens.clear();
      }
    },

    async recordAudit(
      actorEmail: string,
      action: string,
      target: string,
      opts?: { severity?: AuditSeverity; category?: AuditCategory }
    ): Promise<void> {
      const inferredSeverity: AuditSeverity =
        opts?.severity ||
        (/bloqueio|negado|clon|baniu|suspendeu|bloqueou|inválid/i.test(action)
          ? 'security'
          : /removeu|eliminou/i.test(action)
            ? 'warning'
            : 'info');
      const inferredCategory: AuditCategory =
        opts?.category ||
        (/sessão|login|master/i.test(action)
          ? 'auth'
          : /conta|utilizador|funcionário|admin|permiss|baniu|bloqueou|suspendeu/i.test(action)
            ? 'users'
            : /notifica/i.test(action)
              ? 'notifications'
              : /texto|cms|página/i.test(action)
                ? 'cms'
                : /campanha|anúncio|popup|banner/i.test(action)
                  ? 'campaigns'
                  : /bloqueio|negado|clon/i.test(action)
                    ? 'security'
                    : 'system');

      const entry: AdminAuditEntry = {
        id: `aud-${crypto.randomBytes(4).toString('hex')}`,
        actorEmail,
        action,
        target,
        severity: inferredSeverity,
        category: inferredCategory,
        createdAt: new Date().toISOString(),
      };

      const db = await readyDb();
      if (db) {
        try {
          await db.insert(adminAuditLogsTable).values(entry);
          return;
        } catch (error) {
          console.error('DB recordAudit error:', error);
          return;
        }
      }

      memAuditLogs.unshift(entry);
      if (memAuditLogs.length > 300) {
        memAuditLogs.length = 300;
      }
    },

    async listAuditLogs(): Promise<AdminAuditEntry[]> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(adminAuditLogsTable)
            .orderBy(desc(adminAuditLogsTable.createdAt))
            .limit(250);
          return rows.map((r) => ({
            id: r.id,
            actorEmail: r.actorEmail,
            action: r.action,
            target: r.target,
            severity: parseAuditSeverity(r.severity),
            category: parseAuditCategory(r.category),
            createdAt: r.createdAt,
          }));
        } catch (error) {
          console.error('DB listAuditLogs error:', error);
          throw new Error('Erro interno ao ler auditoria.', { cause: error });
        }
      }
      return memAuditLogs;
    },

    // =========================================================================
    // PARTNERS, SPONSORS, SUPPORTERS & CLIENT COMPANIES
    // =========================================================================

    async listPartners(onlyActive = false): Promise<PlatformPartner[]> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = onlyActive
            ? await db
                .select()
                .from(platformPartnersTable)
                .where(eq(platformPartnersTable.active, true))
                .orderBy(desc(platformPartnersTable.featured), desc(platformPartnersTable.createdAt))
            : await db
                .select()
                .from(platformPartnersTable)
                .orderBy(desc(platformPartnersTable.featured), desc(platformPartnersTable.createdAt));
          return rows.map(mapDbPartner);
        } catch (error) {
          console.error('DB listPartners error:', error);
          throw new Error('Erro interno ao listar parceiros.', { cause: error });
        }
      }
      const list = Array.from(memPartners.values()).filter((p) => !onlyActive || p.active);
      return list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt.localeCompare(a.createdAt));
    },

    async createPartner(partner: PlatformPartner): Promise<PlatformPartner> {
      const db = await readyDb();
      if (db) {
        try {
          await db.insert(platformPartnersTable).values({
            id: partner.id,
            name: partner.name,
            category: partner.category,
            sector: partner.sector || null,
            description: partner.description || null,
            logoUrl: partner.logoUrl || null,
            websiteUrl: partner.websiteUrl || null,
            featured: partner.featured,
            active: partner.active,
            createdAt: partner.createdAt,
          });
          return partner;
        } catch (error) {
          console.error('DB createPartner error:', error);
          throw new Error('Erro interno ao guardar parceiro.', { cause: error });
        }
      }
      memPartners.set(partner.id, partner);
      return partner;
    },

    async updatePartner(
      id: string,
      patch: Partial<Omit<PlatformPartner, 'id' | 'createdAt'>>
    ): Promise<PlatformPartner | null> {
      const db = await readyDb();
      if (db) {
        try {
          const dbPatch: Record<string, unknown> = {};
          if (patch.name !== undefined) dbPatch.name = patch.name;
          if (patch.category !== undefined) dbPatch.category = patch.category;
          if (patch.sector !== undefined) dbPatch.sector = patch.sector || null;
          if (patch.description !== undefined) dbPatch.description = patch.description || null;
          if (patch.logoUrl !== undefined) dbPatch.logoUrl = patch.logoUrl || null;
          if (patch.websiteUrl !== undefined) dbPatch.websiteUrl = patch.websiteUrl || null;
          if (patch.featured !== undefined) dbPatch.featured = patch.featured;
          if (patch.active !== undefined) dbPatch.active = patch.active;

          const rows = await db
            .update(platformPartnersTable)
            .set(dbPatch)
            .where(eq(platformPartnersTable.id, id))
            .returning();
          return rows[0] ? mapDbPartner(rows[0]) : null;
        } catch (error) {
          console.error('DB updatePartner error:', error);
          throw new Error('Erro interno ao actualizar parceiro.', { cause: error });
        }
      }
      const existing = memPartners.get(id);
      if (!existing) return null;
      const updated: PlatformPartner = { ...existing, ...patch };
      memPartners.set(id, updated);
      return updated;
    },

    async deletePartner(id: string): Promise<PlatformPartner | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .delete(platformPartnersTable)
            .where(eq(platformPartnersTable.id, id))
            .returning();
          return rows[0] ? mapDbPartner(rows[0]) : null;
        } catch (error) {
          console.error('DB deletePartner error:', error);
          throw new Error('Erro interno ao remover parceiro.', { cause: error });
        }
      }
      const existing = memPartners.get(id);
      if (!existing) return null;
      memPartners.delete(id);
      return existing;
    },

    // =========================================================================
    // TESTIMONIALS & SYSTEM REVIEWS
    // =========================================================================

    async listTestimonials(onlyActive = false): Promise<PlatformTestimonial[]> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = onlyActive
            ? await db
                .select()
                .from(platformTestimonialsTable)
                .where(eq(platformTestimonialsTable.active, true))
                .orderBy(
                  desc(platformTestimonialsTable.featured),
                  desc(platformTestimonialsTable.createdAt)
                )
            : await db
                .select()
                .from(platformTestimonialsTable)
                .orderBy(
                  desc(platformTestimonialsTable.featured),
                  desc(platformTestimonialsTable.createdAt)
                );
          return rows.map(mapDbTestimonial);
        } catch (error) {
          console.error('DB listTestimonials error:', error);
          throw new Error('Erro interno ao listar depoimentos.', { cause: error });
        }
      }
      const list = Array.from(memTestimonials.values()).filter((t) => !onlyActive || t.active);
      return list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.createdAt.localeCompare(a.createdAt));
    },

    async createTestimonial(tst: PlatformTestimonial): Promise<PlatformTestimonial> {
      const db = await readyDb();
      if (db) {
        try {
          await db.insert(platformTestimonialsTable).values({
            id: tst.id,
            authorName: tst.authorName,
            authorRole: tst.authorRole,
            companyName: tst.companyName,
            quote: tst.quote,
            impactHighlight: tst.impactHighlight || null,
            rating: tst.rating,
            avatarUrl: tst.avatarUrl || null,
            featured: tst.featured,
            active: tst.active,
            createdAt: tst.createdAt,
          });
          return tst;
        } catch (error) {
          console.error('DB createTestimonial error:', error);
          throw new Error('Erro interno ao guardar depoimento.', { cause: error });
        }
      }
      memTestimonials.set(tst.id, tst);
      return tst;
    },

    async updateTestimonial(
      id: string,
      patch: Partial<Omit<PlatformTestimonial, 'id' | 'createdAt'>>
    ): Promise<PlatformTestimonial | null> {
      const db = await readyDb();
      if (db) {
        try {
          const dbPatch: Record<string, unknown> = {};
          if (patch.authorName !== undefined) dbPatch.authorName = patch.authorName;
          if (patch.authorRole !== undefined) dbPatch.authorRole = patch.authorRole;
          if (patch.companyName !== undefined) dbPatch.companyName = patch.companyName;
          if (patch.quote !== undefined) dbPatch.quote = patch.quote;
          if (patch.impactHighlight !== undefined)
            dbPatch.impactHighlight = patch.impactHighlight || null;
          if (patch.rating !== undefined) dbPatch.rating = patch.rating;
          if (patch.avatarUrl !== undefined) dbPatch.avatarUrl = patch.avatarUrl || null;
          if (patch.featured !== undefined) dbPatch.featured = patch.featured;
          if (patch.active !== undefined) dbPatch.active = patch.active;

          const rows = await db
            .update(platformTestimonialsTable)
            .set(dbPatch)
            .where(eq(platformTestimonialsTable.id, id))
            .returning();
          return rows[0] ? mapDbTestimonial(rows[0]) : null;
        } catch (error) {
          console.error('DB updateTestimonial error:', error);
          throw new Error('Erro interno ao actualizar depoimento.', { cause: error });
        }
      }
      const existing = memTestimonials.get(id);
      if (!existing) return null;
      const updated: PlatformTestimonial = { ...existing, ...patch };
      memTestimonials.set(id, updated);
      return updated;
    },

    async deleteTestimonial(id: string): Promise<PlatformTestimonial | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .delete(platformTestimonialsTable)
            .where(eq(platformTestimonialsTable.id, id))
            .returning();
          return rows[0] ? mapDbTestimonial(rows[0]) : null;
        } catch (error) {
          console.error('DB deleteTestimonial error:', error);
          throw new Error('Erro interno ao remover depoimento.', { cause: error });
        }
      }
      const existing = memTestimonials.get(id);
      if (!existing) return null;
      memTestimonials.delete(id);
      return existing;
    },

    async getPlatformSettings(): Promise<PlatformSettingsRecord> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(platformSettingsTable)
            .where(eq(platformSettingsTable.id, 'default'))
            .limit(1);
          if (rows[0]) {
            return {
              serviceFeeRate: rows[0].serviceFeeRate,
              mcxEntityCode: rows[0].mcxEntityCode,
              maintenanceNotice: rows[0].maintenanceNotice,
            };
          }
          return {
            serviceFeeRate: 0.05,
            mcxEntityCode: initialMcxEntityCode,
            maintenanceNotice: '',
          };
        } catch (error) {
          console.error('DB getPlatformSettings error:', error);
          throw new Error('Erro interno ao ler configurações.', { cause: error });
        }
      }
      return { ...memSettings };
    },

    async updatePlatformSettings(
      patch: Partial<PlatformSettingsRecord>
    ): Promise<PlatformSettingsRecord> {
      const current = await this.getPlatformSettings();
      const next: PlatformSettingsRecord = {
        serviceFeeRate:
          patch.serviceFeeRate !== undefined ? patch.serviceFeeRate : current.serviceFeeRate,
        mcxEntityCode:
          patch.mcxEntityCode !== undefined ? patch.mcxEntityCode : current.mcxEntityCode,
        maintenanceNotice:
          patch.maintenanceNotice !== undefined
            ? patch.maintenanceNotice
            : current.maintenanceNotice,
      };

      const db = await readyDb();
      if (db) {
        try {
          await db
            .insert(platformSettingsTable)
            .values({
              id: 'default',
              ...next,
              updatedAt: new Date().toISOString(),
            })
            .onConflictDoUpdate({
              target: platformSettingsTable.id,
              set: {
                serviceFeeRate: next.serviceFeeRate,
                mcxEntityCode: next.mcxEntityCode,
                maintenanceNotice: next.maintenanceNotice,
                updatedAt: new Date().toISOString(),
              },
            });
          return next;
        } catch (error) {
          console.error('DB updatePlatformSettings error:', error);
          throw new Error('Erro interno ao guardar configurações.', { cause: error });
        }
      }

      memSettings.serviceFeeRate = next.serviceFeeRate;
      memSettings.mcxEntityCode = next.mcxEntityCode;
      memSettings.maintenanceNotice = next.maintenanceNotice;
      return { ...memSettings };
    },

    async listCoupons(): Promise<CouponRecord[]> {
      const db = await readyDb();
      if (db) {
        try {
          return await db
            .select()
            .from(couponsTable)
            .orderBy(desc(couponsTable.createdAt));
        } catch (error) {
          console.error('DB listCoupons error:', error);
          throw new Error('Erro interno ao listar cupões.', { cause: error });
        }
      }
      return Array.from(memCoupons.values());
    },

    async getCoupon(code: string): Promise<CouponRecord | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(couponsTable)
            .where(eq(couponsTable.code, code))
            .limit(1);
          return rows[0] || null;
        } catch (error) {
          console.error('DB getCoupon error:', error);
          throw new Error('Erro interno ao verificar cupão.', { cause: error });
        }
      }
      return memCoupons.get(code) || null;
    },

    async upsertCoupon(record: CouponRecord): Promise<CouponRecord> {
      const db = await readyDb();
      if (db) {
        try {
          await db
            .insert(couponsTable)
            .values(record)
            .onConflictDoUpdate({
              target: couponsTable.code,
              set: {
                discountRate: record.discountRate,
                active: record.active,
              },
            });
          return record;
        } catch (error) {
          console.error('DB upsertCoupon error:', error);
          throw new Error('Erro interno ao criar cupão.', { cause: error });
        }
      }
      memCoupons.set(record.code, record);
      return record;
    },

    async deleteCoupon(code: string): Promise<boolean> {
      const db = await readyDb();
      if (db) {
        try {
          const deleted = await db
            .delete(couponsTable)
            .where(eq(couponsTable.code, code))
            .returning({ code: couponsTable.code });
          return deleted.length > 0;
        } catch (error) {
          console.error('DB deleteCoupon error:', error);
          throw new Error('Erro interno ao remover cupão.', { cause: error });
        }
      }
      return memCoupons.delete(code);
    },

    async createTransaction(tx: StoredTransaction): Promise<void> {
      const db = await readyDb();
      if (db) {
        try {
          await db.insert(transactionsTable).values({
            txId: tx.txId,
            orderId: tx.orderId,
            mode: tx.mode,
            method: tx.method,
            status: tx.status,
            subtotalKz: tx.subtotalKz,
            serviceFeeKz: tx.serviceFeeKz,
            discountKz: tx.discountKz,
            couponCode: tx.couponCode || null,
            amountKz: tx.amountKz,
            mcxReference: tx.mcxReference,
            entityCode: tx.entityCode,
            phone: tx.phone,
            phoneMasked: tx.phoneMasked,
            buyerName: tx.buyerName,
            buyerEmail: tx.buyerEmail,
            items: tx.items,
            tickets: tx.tickets || null,
            frameUrl: tx.frameUrl || null,
            declineReason: tx.declineReason || null,
            createdAt: tx.createdAt,
            expiresAt: tx.expiresAt,
            paidAt: tx.paidAt || null,
          });
          return;
        } catch (error) {
          console.error('DB createTransaction error:', error);
          throw new Error('Erro interno ao registar transacção.', { cause: error });
        }
      }

      if (memTransactions.size >= MAX_MEMORY_TXS) {
        const oldestKey = memTransactions.keys().next().value;
        if (oldestKey) memTransactions.delete(oldestKey);
      }
      memTransactions.set(tx.txId, tx);
    },

    async getTransactionById(txId: string): Promise<StoredTransaction | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(transactionsTable)
            .where(eq(transactionsTable.txId, txId))
            .limit(1);
          return rows[0] ? mapDbTx(rows[0]) : null;
        } catch (error) {
          console.error('DB getTransactionById error:', error);
          throw new Error('Erro interno ao consultar transacção.', { cause: error });
        }
      }
      return memTransactions.get(txId) || null;
    },

    async findTransactionByReference(reference: string): Promise<StoredTransaction | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(transactionsTable)
            .where(
              or(
                eq(transactionsTable.orderId, reference),
                eq(transactionsTable.txId, reference)
              )
            )
            .limit(1);
          return rows[0] ? mapDbTx(rows[0]) : null;
        } catch (error) {
          console.error('DB findTransactionByReference error:', error);
          throw new Error('Erro interno ao localizar transacção.', { cause: error });
        }
      }

      for (const tx of memTransactions.values()) {
        if (tx.orderId === reference || tx.txId === reference) {
          return tx;
        }
      }
      return null;
    },

    async updateTransaction(
      txId: string,
      patch: Partial<Pick<StoredTransaction, 'status' | 'paidAt' | 'declineReason' | 'tickets'>>
    ): Promise<StoredTransaction | null> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .update(transactionsTable)
            .set({
              ...(patch.status !== undefined ? { status: patch.status } : {}),
              ...(patch.paidAt !== undefined ? { paidAt: patch.paidAt } : {}),
              ...(patch.declineReason !== undefined
                ? { declineReason: patch.declineReason }
                : {}),
              ...(patch.tickets !== undefined ? { tickets: patch.tickets } : {}),
            })
            .where(eq(transactionsTable.txId, txId))
            .returning();
          return rows[0] ? mapDbTx(rows[0]) : null;
        } catch (error) {
          console.error('DB updateTransaction error:', error);
          throw new Error('Erro interno ao actualizar transacção.', { cause: error });
        }
      }

      const existing = memTransactions.get(txId);
      if (!existing) return null;
      const updated: StoredTransaction = { ...existing, ...patch };
      memTransactions.set(txId, updated);
      return updated;
    },

    async listTransactions(): Promise<StoredTransaction[]> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = await db
            .select()
            .from(transactionsTable)
            .orderBy(desc(transactionsTable.createdAt))
            .limit(250);
          return rows.map(mapDbTx);
        } catch (error) {
          console.error('DB listTransactions error:', error);
          throw new Error('Erro interno ao listar transacções.', { cause: error });
        }
      }
      return Array.from(memTransactions.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    },

    // =========================================================================
    // MODULE 1: ATOMIC TICKET INVENTORY & CONCURRENCY CONTROL
    // =========================================================================

    async listInventory(eventId?: string): Promise<TierInventoryRecord[]> {
      const db = await readyDb();
      if (db) {
        try {
          const rows = eventId
            ? await db
                .select()
                .from(ticketInventoryTable)
                .where(eq(ticketInventoryTable.eventId, eventId))
            : await db.select().from(ticketInventoryTable);
          return rows.map((r) => ({
            eventId: r.eventId,
            tierId: r.tierId,
            tierName: r.tierName,
            ownerUserId: r.ownerUserId || undefined,
            quantidade_total: r.quantidadeTotal,
            quantidade_vendida: r.quantidadeVendida,
            quantidade_reservada: r.quantidadeReservada,
            status: parseStockStatus(
              r.status,
              r.quantidadeTotal,
              r.quantidadeVendida,
              r.quantidadeReservada
            ),
            updatedAt: r.updatedAt,
          }));
        } catch (error) {
          console.error('DB listInventory error:', error);
          throw new Error('Erro interno ao consultar stock.', { cause: error });
        }
      }

      const list = Array.from(memInventory.values());
      return eventId ? list.filter((r) => r.eventId === eventId) : list;
    },

    async syncEventInventory(
      eventId: string,
      tiers: Array<{
        tierId: string;
        tierName: string;
        quantidade_total: number;
        quantidade_vendida?: number;
        status?: TierStockStatus;
      }>,
      ownerUserId?: string
    ): Promise<TierInventoryRecord[]> {
      return withInventoryMutex(async () => {
        const db = await readyDb();
        const now = new Date().toISOString();
        const result: TierInventoryRecord[] = [];

        for (const t of tiers) {
          const key = `${eventId}::${t.tierId}`;
          const desiredTotal = Math.max(1, Math.round(t.quantidade_total));

          if (db) {
            const existingRows = await db
              .select()
              .from(ticketInventoryTable)
              .where(eq(ticketInventoryTable.id, key))
              .limit(1);
            const existing = existingRows[0];

            if (!existing) {
              const initialSold = Math.min(
                desiredTotal,
                Math.max(0, Math.round(t.quantidade_vendida || 0))
              );
              const nextStatus: TierStockStatus =
                t.status === 'PAUSADO'
                  ? 'PAUSADO'
                  : initialSold >= desiredTotal
                    ? 'ESGOTADO'
                    : 'ATIVO';
              await db.insert(ticketInventoryTable).values({
                id: key,
                eventId,
                tierId: t.tierId,
                tierName: t.tierName,
                ownerUserId: ownerUserId || null,
                quantidadeTotal: desiredTotal,
                quantidadeVendida: initialSold,
                quantidadeReservada: 0,
                status: nextStatus,
                updatedAt: now,
              });
              result.push({
                eventId,
                tierId: t.tierId,
                tierName: t.tierName,
                ownerUserId,
                quantidade_total: desiredTotal,
                quantidade_vendida: initialSold,
                quantidade_reservada: 0,
                status: nextStatus,
                updatedAt: now,
              });
            } else {
              const safeTotal = Math.max(
                existing.quantidadeVendida + existing.quantidadeReservada,
                desiredTotal
              );
              const nextStatus: TierStockStatus =
                t.status === 'PAUSADO'
                  ? 'PAUSADO'
                  : existing.quantidadeVendida + existing.quantidadeReservada >= safeTotal
                    ? 'ESGOTADO'
                    : 'ATIVO';

              await db
                .update(ticketInventoryTable)
                .set({
                  tierName: t.tierName,
                  quantidadeTotal: safeTotal,
                  status: nextStatus,
                  ownerUserId: existing.ownerUserId || ownerUserId || null,
                  updatedAt: now,
                })
                .where(eq(ticketInventoryTable.id, key));

              result.push({
                eventId,
                tierId: t.tierId,
                tierName: t.tierName,
                ownerUserId: existing.ownerUserId || ownerUserId,
                quantidade_total: safeTotal,
                quantidade_vendida: existing.quantidadeVendida,
                quantidade_reservada: existing.quantidadeReservada,
                status: nextStatus,
                updatedAt: now,
              });
            }
          } else {
            const existing = memInventory.get(key);
            if (!existing) {
              const initialSold = Math.min(
                desiredTotal,
                Math.max(0, Math.round(t.quantidade_vendida || 0))
              );
              const nextStatus: TierStockStatus =
                t.status === 'PAUSADO'
                  ? 'PAUSADO'
                  : initialSold >= desiredTotal
                    ? 'ESGOTADO'
                    : 'ATIVO';
              const rec: TierInventoryRecord = {
                eventId,
                tierId: t.tierId,
                tierName: t.tierName,
                ownerUserId,
                quantidade_total: desiredTotal,
                quantidade_vendida: initialSold,
                quantidade_reservada: 0,
                status: nextStatus,
                updatedAt: now,
              };
              memInventory.set(key, rec);
              result.push(rec);
            } else {
              const safeTotal = Math.max(
                existing.quantidade_vendida + existing.quantidade_reservada,
                desiredTotal
              );
              const nextStatus: TierStockStatus =
                t.status === 'PAUSADO'
                  ? 'PAUSADO'
                  : existing.quantidade_vendida + existing.quantidade_reservada >= safeTotal
                    ? 'ESGOTADO'
                    : 'ATIVO';
              const updated: TierInventoryRecord = {
                ...existing,
                tierName: t.tierName,
                quantidade_total: safeTotal,
                status: nextStatus,
                ownerUserId: existing.ownerUserId || ownerUserId,
                updatedAt: now,
              };
              memInventory.set(key, updated);
              result.push(updated);
            }
          }
        }

        return result;
      });
    },

    async reserveInventoryAtomic(
      items: StoredLineItem[]
    ): Promise<
      | { ok: true }
      | {
          ok: false;
          code: 'SOLD_OUT' | 'PAUSED' | 'INSUFFICIENT_STOCK' | 'NOT_FOUND';
          error: string;
          tierName?: string;
          available?: number;
        }
    > {
      // Group official items by eventId::tierId so duplicate lines in one cart are summed atomically
      const grouped = new Map<
        string,
        { eventId: string; tierId: string; tierName: string; quantity: number }
      >();
      for (const item of items) {
        if (item.source !== 'official') continue;
        const key = `${item.eventId}::${item.tierId}`;
        const prev = grouped.get(key);
        if (prev) {
          prev.quantity += item.quantity;
        } else {
          grouped.set(key, {
            eventId: item.eventId,
            tierId: item.tierId,
            tierName: item.tierName,
            quantity: item.quantity,
          });
        }
      }

      if (grouped.size === 0) return { ok: true };

      return withInventoryMutex(async () => {
        const db = await readyDb();
        const sql = getNeonSql();
        const now = new Date().toISOString();

        if (db && sql) {
          const reservedSoFar: Array<{ key: string; qty: number }> = [];
          try {
            for (const [key, reqItem] of grouped.entries()) {
              // Single atomic conditional UPDATE with PostgreSQL row lock
              const rows = await sql`
                UPDATE ticket_inventory
                SET
                  quantidade_reservada = quantidade_reservada + ${reqItem.quantity},
                  status = CASE
                    WHEN status = 'PAUSADO' THEN 'PAUSADO'
                    WHEN (quantidade_vendida + quantidade_reservada + ${reqItem.quantity}) >= quantidade_total THEN 'ESGOTADO'
                    ELSE 'ATIVO'
                  END,
                  updated_at = ${now}
                WHERE id = ${key}
                  AND status = 'ATIVO'
                  AND (quantidade_vendida + quantidade_reservada + ${reqItem.quantity}) <= quantidade_total
                RETURNING id, tier_name, quantidade_total, quantidade_vendida, quantidade_reservada, status
              `;

              if (!Array.isArray(rows) || rows.length === 0) {
                // Rollback any prior reservations in this checkout batch
                for (const prev of reservedSoFar) {
                  await sql`
                    UPDATE ticket_inventory
                    SET
                      quantidade_reservada = GREATEST(0, quantidade_reservada - ${prev.qty}),
                      status = CASE
                        WHEN status = 'PAUSADO' THEN 'PAUSADO'
                        WHEN (quantidade_vendida + GREATEST(0, quantidade_reservada - ${prev.qty})) >= quantidade_total THEN 'ESGOTADO'
                        ELSE 'ATIVO'
                      END,
                      updated_at = ${now}
                    WHERE id = ${prev.key}
                  `;
                }

                // Diagnose exact failure reason for clear UX feedback
                const inspect = await db
                  .select()
                  .from(ticketInventoryTable)
                  .where(eq(ticketInventoryTable.id, key))
                  .limit(1);
                const current = inspect[0];
                if (!current) {
                  return {
                    ok: false,
                    code: 'NOT_FOUND',
                    error: `O lote "${reqItem.tierName}" não foi encontrado ou já não está disponível.`,
                    tierName: reqItem.tierName,
                    available: 0,
                  };
                }
                if (current.status === 'PAUSADO') {
                  return {
                    ok: false,
                    code: 'PAUSED',
                    error: `As vendas para o lote "${current.tierName}" encontram-se pausadas pelo organizador.`,
                    tierName: current.tierName,
                    available: 0,
                  };
                }
                const avail = Math.max(
                  0,
                  current.quantidadeTotal -
                    current.quantidadeVendida -
                    current.quantidadeReservada
                );
                if (avail === 0) {
                  return {
                    ok: false,
                    code: 'SOLD_OUT',
                    error: `Lote ESGOTADO: "${current.tierName}" não tem mais bilhetes disponíveis.`,
                    tierName: current.tierName,
                    available: 0,
                  };
                }
                return {
                  ok: false,
                  code: 'INSUFFICIENT_STOCK',
                  error: `Stock insuficiente para "${current.tierName}": restam apenas ${avail} ${
                    avail === 1 ? 'bilhete' : 'bilhetes'
                  } disponíveis.`,
                  tierName: current.tierName,
                  available: avail,
                };
              }

              reservedSoFar.push({ key, qty: reqItem.quantity });
            }
            return { ok: true };
          } catch (error) {
            // Rollback on unexpected DB error
            for (const prev of reservedSoFar) {
              await sql`
                UPDATE ticket_inventory
                SET
                  quantidade_reservada = GREATEST(0, quantidade_reservada - ${prev.qty}),
                  status = CASE
                    WHEN status = 'PAUSADO' THEN 'PAUSADO'
                    WHEN (quantidade_vendida + GREATEST(0, quantidade_reservada - ${prev.qty})) >= quantidade_total THEN 'ESGOTADO'
                    ELSE 'ATIVO'
                  END,
                  updated_at = ${now}
                WHERE id = ${prev.key}
              `.catch(() => {});
            }
            console.error('DB reserveInventoryAtomic error:', error);
            throw new Error('Erro interno ao reservar stock de bilhetes.', { cause: error });
          }
        }

        // In-memory serialized atomic check + commit (all-or-nothing)
        for (const [key, reqItem] of grouped.entries()) {
          const rec = memInventory.get(key);
          if (!rec) {
            return {
              ok: false,
              code: 'NOT_FOUND',
              error: `O lote "${reqItem.tierName}" não foi encontrado ou já não está disponível.`,
              tierName: reqItem.tierName,
              available: 0,
            };
          }
          if (rec.status === 'PAUSADO') {
            return {
              ok: false,
              code: 'PAUSED',
              error: `As vendas para o lote "${rec.tierName}" encontram-se pausadas pelo organizador.`,
              tierName: rec.tierName,
              available: 0,
            };
          }
          const avail = Math.max(
            0,
            rec.quantidade_total - rec.quantidade_vendida - rec.quantidade_reservada
          );
          if (avail === 0) {
            rec.status = 'ESGOTADO';
            return {
              ok: false,
              code: 'SOLD_OUT',
              error: `Lote ESGOTADO: "${rec.tierName}" não tem mais bilhetes disponíveis.`,
              tierName: rec.tierName,
              available: 0,
            };
          }
          if (reqItem.quantity > avail) {
            return {
              ok: false,
              code: 'INSUFFICIENT_STOCK',
              error: `Stock insuficiente para "${rec.tierName}": restam apenas ${avail} ${
                avail === 1 ? 'bilhete' : 'bilhetes'
              } disponíveis.`,
              tierName: rec.tierName,
              available: avail,
            };
          }
        }

        for (const [key, reqItem] of grouped.entries()) {
          const rec = memInventory.get(key)!;
          rec.quantidade_reservada += reqItem.quantity;
          rec.status =
            rec.quantidade_vendida + rec.quantidade_reservada >= rec.quantidade_total
              ? 'ESGOTADO'
              : 'ATIVO';
          rec.updatedAt = now;
        }
        return { ok: true };
      });
    },

    async commitReservedInventory(items: StoredLineItem[]): Promise<void> {
      const grouped = new Map<string, number>();
      for (const item of items) {
        if (item.source !== 'official') continue;
        const key = `${item.eventId}::${item.tierId}`;
        grouped.set(key, (grouped.get(key) || 0) + item.quantity);
      }
      if (grouped.size === 0) return;

      return withInventoryMutex(async () => {
        const db = await readyDb();
        const sql = getNeonSql();
        const now = new Date().toISOString();

        if (db && sql) {
          for (const [key, qty] of grouped.entries()) {
            await sql`
              UPDATE ticket_inventory
              SET
                quantidade_reservada = GREATEST(0, quantidade_reservada - ${qty}),
                quantidade_vendida = LEAST(quantidade_total, quantidade_vendida + ${qty}),
                status = CASE
                  WHEN status = 'PAUSADO' THEN 'PAUSADO'
                  WHEN LEAST(quantidade_total, quantidade_vendida + ${qty}) >= quantidade_total THEN 'ESGOTADO'
                  WHEN (LEAST(quantidade_total, quantidade_vendida + ${qty}) + GREATEST(0, quantidade_reservada - ${qty})) >= quantidade_total THEN 'ESGOTADO'
                  ELSE 'ATIVO'
                END,
                updated_at = ${now}
              WHERE id = ${key}
            `;
          }
          return;
        }

        for (const [key, qty] of grouped.entries()) {
          const rec = memInventory.get(key);
          if (!rec) continue;
          rec.quantidade_reservada = Math.max(0, rec.quantidade_reservada - qty);
          rec.quantidade_vendida = Math.min(
            rec.quantidade_total,
            rec.quantidade_vendida + qty
          );
          if (rec.status !== 'PAUSADO') {
            rec.status =
              rec.quantidade_vendida + rec.quantidade_reservada >= rec.quantidade_total
                ? 'ESGOTADO'
                : 'ATIVO';
          }
          rec.updatedAt = now;
        }
      });
    },

    async releaseReservedInventory(items: StoredLineItem[]): Promise<void> {
      const grouped = new Map<string, number>();
      for (const item of items) {
        if (item.source !== 'official') continue;
        const key = `${item.eventId}::${item.tierId}`;
        grouped.set(key, (grouped.get(key) || 0) + item.quantity);
      }
      if (grouped.size === 0) return;

      return withInventoryMutex(async () => {
        const db = await readyDb();
        const sql = getNeonSql();
        const now = new Date().toISOString();

        if (db && sql) {
          for (const [key, qty] of grouped.entries()) {
            await sql`
              UPDATE ticket_inventory
              SET
                quantidade_reservada = GREATEST(0, quantidade_reservada - ${qty}),
                status = CASE
                  WHEN status = 'PAUSADO' THEN 'PAUSADO'
                  WHEN (quantidade_vendida + GREATEST(0, quantidade_reservada - ${qty})) >= quantidade_total THEN 'ESGOTADO'
                  ELSE 'ATIVO'
                END,
                updated_at = ${now}
              WHERE id = ${key}
            `;
          }
          return;
        }

        for (const [key, qty] of grouped.entries()) {
          const rec = memInventory.get(key);
          if (!rec) continue;
          rec.quantidade_reservada = Math.max(0, rec.quantidade_reservada - qty);
          if (rec.status !== 'PAUSADO') {
            rec.status =
              rec.quantidade_vendida + rec.quantidade_reservada >= rec.quantidade_total
                ? 'ESGOTADO'
                : 'ATIVO';
          }
          rec.updatedAt = now;
        }
      });
    },

    async reapExpiredPendingTransactions(): Promise<number> {
      const nowMs = Date.now();
      const allTxs = await this.listTransactions();
      let reaped = 0;

      for (const tx of allTxs) {
        if (tx.status === 'PENDING' && nowMs > new Date(tx.expiresAt).getTime()) {
          const updated = await this.updateTransaction(tx.txId, {
            status: 'EXPIRED',
            declineReason:
              'Tempo limite de autorização expirado. Reserva de stock libertada automaticamente.',
          });
          if (updated) {
            await this.releaseReservedInventory(tx.items);
            reaped += 1;
          }
        }
      }
      return reaped;
    },

    // =========================================================================
    // MODULE 2: ANTI-CLONING ISSUED TICKETS & ATOMIC DOOR CHECK-IN
    // =========================================================================

    async registerIssuedTickets(tickets: StoredSignedTicket[]): Promise<void> {
      if (tickets.length === 0) return;
      const db = await readyDb();
      if (db) {
        for (const t of tickets) {
          await db
            .insert(issuedTicketsTable)
            .values({
              id: t.id,
              qrToken: t.qrToken,
              code: t.code,
              signature: t.signature,
              orderId: t.orderId,
              mcxReference: t.mcxReference,
              eventId: t.eventId,
              eventTitle: t.eventTitle,
              eventDate: t.eventDate,
              eventVenue: t.eventVenue,
              eventCity: t.eventCity,
              tierId: t.tierId,
              tierName: t.tierName,
              unitPriceKz: t.unitPriceKz,
              holderName: t.holderName,
              holderEmail: t.holderEmail,
              holderPhone: t.holderPhone,
              status: t.status || 'VALIDO',
              issuedAt: t.issuedAt,
              checkedInAt: t.checkedInAt || null,
              checkedInBy: t.checkedInBy || null,
              source: t.source || 'official',
              sellerName: t.sellerName || null,
            })
            .onConflictDoNothing({ target: issuedTicketsTable.id });
        }
        return;
      }

      for (const t of tickets) {
        memIssuedTickets.set(t.id, t);
      }
    },

    async listIssuedTickets(filters?: {
      eventId?: string;
      holderEmail?: string;
    }): Promise<StoredSignedTicket[]> {
      const db = await readyDb();
      if (db) {
        const rows = filters?.eventId
          ? await db
              .select()
              .from(issuedTicketsTable)
              .where(eq(issuedTicketsTable.eventId, filters.eventId))
              .orderBy(desc(issuedTicketsTable.issuedAt))
              .limit(300)
          : filters?.holderEmail
            ? await db
                .select()
                .from(issuedTicketsTable)
                .where(eq(issuedTicketsTable.holderEmail, filters.holderEmail))
                .orderBy(desc(issuedTicketsTable.issuedAt))
                .limit(200)
            : await db
                .select()
                .from(issuedTicketsTable)
                .orderBy(desc(issuedTicketsTable.issuedAt))
                .limit(300);

        return rows.map((r) => ({
          id: r.id,
          qrToken: r.qrToken,
          code: r.code,
          signature: r.signature,
          orderId: r.orderId,
          mcxReference: r.mcxReference,
          eventId: r.eventId,
          eventTitle: r.eventTitle,
          eventDate: r.eventDate,
          eventVenue: r.eventVenue,
          eventCity: r.eventCity,
          tierId: r.tierId,
          tierName: r.tierName,
          unitPriceKz: r.unitPriceKz,
          holderName: r.holderName,
          holderEmail: r.holderEmail,
          holderPhone: r.holderPhone,
          issuedAt: r.issuedAt,
          status:
            r.status === 'USADO' || r.status === 'CANCELADO' ? r.status : 'VALIDO',
          checkedIn: r.status === 'USADO',
          checkedInAt: r.checkedInAt || undefined,
          checkedInBy: r.checkedInBy || undefined,
          source: r.source === 'resale' ? 'resale' : 'official',
          sellerName: r.sellerName || undefined,
          safeTicketProtected: true,
        }));
      }

      let list = Array.from(memIssuedTickets.values());
      if (filters?.eventId) {
        list = list.filter((t) => t.eventId === filters.eventId);
      }
      if (filters?.holderEmail) {
        const emailLower = filters.holderEmail.toLowerCase();
        list = list.filter((t) => t.holderEmail.toLowerCase() === emailLower);
      }
      return list.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
    },

    async recordCheckInLog(entry: CheckInLog): Promise<void> {
      const db = await readyDb();
      if (db) {
        await db.insert(checkInLogsTable).values({
          id: entry.id,
          ticketCode: entry.ticketCode,
          holderName: entry.holderName,
          eventId: entry.eventId || null,
          eventTitle: entry.eventTitle,
          tierName: entry.tierName,
          result: entry.result,
          scannedAt: entry.scannedAt,
          scannedBy: entry.scannedBy || null,
          firstUsedAt: entry.firstUsedAt || null,
          note: entry.note,
        });
        return;
      }
      memCheckInLogs.unshift(entry);
      if (memCheckInLogs.length > 200) memCheckInLogs.length = 200;
    },

    async listCheckInLogs(eventId?: string): Promise<CheckInLog[]> {
      const db = await readyDb();
      if (db) {
        const rows = eventId
          ? await db
              .select()
              .from(checkInLogsTable)
              .where(eq(checkInLogsTable.eventId, eventId))
              .orderBy(desc(checkInLogsTable.scannedAt))
              .limit(100)
          : await db
              .select()
              .from(checkInLogsTable)
              .orderBy(desc(checkInLogsTable.scannedAt))
              .limit(100);
        return rows.map((r) => ({
          id: r.id,
          ticketCode: r.ticketCode,
          holderName: r.holderName,
          eventId: r.eventId || undefined,
          eventTitle: r.eventTitle,
          tierName: r.tierName,
          result:
            r.result === 'VALID' || r.result === 'ALREADY_USED'
              ? r.result
              : 'INVALID',
          scannedAt: r.scannedAt,
          scannedBy: r.scannedBy || undefined,
          firstUsedAt: r.firstUsedAt || undefined,
          note: r.note,
        }));
      }
      return eventId
        ? memCheckInLogs.filter((l) => l.eventId === eventId)
        : memCheckInLogs;
    },

    async performAtomicCheckIn(params: {
      rawInput: string;
      actorEmail: string;
      expectedEventId?: string;
    }): Promise<{
      result: 'VALID' | 'ALREADY_USED' | 'INVALID';
      reason?: 'OK' | 'DUPLICATE' | 'NOT_FOUND' | 'WRONG_EVENT' | 'CANCELLED';
      message: string;
      checkedInAt?: string;
      firstUsedAt?: string;
      ticket?: StoredSignedTicket;
      log: CheckInLog;
    }> {
      return withInventoryMutex(async () => {
        const cleaned = params.rawInput.trim();
        const cleanedUpper = cleaned.toUpperCase();
        const cleanedLower = cleaned.toLowerCase();
        const now = new Date().toISOString();
        const db = await readyDb();
        const sql = getNeonSql();

        let matched: StoredSignedTicket | null = null;

        if (db) {
          const rows = await db
            .select()
            .from(issuedTicketsTable)
            .where(
              or(
                eq(issuedTicketsTable.qrToken, cleanedLower),
                eq(issuedTicketsTable.qrToken, cleaned),
                eq(issuedTicketsTable.code, cleanedUpper)
              )
            )
            .limit(1);
          if (rows[0]) {
            const r = rows[0];
            matched = {
              id: r.id,
              qrToken: r.qrToken,
              code: r.code,
              signature: r.signature,
              orderId: r.orderId,
              mcxReference: r.mcxReference,
              eventId: r.eventId,
              eventTitle: r.eventTitle,
              eventDate: r.eventDate,
              eventVenue: r.eventVenue,
              eventCity: r.eventCity,
              tierId: r.tierId,
              tierName: r.tierName,
              unitPriceKz: r.unitPriceKz,
              holderName: r.holderName,
              holderEmail: r.holderEmail,
              holderPhone: r.holderPhone,
              issuedAt: r.issuedAt,
              status:
                r.status === 'USADO' || r.status === 'CANCELADO'
                  ? r.status
                  : 'VALIDO',
              checkedIn: r.status === 'USADO',
              checkedInAt: r.checkedInAt || undefined,
              checkedInBy: r.checkedInBy || undefined,
              source: r.source === 'resale' ? 'resale' : 'official',
              sellerName: r.sellerName || undefined,
              safeTicketProtected: true,
            };
          }
        } else {
          for (const t of memIssuedTickets.values()) {
            if (
              t.qrToken.toLowerCase() === cleanedLower ||
              t.code.toUpperCase() === cleanedUpper
            ) {
              matched = t;
              break;
            }
          }
        }

        if (!matched) {
          const log: CheckInLog = {
            id: `chk-${crypto.randomBytes(4).toString('hex')}`,
            ticketCode: cleaned.slice(0, 48),
            holderName: 'Desconhecido',
            eventId: params.expectedEventId,
            eventTitle: 'Bilhete inexistente',
            tierName: '—',
            result: 'INVALID',
            scannedAt: now,
            scannedBy: params.actorEmail,
            note: 'Código ou QR Token não localizado na base segura.',
          };
          await this.recordCheckInLog(log);
          return {
            result: 'INVALID',
            reason: 'NOT_FOUND',
            message: 'BILHETE INVÁLIDO — código não reconhecido no sistema realiza.ao.',
            log,
          };
        }

        if (params.expectedEventId && matched.eventId !== params.expectedEventId) {
          const log: CheckInLog = {
            id: `chk-${crypto.randomBytes(4).toString('hex')}`,
            ticketCode: matched.code,
            holderName: matched.holderName,
            eventId: params.expectedEventId,
            eventTitle: matched.eventTitle,
            tierName: matched.tierName,
            result: 'INVALID',
            scannedAt: now,
            scannedBy: params.actorEmail,
            note: `Bilhete pertence a outro evento (${matched.eventTitle}).`,
          };
          await this.recordCheckInLog(log);
          return {
            result: 'INVALID',
            reason: 'WRONG_EVENT',
            message: `BILHETE INVÁLIDO — este bilhete pertence a outro evento ("${matched.eventTitle}").`,
            ticket: matched,
            log,
          };
        }

        if (matched.status === 'CANCELADO') {
          const log: CheckInLog = {
            id: `chk-${crypto.randomBytes(4).toString('hex')}`,
            ticketCode: matched.code,
            holderName: matched.holderName,
            eventId: matched.eventId,
            eventTitle: matched.eventTitle,
            tierName: matched.tierName,
            result: 'INVALID',
            scannedAt: now,
            scannedBy: params.actorEmail,
            note: 'Bilhete cancelado.',
          };
          await this.recordCheckInLog(log);
          return {
            result: 'INVALID',
            reason: 'CANCELLED',
            message: 'BILHETE INVÁLIDO — este bilhete foi cancelado.',
            ticket: matched,
            log,
          };
        }

        // Atomic compare-and-swap VALIDO -> USADO
        let transitioned = false;
        if (db && sql) {
          const updatedRows = await sql`
            UPDATE issued_tickets
            SET
              status = 'USADO',
              checked_in_at = ${now},
              checked_in_by = ${params.actorEmail}
            WHERE id = ${matched.id}
              AND status = 'VALIDO'
            RETURNING id, checked_in_at, checked_in_by
          `;
          transitioned = Array.isArray(updatedRows) && updatedRows.length === 1;
        } else {
          const fresh = memIssuedTickets.get(matched.id);
          if (fresh && fresh.status === 'VALIDO') {
            fresh.status = 'USADO';
            fresh.checkedIn = true;
            fresh.checkedInAt = now;
            fresh.checkedInBy = params.actorEmail;
            transitioned = true;
          }
        }

        if (!transitioned) {
          const firstUsedAt = matched.checkedInAt || now;
          const log: CheckInLog = {
            id: `chk-${crypto.randomBytes(4).toString('hex')}`,
            ticketCode: matched.code,
            holderName: matched.holderName,
            eventId: matched.eventId,
            eventTitle: matched.eventTitle,
            tierName: matched.tierName,
            result: 'ALREADY_USED',
            scannedAt: now,
            scannedBy: params.actorEmail,
            firstUsedAt,
            note: `Tentativa de clonagem/reutilização bloqueada (1.ª leitura: ${firstUsedAt}).`,
          };
          await this.recordCheckInLog(log);
          return {
            result: 'ALREADY_USED',
            reason: 'DUPLICATE',
            message: `BILHETE JÁ UTILIZADO — entrada bloqueada por protecção anti-clonagem.`,
            firstUsedAt,
            ticket: matched,
            log,
          };
        }

        const updatedTicket: StoredSignedTicket = {
          ...matched,
          status: 'USADO',
          checkedIn: true,
          checkedInAt: now,
          checkedInBy: params.actorEmail,
        };

        const log: CheckInLog = {
          id: `chk-${crypto.randomBytes(4).toString('hex')}`,
          ticketCode: updatedTicket.code,
          holderName: updatedTicket.holderName,
          eventId: updatedTicket.eventId,
          eventTitle: updatedTicket.eventTitle,
          tierName: updatedTicket.tierName,
          result: 'VALID',
          scannedAt: now,
          scannedBy: params.actorEmail,
          note: 'Entrada autorizada e bilhete queimado (USADO).',
        };
        await this.recordCheckInLog(log);

        return {
          result: 'VALID',
          reason: 'OK',
          message: `Entrada Autorizada — ${updatedTicket.holderName} (${updatedTicket.tierName}).`,
          checkedInAt: now,
          ticket: updatedTicket,
          log,
        };
      });
    },

    // =========================================================================
    // MODULE 3 & 4: WAITLIST & REAL-TIME CHECK-IN STATISTICS
    // =========================================================================

    async addWaitlistEntry(entry: WaitlistEntry): Promise<WaitlistEntry> {
      const db = await readyDb();
      if (db) {
        await db.insert(eventWaitlistTable).values({
          id: entry.id,
          eventId: entry.eventId,
          eventTitle: entry.eventTitle,
          tierId: entry.tierId || null,
          tierName: entry.tierName || null,
          name: entry.name,
          contact: entry.contact,
          createdAt: entry.createdAt,
        });
        return entry;
      }
      memWaitlist.unshift(entry);
      if (memWaitlist.length > 500) memWaitlist.length = 500;
      return entry;
    },

    async listWaitlist(eventId?: string): Promise<WaitlistEntry[]> {
      const db = await readyDb();
      if (db) {
        const rows = eventId
          ? await db
              .select()
              .from(eventWaitlistTable)
              .where(eq(eventWaitlistTable.eventId, eventId))
              .orderBy(desc(eventWaitlistTable.createdAt))
              .limit(200)
          : await db
              .select()
              .from(eventWaitlistTable)
              .orderBy(desc(eventWaitlistTable.createdAt))
              .limit(200);
        return rows.map((r) => ({
          id: r.id,
          eventId: r.eventId,
          eventTitle: r.eventTitle,
          tierId: r.tierId || undefined,
          tierName: r.tierName || undefined,
          name: r.name,
          contact: r.contact,
          createdAt: r.createdAt,
        }));
      }
      return eventId
        ? memWaitlist.filter((w) => w.eventId === eventId)
        : memWaitlist;
    },

    async getEventCheckInStats(eventId: string): Promise<EventCheckInStats> {
      const [tiers, tickets, logs, waitlist] = await Promise.all([
        this.listInventory(eventId),
        this.listIssuedTickets({ eventId }),
        this.listCheckInLogs(eventId),
        this.listWaitlist(eventId),
      ]);

      const totalCapacity = tiers.reduce((s, t) => s + t.quantidade_total, 0);
      const totalSold = tiers.reduce((s, t) => s + t.quantidade_vendida, 0);
      const totalReserved = tiers.reduce((s, t) => s + t.quantidade_reservada, 0);
      const totalIssued = tickets.length;
      const totalCheckedIn = tickets.filter((t) => t.status === 'USADO' || t.checkedIn).length;

      return {
        eventId,
        totalCapacity,
        totalSold,
        totalReserved,
        totalIssued,
        totalCheckedIn,
        waitlistCount: waitlist.length,
        tiers,
        recentLogs: logs.slice(0, 30),
      };
    },

    async getEventOwnerUserId(eventId: string): Promise<string | null> {
      const tiers = await this.listInventory(eventId);
      const found = tiers.find((t) => t.ownerUserId);
      return found?.ownerUserId || null;
    },

    // =========================================================================
    // SYSTEM NOTIFICATIONS (REAL BROADCAST & TARGETED USER MESSAGES)
    // =========================================================================

    async listNotifications(): Promise<SystemNotification[]> {
      const db = await readyDb();
      if (db) {
        const rows = await db
          .select()
          .from(systemNotificationsTable)
          .orderBy(desc(systemNotificationsTable.createdAt))
          .limit(200);
        return rows.map((r) => ({
          id: r.id,
          title: r.title,
          message: r.message,
          type: (['info', 'promo', 'warning', 'urgent'].includes(r.type)
            ? r.type
            : 'info') as NotificationType,
          audience: (['all', 'users', 'organizers', 'specific'].includes(r.audience)
            ? r.audience
            : 'all') as NotificationAudience,
          targetUserId: r.targetUserId || undefined,
          targetUserEmail: r.targetUserEmail || undefined,
          ctaLabel: r.ctaLabel || undefined,
          ctaUrl: r.ctaUrl || undefined,
          active: Boolean(r.active),
          readByUserIds: Array.isArray(r.readByUserIds) ? r.readByUserIds : [],
          createdBy: r.createdBy,
          createdAt: r.createdAt,
        }));
      }
      return Array.from(memNotifications.values()).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
    },

    async listVisibleNotificationsForActor(actor?: {
      id: string;
      role: UserRole;
    }): Promise<SystemNotification[]> {
      const all = await this.listNotifications();
      return all.filter((n) => {
        if (!n.active) return false;
        if (n.audience === 'all') return true;
        if (!actor) return false;
        if (n.audience === 'users') return true;
        if (n.audience === 'organizers') {
          return actor.role === 'organizer';
        }
        if (n.audience === 'specific') {
          return Boolean(n.targetUserId && n.targetUserId === actor.id);
        }
        return false;
      });
    },

    async createNotification(ntf: SystemNotification): Promise<SystemNotification> {
      const db = await readyDb();
      if (db) {
        await db.insert(systemNotificationsTable).values({
          id: ntf.id,
          title: ntf.title,
          message: ntf.message,
          type: ntf.type,
          audience: ntf.audience,
          targetUserId: ntf.targetUserId || null,
          targetUserEmail: ntf.targetUserEmail || null,
          ctaLabel: ntf.ctaLabel || null,
          ctaUrl: ntf.ctaUrl || null,
          active: ntf.active,
          readByUserIds: ntf.readByUserIds,
          createdBy: ntf.createdBy,
          createdAt: ntf.createdAt,
        });
        return ntf;
      }
      memNotifications.set(ntf.id, ntf);
      return ntf;
    },

    async updateNotification(
      id: string,
      patch: Partial<
        Pick<
          SystemNotification,
          'title' | 'message' | 'type' | 'audience' | 'ctaLabel' | 'ctaUrl' | 'active'
        >
      >
    ): Promise<SystemNotification | null> {
      const db = await readyDb();
      if (db) {
        const dbPatch: Record<string, unknown> = {};
        if (patch.title !== undefined) dbPatch.title = patch.title;
        if (patch.message !== undefined) dbPatch.message = patch.message;
        if (patch.type !== undefined) dbPatch.type = patch.type;
        if (patch.audience !== undefined) dbPatch.audience = patch.audience;
        if (patch.ctaLabel !== undefined) dbPatch.ctaLabel = patch.ctaLabel || null;
        if (patch.ctaUrl !== undefined) dbPatch.ctaUrl = patch.ctaUrl || null;
        if (patch.active !== undefined) dbPatch.active = patch.active;

        const rows = await db
          .update(systemNotificationsTable)
          .set(dbPatch)
          .where(eq(systemNotificationsTable.id, id))
          .returning();
        if (!rows[0]) return null;
        const r = rows[0];
        return {
          id: r.id,
          title: r.title,
          message: r.message,
          type: r.type as NotificationType,
          audience: r.audience as NotificationAudience,
          targetUserId: r.targetUserId || undefined,
          targetUserEmail: r.targetUserEmail || undefined,
          ctaLabel: r.ctaLabel || undefined,
          ctaUrl: r.ctaUrl || undefined,
          active: Boolean(r.active),
          readByUserIds: Array.isArray(r.readByUserIds) ? r.readByUserIds : [],
          createdBy: r.createdBy,
          createdAt: r.createdAt,
        };
      }
      const existing = memNotifications.get(id);
      if (!existing) return null;
      const updated: SystemNotification = { ...existing, ...patch };
      memNotifications.set(id, updated);
      return updated;
    },

    async markNotificationRead(id: string, userId: string): Promise<boolean> {
      const db = await readyDb();
      if (db) {
        const rows = await db
          .select()
          .from(systemNotificationsTable)
          .where(eq(systemNotificationsTable.id, id))
          .limit(1);
        if (!rows[0]) return false;
        const current = Array.isArray(rows[0].readByUserIds)
          ? rows[0].readByUserIds
          : [];
        if (current.includes(userId)) return true;
        const next = [...current, userId].slice(-500);
        await db
          .update(systemNotificationsTable)
          .set({ readByUserIds: next })
          .where(eq(systemNotificationsTable.id, id));
        return true;
      }
      const existing = memNotifications.get(id);
      if (!existing) return false;
      if (!existing.readByUserIds.includes(userId)) {
        existing.readByUserIds = [...existing.readByUserIds, userId].slice(-500);
      }
      return true;
    },

    async deleteNotification(id: string): Promise<boolean> {
      const db = await readyDb();
      if (db) {
        const rows = await db
          .delete(systemNotificationsTable)
          .where(eq(systemNotificationsTable.id, id))
          .returning({ id: systemNotificationsTable.id });
        return rows.length > 0;
      }
      return memNotifications.delete(id);
    },

    // =========================================================================
    // SITE CONTENT CMS (EDIT TEXTS ACROSS ALL PAGES)
    // =========================================================================

    async getSiteContent(): Promise<SiteContentMap> {
      const merged: SiteContentMap = { ...DEFAULT_SITE_CONTENT };
      const db = await readyDb();
      if (db) {
        const rows = await db.select().from(siteContentTable);
        for (const r of rows) {
          if (VALID_SITE_CONTENT_KEYS.has(r.key)) {
            merged[r.key] = r.value;
          }
        }
        return merged;
      }
      for (const [k, v] of memSiteContent.entries()) {
        if (VALID_SITE_CONTENT_KEYS.has(k)) merged[k] = v;
      }
      return merged;
    },

    async updateSiteContent(
      entries: Record<string, string>,
      updatedBy: string
    ): Promise<SiteContentMap> {
      const now = new Date().toISOString();
      const db = await readyDb();
      for (const [key, value] of Object.entries(entries)) {
        if (!VALID_SITE_CONTENT_KEYS.has(key)) continue;
        const cleanVal = String(value).slice(0, 600);
        if (db) {
          await db
            .insert(siteContentTable)
            .values({ key, value: cleanVal, updatedBy, updatedAt: now })
            .onConflictDoUpdate({
              target: siteContentTable.key,
              set: { value: cleanVal, updatedBy, updatedAt: now },
            });
        } else {
          memSiteContent.set(key, cleanVal);
        }
      }
      return this.getSiteContent();
    },

    async resetSiteContent(): Promise<SiteContentMap> {
      const db = await readyDb();
      if (db) {
        await db.delete(siteContentTable);
      } else {
        memSiteContent.clear();
        for (const [k, v] of Object.entries(DEFAULT_SITE_CONTENT)) {
          memSiteContent.set(k, v);
        }
      }
      return { ...DEFAULT_SITE_CONTENT };
    },

    // =========================================================================
    // PERSISTED PROMO CAMPAIGNS, ADS, POPUPS & CTAs
    // =========================================================================

    async listCampaigns(onlyActive = false): Promise<PromoCampaign[]> {
      const db = await readyDb();
      if (db) {
        const rows = onlyActive
          ? await db
              .select()
              .from(promoCampaignsTable)
              .where(eq(promoCampaignsTable.active, true))
              .orderBy(desc(promoCampaignsTable.createdAt))
          : await db
              .select()
              .from(promoCampaignsTable)
              .orderBy(desc(promoCampaignsTable.createdAt));
        return rows.map((r) => ({
          id: r.id,
          title: r.title,
          subtitle: r.subtitle || undefined,
          ctaLabel: r.ctaLabel || undefined,
          targetEventId: r.targetEventId || undefined,
          externalUrl: r.externalUrl || undefined,
          imageUrl: r.imageUrl || undefined,
          kind: r.kind as PromoCreativeKind,
          targetScreen: r.targetScreen as PromoTargetScreen,
          behavior: r.behavior as PromoBehavior,
          accentTone: r.accentTone as PromoAccentTone,
          autoHideSeconds: r.autoHideSeconds || 0,
          impressions: r.impressions || 0,
          clicks: r.clicks || 0,
          active: Boolean(r.active),
          createdAt: r.createdAt,
        }));
      }
      const list = Array.from(memCampaigns.values()).filter(
        (c) => !onlyActive || c.active
      );
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },

    async createCampaign(cmp: PromoCampaign): Promise<PromoCampaign> {
      const db = await readyDb();
      if (db) {
        await db.insert(promoCampaignsTable).values({
          id: cmp.id,
          title: cmp.title,
          subtitle: cmp.subtitle || null,
          ctaLabel: cmp.ctaLabel || null,
          targetEventId: cmp.targetEventId || null,
          externalUrl: cmp.externalUrl || null,
          imageUrl: cmp.imageUrl || null,
          kind: cmp.kind,
          targetScreen: cmp.targetScreen,
          behavior: cmp.behavior,
          accentTone: cmp.accentTone,
          autoHideSeconds: cmp.autoHideSeconds || 0,
          impressions: cmp.impressions || 0,
          clicks: cmp.clicks || 0,
          active: cmp.active,
          createdAt: cmp.createdAt,
        });
        return cmp;
      }
      memCampaigns.set(cmp.id, cmp);
      return cmp;
    },

    async updateCampaign(
      id: string,
      patch: Partial<Omit<PromoCampaign, 'id' | 'createdAt'>>
    ): Promise<PromoCampaign | null> {
      const db = await readyDb();
      if (db) {
        const dbPatch: Record<string, unknown> = {};
        if (patch.title !== undefined) dbPatch.title = patch.title;
        if (patch.subtitle !== undefined) dbPatch.subtitle = patch.subtitle || null;
        if (patch.ctaLabel !== undefined) dbPatch.ctaLabel = patch.ctaLabel || null;
        if (patch.targetEventId !== undefined)
          dbPatch.targetEventId = patch.targetEventId || null;
        if (patch.externalUrl !== undefined)
          dbPatch.externalUrl = patch.externalUrl || null;
        if (patch.imageUrl !== undefined) dbPatch.imageUrl = patch.imageUrl || null;
        if (patch.kind !== undefined) dbPatch.kind = patch.kind;
        if (patch.targetScreen !== undefined) dbPatch.targetScreen = patch.targetScreen;
        if (patch.behavior !== undefined) dbPatch.behavior = patch.behavior;
        if (patch.accentTone !== undefined) dbPatch.accentTone = patch.accentTone;
        if (patch.autoHideSeconds !== undefined)
          dbPatch.autoHideSeconds = patch.autoHideSeconds;
        if (patch.active !== undefined) dbPatch.active = patch.active;

        const rows = await db
          .update(promoCampaignsTable)
          .set(dbPatch)
          .where(eq(promoCampaignsTable.id, id))
          .returning();
        if (!rows[0]) return null;
        const r = rows[0];
        return {
          id: r.id,
          title: r.title,
          subtitle: r.subtitle || undefined,
          ctaLabel: r.ctaLabel || undefined,
          targetEventId: r.targetEventId || undefined,
          externalUrl: r.externalUrl || undefined,
          imageUrl: r.imageUrl || undefined,
          kind: r.kind as PromoCreativeKind,
          targetScreen: r.targetScreen as PromoTargetScreen,
          behavior: r.behavior as PromoBehavior,
          accentTone: r.accentTone as PromoAccentTone,
          autoHideSeconds: r.autoHideSeconds || 0,
          impressions: r.impressions || 0,
          clicks: r.clicks || 0,
          active: Boolean(r.active),
          createdAt: r.createdAt,
        };
      }
      const existing = memCampaigns.get(id);
      if (!existing) return null;
      const updated: PromoCampaign = { ...existing, ...patch };
      memCampaigns.set(id, updated);
      return updated;
    },

    async deleteCampaign(id: string): Promise<boolean> {
      const db = await readyDb();
      if (db) {
        const rows = await db
          .delete(promoCampaignsTable)
          .where(eq(promoCampaignsTable.id, id))
          .returning({ id: promoCampaignsTable.id });
        return rows.length > 0;
      }
      return memCampaigns.delete(id);
    },

    async trackCampaignMetric(
      id: string,
      metric: 'impression' | 'click'
    ): Promise<void> {
      const db = await readyDb();
      if (db) {
        const sql = getNeonSql();
        if (sql) {
          if (metric === 'click') {
            await sql`UPDATE promo_campaigns SET clicks = clicks + 1 WHERE id = ${id}`;
          } else {
            await sql`UPDATE promo_campaigns SET impressions = impressions + 1 WHERE id = ${id}`;
          }
        }
        return;
      }
      const existing = memCampaigns.get(id);
      if (!existing) return;
      if (metric === 'click') {
        existing.clicks = (existing.clicks || 0) + 1;
      } else {
        existing.impressions = (existing.impressions || 0) + 1;
      }
    },

    // =========================================================================
    // SYSTEM TRAFFIC & PAGE VISITS ANALYTICS
    // =========================================================================

    async recordPageVisit(visit: PageVisitRecord): Promise<void> {
      const db = await readyDb();
      if (db) {
        await db.insert(pageVisitsTable).values({
          id: visit.id,
          sessionId: visit.sessionId,
          page: visit.page,
          path: visit.path,
          eventId: visit.eventId || null,
          userId: visit.userId || null,
          deviceType: visit.deviceType,
          referrer: visit.referrer || null,
          createdAt: visit.createdAt,
        });
        return;
      }
      memPageVisits.unshift(visit);
      if (memPageVisits.length > 2000) {
        memPageVisits.length = 2000;
      }
    },

    async getAnalyticsSummary(): Promise<SystemAnalyticsSummary> {
      let visits: PageVisitRecord[] = [];
      const db = await readyDb();
      if (db) {
        const rows = await db
          .select()
          .from(pageVisitsTable)
          .orderBy(desc(pageVisitsTable.createdAt))
          .limit(2000);
        visits = rows.map((r) => ({
          id: r.id,
          sessionId: r.sessionId,
          page: r.page,
          path: r.path,
          eventId: r.eventId || undefined,
          userId: r.userId || undefined,
          deviceType:
            r.deviceType === 'mobile' || r.deviceType === 'tablet'
              ? r.deviceType
              : 'desktop',
          referrer: r.referrer || undefined,
          createdAt: r.createdAt,
        }));
      } else {
        visits = [...memPageVisits];
      }

      const now = new Date();
      const todayKey = now.toISOString().slice(0, 10);
      const uniqueSessions = new Set<string>();
      let visitsToday = 0;

      // Build last 7 days buckets
      const dayBuckets = new Map<
        string,
        { label: string; visits: number; sessions: Set<string> }
      >();
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(now.getTime() - i * 86_400_000);
        const key = d.toISOString().slice(0, 10);
        const label = new Intl.DateTimeFormat('pt-AO', {
          day: '2-digit',
          month: 'short',
        })
          .format(d)
          .replace('.', '');
        dayBuckets.set(key, { label, visits: 0, sessions: new Set() });
      }

      const pageCounts = new Map<string, number>();
      const deviceCounts: Record<'desktop' | 'mobile' | 'tablet', number> = {
        desktop: 0,
        mobile: 0,
        tablet: 0,
      };
      let visitsLast7Days = 0;

      for (const v of visits) {
        uniqueSessions.add(v.sessionId);
        const dayKey = v.createdAt.slice(0, 10);
        if (dayKey === todayKey) visitsToday += 1;
        const bucket = dayBuckets.get(dayKey);
        if (bucket) {
          bucket.visits += 1;
          bucket.sessions.add(v.sessionId);
          visitsLast7Days += 1;
        }
        pageCounts.set(v.page, (pageCounts.get(v.page) || 0) + 1);
        deviceCounts[v.deviceType] = (deviceCounts[v.deviceType] || 0) + 1;
      }

      const totalVisits = visits.length;
      const topPages = Array.from(pageCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([page, count]) => ({
          page,
          label: PAGE_LABELS[page] || page,
          visits: count,
          sharePct: totalVisits > 0 ? Math.round((count / totalVisits) * 100) : 0,
        }));

      const devices: SystemAnalyticsSummary['devices'] = (
        [
          { device: 'desktop', label: 'Computador' },
          { device: 'mobile', label: 'Telemóvel' },
          { device: 'tablet', label: 'Tablet' },
        ] as const
      ).map((d) => ({
        device: d.device,
        label: d.label,
        count: deviceCounts[d.device],
        pct:
          totalVisits > 0
            ? Math.round((deviceCounts[d.device] / totalVisits) * 100)
            : 0,
      }));

      return {
        totalVisits,
        uniqueVisitors: uniqueSessions.size,
        visitsToday,
        visitsLast7Days,
        dailySeries: Array.from(dayBuckets.entries()).map(([date, b]) => ({
          date,
          label: b.label,
          visits: b.visits,
          unique: b.sessions.size,
        })),
        topPages,
        devices,
        recentVisits: visits.slice(0, 40),
      };
    },
  };
}
