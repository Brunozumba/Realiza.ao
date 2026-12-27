import * as crypto from './crypto.ts';
import { desc, eq, or } from 'drizzle-orm';
import { ensureNeonSchema, getNeonDb, getNeonSql } from '../db/index.ts';
import { INITIAL_EVENTS } from '../data/events.ts';
import { INITIAL_PROMO_CAMPAIGNS } from '../data/campaigns.ts';
import {
  adminAuditLogsTable,
  adminCredentialsTable,
  couponsTable,
  platformPartnersTable,
  platformSettingsTable,
  platformTestimonialsTable,
  revokedTokensTable,
  transactionsTable,
  usersTable,
  type StoredLineItem,
  type StoredSignedTicket,
} from '../db/schema.ts';
import type {
  PartnerCategory,
  PlatformPartner,
  PlatformTestimonial,
  StaffPermission,
  UserAccountStatus,
  UserRole,
  TicketEvent,
  PromoCampaign,
} from '../types.ts';
import { sanitizePermissionsList } from '../utils/rbac.ts';

export type {
  PartnerCategory,
  PlatformPartner,
  PlatformTestimonial,
  StaffPermission,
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

export function createDataStore(initialMcxEntityCode: string) {
  // In-memory fallback used ONLY when DATABASE_URL is not configured (e.g. local preview)
  const memUsers = new Map<string, StoredUser>();
  const memUserEmailIndex = new Map<string, string>();
  let memClaimedAdmin: ClaimedAdminCredential | null = null;
  const memRevokedTokens = new Set<string>();
  const memAuditLogs: AdminAuditEntry[] = [];
  const memTransactions = new Map<string, StoredTransaction>();
  const memTicketCheckins = new Map<string, { transactionId: string; checkedInBy: string; checkedInAt: string }>();
  const memInventoryReservations = new Map<string, Array<{ eventId: string; tierId: string; quantity: number; unitPriceKz: number }>>();
  const memEvents = new Map<string, TicketEvent>(INITIAL_EVENTS.map((event) => [event.id, event]));
  const memCampaigns = new Map<string, PromoCampaign>(INITIAL_PROMO_CAMPAIGNS.map((campaign) => [campaign.id, campaign]));
  const memPartners = new Map<string, PlatformPartner>(
    INITIAL_PARTNERS.map((p) => [p.id, p])
  );
  const memTestimonials = new Map<string, PlatformTestimonial>(
    INITIAL_TESTIMONIALS.map((t) => [t.id, t])
  );
  let dbSeededShowcase = false;
  let dbSeededEvents = false;
  let dbSeededCampaigns = false;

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
      const sql = getNeonSql();
      if (sql && !dbSeededEvents) {
        for (const event of INITIAL_EVENTS) {
          await sql`
            INSERT INTO event_records (id, slug, owner_id, payload, updated_at)
            VALUES (${event.id}, ${event.slug}, 'system', ${JSON.stringify(event)}::jsonb, now()::text)
            ON CONFLICT (id) DO NOTHING
          `;
          for (const tier of event.tiers) {
            await sql`
              INSERT INTO event_inventory (event_id, tier_id, price_kz, capacity, sold, reserved)
              VALUES (${event.id}, ${tier.id}, ${tier.priceKz}, ${tier.capacity}, ${tier.sold}, 0)
              ON CONFLICT (event_id, tier_id) DO NOTHING
            `;
          }
        }
        dbSeededEvents = true;
      }
      if (sql && !dbSeededCampaigns) {
        for (const campaign of INITIAL_PROMO_CAMPAIGNS) {
          await sql`
            INSERT INTO promo_campaigns (id, payload, active, created_at, updated_at)
            VALUES (${campaign.id}, ${JSON.stringify(campaign)}::jsonb, ${campaign.active}, ${campaign.createdAt}, now()::text)
            ON CONFLICT (id) DO NOTHING
          `;
        }
        dbSeededCampaigns = true;
      }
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
      return db;
    } catch (error) {
      dbSeededShowcase = false;
      dbSeededEvents = false;
      dbSeededCampaigns = false;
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
      status: (row.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE') as UserAccountStatus,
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

    async recordAudit(actorEmail: string, action: string, target: string): Promise<void> {
      const entry: AdminAuditEntry = {
        id: `aud-${crypto.randomBytes(4).toString('hex')}`,
        actorEmail,
        action,
        target,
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
      if (memAuditLogs.length > 150) {
        memAuditLogs.length = 150;
      }
    },

    async listAuditLogs(): Promise<AdminAuditEntry[]> {
      const db = await readyDb();
      if (db) {
        try {
          return await db
            .select()
            .from(adminAuditLogsTable)
            .orderBy(desc(adminAuditLogsTable.createdAt))
            .limit(120);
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

    async listCampaigns(): Promise<PromoCampaign[]> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        const rows = await sql`SELECT payload FROM promo_campaigns ORDER BY updated_at DESC`;
        return rows.map((row) => row.payload as PromoCampaign);
      }
      return Array.from(memCampaigns.values());
    },

    async upsertCampaign(campaign: PromoCampaign): Promise<void> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        await sql`
          INSERT INTO promo_campaigns (id, payload, active, created_at, updated_at)
          VALUES (${campaign.id}, ${JSON.stringify(campaign)}::jsonb, ${campaign.active}, ${campaign.createdAt}, now()::text)
          ON CONFLICT (id) DO UPDATE
          SET payload = EXCLUDED.payload, active = EXCLUDED.active, updated_at = EXCLUDED.updated_at
        `;
        return;
      }
      memCampaigns.set(campaign.id, campaign);
    },

    async deleteCampaign(campaignId: string): Promise<boolean> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        const rows = await sql`DELETE FROM promo_campaigns WHERE id = ${campaignId} RETURNING id`;
        return rows.length > 0;
      }
      return memCampaigns.delete(campaignId);
    },

    async listEvents(): Promise<TicketEvent[]> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        try {
          const [rows, inventory] = await Promise.all([
            sql`SELECT payload FROM event_records ORDER BY updated_at DESC`,
            sql`SELECT event_id, tier_id, sold FROM event_inventory`,
          ]);
          const soldByTier = new Map(
            inventory.map((row) => [`${row.event_id}:${row.tier_id}`, Number(row.sold) || 0])
          );
          return rows.map((row) => {
            const event = row.payload as TicketEvent;
            return {
              ...event,
              tiers: event.tiers.map((tier) => ({
                ...tier,
                sold: soldByTier.get(`${event.id}:${tier.id}`) ?? tier.sold,
              })),
            };
          });
        } catch (error) {
          console.error('DB listEvents error:', error);
          throw new Error('Não foi possível carregar o catálogo de eventos.', { cause: error });
        }
      }
      return Array.from(memEvents.values());
    },

    async getEventById(eventId: string): Promise<TicketEvent | null> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        try {
          const [rows, inventory] = await Promise.all([
            sql`SELECT payload FROM event_records WHERE id = ${eventId} LIMIT 1`,
            sql`SELECT tier_id, sold FROM event_inventory WHERE event_id = ${eventId}`,
          ]);
          if (!rows[0]) return null;
          const event = rows[0].payload as TicketEvent;
          const soldByTier = new Map(inventory.map((row) => [row.tier_id, Number(row.sold) || 0]));
          return {
            ...event,
            tiers: event.tiers.map((tier) => ({
              ...tier,
              sold: soldByTier.get(tier.id) ?? tier.sold,
            })),
          };
        } catch (error) {
          console.error('DB getEventById error:', error);
          throw new Error('Não foi possível consultar o evento.', { cause: error });
        }
      }
      return memEvents.get(eventId) || null;
    },

    async saveEvent(event: TicketEvent, actorId: string, canManageAll: boolean): Promise<TicketEvent> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        try {
          const existing = await sql`SELECT owner_id FROM event_records WHERE id = ${event.id} LIMIT 1`;
          if (existing[0] && !canManageAll && existing[0].owner_id !== actorId) {
            throw new Error('FORBIDDEN_EVENT_OWNER');
          }
          const persistedTiers = [];
          for (const tier of event.tiers) {
            const current = await sql`
              SELECT sold, reserved FROM event_inventory
              WHERE event_id = ${event.id} AND tier_id = ${tier.id}
              LIMIT 1
            `;
            if (current[0]) {
              const sold = Number(current[0].sold) || 0;
              const reserved = Number(current[0].reserved) || 0;
              if (tier.capacity < sold + reserved) {
                throw new Error('CAPACITY_BELOW_SOLD_OR_RESERVED');
              }
              await sql`
                UPDATE event_inventory
                SET price_kz = ${tier.priceKz}, capacity = ${tier.capacity}
                WHERE event_id = ${event.id} AND tier_id = ${tier.id}
              `;
              persistedTiers.push({ ...tier, sold });
            } else {
              await sql`
                INSERT INTO event_inventory (event_id, tier_id, price_kz, capacity, sold, reserved)
                VALUES (${event.id}, ${tier.id}, ${tier.priceKz}, ${tier.capacity}, 0, 0)
                ON CONFLICT (event_id, tier_id) DO NOTHING
              `;
              persistedTiers.push({ ...tier, sold: 0 });
            }
          }
          const persistedEvent: TicketEvent = { ...event, tiers: persistedTiers };
          await sql`
            INSERT INTO event_records (id, slug, owner_id, payload, updated_at)
            VALUES (${persistedEvent.id}, ${persistedEvent.slug}, ${actorId}, ${JSON.stringify(persistedEvent)}::jsonb, now()::text)
            ON CONFLICT (id) DO UPDATE
            SET slug = EXCLUDED.slug, payload = EXCLUDED.payload, updated_at = EXCLUDED.updated_at
          `;
          return persistedEvent;
        } catch (error) {
          if (error instanceof Error && error.message === 'FORBIDDEN_EVENT_OWNER') throw error;
          if (error instanceof Error && error.message === 'CAPACITY_BELOW_SOLD_OR_RESERVED') throw error;
          console.error('DB saveEvent error:', error);
          throw new Error('Não foi possível guardar o evento.', { cause: error });
        }
      }
      const existing = memEvents.get(event.id);
      if (existing && !canManageAll && existing.organizer !== event.organizer) {
        throw new Error('FORBIDDEN_EVENT_OWNER');
      }
      const persistedEvent = { ...event, tiers: event.tiers.map((tier) => {
        const previous = existing?.tiers.find((item) => item.id === tier.id);
        return { ...tier, sold: previous?.sold ?? 0 };
      }) };
      memEvents.set(event.id, persistedEvent);
      return persistedEvent;
    },

    async deleteEvent(eventId: string, actorId: string, canManageAll: boolean): Promise<boolean> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        try {
          const existing = await sql`SELECT owner_id FROM event_records WHERE id = ${eventId} LIMIT 1`;
          if (!existing[0]) return false;
          if (!canManageAll && existing[0].owner_id !== actorId) throw new Error('FORBIDDEN_EVENT_OWNER');
          const inventory = await sql`
            SELECT COALESCE(SUM(sold + reserved), 0)::int AS allocated
            FROM event_inventory WHERE event_id = ${eventId}
          `;
          if (Number(inventory[0]?.allocated || 0) > 0) throw new Error('EVENT_HAS_TICKETS');
          await sql`DELETE FROM event_inventory WHERE event_id = ${eventId}`;
          await sql`DELETE FROM event_records WHERE id = ${eventId}`;
          return true;
        } catch (error) {
          if (error instanceof Error && ['FORBIDDEN_EVENT_OWNER', 'EVENT_HAS_TICKETS'].includes(error.message)) throw error;
          console.error('DB deleteEvent error:', error);
          throw new Error('Não foi possível remover o evento.', { cause: error });
        }
      }
      const event = memEvents.get(eventId);
      if (!event) return false;
      if (!canManageAll && event.organizer !== actorId) throw new Error('FORBIDDEN_EVENT_OWNER');
      memEvents.delete(eventId);
      return true;
    },

    async reserveTicketInventory(
      txId: string,
      requested: Array<{ eventId: string; tierId: string; quantity: number }>
    ): Promise<Array<{ eventId: string; tierId: string; quantity: number; unitPriceKz: number }>> {
      const sql = getNeonSql();
      if (sql) {
        try {
          const rows = await sql`
            SELECT reserve_ticket_inventory(${txId}, ${JSON.stringify(requested)}::jsonb) AS items
          `;
          const result = rows[0]?.items;
          if (!Array.isArray(result)) throw new Error('Resposta de reserva de inventário inválida.');
          return result as Array<{ eventId: string; tierId: string; quantity: number; unitPriceKz: number }>;
        } catch (error) {
          console.error('DB reserveTicketInventory error:', error);
          throw new Error('Stock indisponível ou não foi possível reservar os bilhetes.', { cause: error });
        }
      }

      const result: Array<{ eventId: string; tierId: string; quantity: number; unitPriceKz: number }> = [];
      for (const item of requested) {
        const tier = INITIAL_EVENTS.find((event) => event.id === item.eventId)?.tiers.find((entry) => entry.id === item.tierId);
        if (!tier || item.quantity < 1 || tier.sold + item.quantity > tier.capacity) {
          throw new Error('INVENTORY_UNAVAILABLE');
        }
        result.push({ ...item, unitPriceKz: tier.priceKz });
      }
      memInventoryReservations.set(txId, result);
      return result;
    },

    async releaseTicketInventory(txId: string): Promise<void> {
      const sql = getNeonSql();
      if (sql) {
        await sql`SELECT release_ticket_inventory(${txId})`;
        return;
      }
      memInventoryReservations.delete(txId);
    },

    async settleTicketInventory(txId: string): Promise<void> {
      const sql = getNeonSql();
      if (sql) {
        await sql`SELECT settle_ticket_inventory(${txId})`;
        return;
      }
      memInventoryReservations.delete(txId);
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
      patch: Partial<Pick<StoredTransaction, 'status' | 'paidAt' | 'declineReason' | 'tickets' | 'frameUrl'>>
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
              ...(patch.frameUrl !== undefined ? { frameUrl: patch.frameUrl } : {}),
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

    async listTicketCheckins(limit = 100, actorId = '', canManageAll = false): Promise<Array<{
      ticketCode: string;
      checkedInBy: string;
      checkedInAt: string;
      holderName: string;
      eventTitle: string;
      tierName: string;
    }>> {
      await readyDb();
      const sql = getNeonSql();
      if (sql) {
        const rows = await sql`
          SELECT
            checkin.ticket_code,
            checkin.checked_in_by,
            checkin.checked_in_at,
            ticket.value->>'holderName' AS holder_name,
            ticket.value->>'eventTitle' AS event_title,
            ticket.value->>'tierName' AS tier_name
          FROM ticket_checkins AS checkin
          JOIN transactions AS tx ON tx.tx_id = checkin.transaction_id
          CROSS JOIN LATERAL jsonb_array_elements(tx.tickets) AS ticket(value)
          JOIN event_records AS event ON event.id = ticket.value->>'eventId'
          WHERE ticket.value->>'code' = checkin.ticket_code
            AND (${canManageAll} = true OR event.owner_id = ${actorId})
          ORDER BY checkin.checked_in_at DESC
          LIMIT ${Math.max(1, Math.min(500, limit))}
        `;
        return rows.map((row) => ({
          ticketCode: row.ticket_code,
          checkedInBy: row.checked_in_by,
          checkedInAt: row.checked_in_at,
          holderName: row.holder_name || 'Desconhecido',
          eventTitle: row.event_title || 'Evento',
          tierName: row.tier_name || '—',
        }));
      }
      return [];
    },

    async checkInTicket(
      code: string,
      checkedInBy: string,
      verifySignature: (ticketCode: string, signature: string) => boolean,
      canManageAll = false
    ): Promise<{ status: 'NOT_FOUND' | 'INVALID_SIGNATURE' | 'FORBIDDEN' | 'ALREADY_USED' | 'CHECKED_IN'; ticket?: StoredSignedTicket; checkedInAt?: string }> {
      const dbSql = getNeonSql();
      if (dbSql) {
        try {
          const matches = await dbSql`
            SELECT tx_id, tickets
            FROM transactions
            WHERE status = 'AUTHORIZED'
              AND tickets IS NOT NULL
              AND EXISTS (
                SELECT 1
                FROM jsonb_array_elements(tickets) AS entry(value)
                WHERE entry.value->>'code' = ${code}
              )
            LIMIT 1
          `;
          const row = matches[0] as { tx_id: string; tickets: StoredSignedTicket[] } | undefined;
          if (!row || !Array.isArray(row.tickets)) return { status: 'NOT_FOUND' };
          const ticket = row.tickets.find((entry) => entry.code === code);
          if (!ticket) return { status: 'NOT_FOUND' };
          if (!verifySignature(ticket.code, ticket.signature)) return { status: 'INVALID_SIGNATURE', ticket };
          if (!canManageAll) {
            const ownership = await dbSql`SELECT owner_id FROM event_records WHERE id = ${ticket.eventId} LIMIT 1`;
            if (!ownership[0] || ownership[0].owner_id !== checkedInBy) return { status: 'FORBIDDEN', ticket };
          }
          if (ticket.checkedIn) return { status: 'ALREADY_USED', ticket };

          const checkedInAt = new Date().toISOString();
          const inserted = await dbSql`
            INSERT INTO ticket_checkins (ticket_code, transaction_id, checked_in_by, checked_in_at)
            VALUES (${code}, ${row.tx_id}, ${checkedInBy}, ${checkedInAt})
            ON CONFLICT (ticket_code) DO NOTHING
            RETURNING ticket_code
          `;
          if (inserted.length === 0) return { status: 'ALREADY_USED', ticket };

          await dbSql`
            UPDATE transactions
            SET tickets = (
              SELECT COALESCE(
                jsonb_agg(
                  CASE
                    WHEN entry.value->>'code' = ${code}
                    THEN jsonb_set(entry.value, '{checkedIn}', 'true'::jsonb, true)
                    ELSE entry.value
                  END
                ),
                '[]'::jsonb
              )
              FROM jsonb_array_elements(tickets) AS entry(value)
            )
            WHERE tx_id = ${row.tx_id}
          `;
          return {
            status: 'CHECKED_IN',
            ticket: { ...ticket, checkedIn: true, checkedInAt },
            checkedInAt,
          };
        } catch (error) {
          console.error('DB checkInTicket error:', error);
          throw new Error('Não foi possível registar a entrada na base de dados.', { cause: error });
        }
      }

      for (const tx of memTransactions.values()) {
        const ticket = tx.tickets?.find((entry) => entry.code === code);
        if (!ticket || tx.status !== 'AUTHORIZED') continue;
        if (!verifySignature(ticket.code, ticket.signature)) return { status: 'INVALID_SIGNATURE', ticket };
        if (ticket.checkedIn || memTicketCheckins.has(code)) return { status: 'ALREADY_USED', ticket };
        const checkedInAt = new Date().toISOString();
        memTicketCheckins.set(code, { transactionId: tx.txId, checkedInBy, checkedInAt });
        const updatedTicket = { ...ticket, checkedIn: true, checkedInAt };
        memTransactions.set(tx.txId, {
          ...tx,
          tickets: tx.tickets?.map((entry) => entry.code === code ? updatedTicket : entry),
        });
        return { status: 'CHECKED_IN', ticket: updatedTicket, checkedInAt };
      }
      return { status: 'NOT_FOUND' };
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
  };
}
