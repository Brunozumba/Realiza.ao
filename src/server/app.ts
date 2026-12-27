import * as crypto from './crypto.ts';
import { Buffer } from 'node:buffer';
import dotenv from 'dotenv';
import express from 'express';
import type { StoredLineItem, StoredSignedTicket } from '../db/schema.ts';
import { isNeonConfigured } from '../db/index.ts';
import type { TicketEvent, PromoCampaign } from '../types.ts';
import {
  createDataStore,
  type CouponRecord,
  type PartnerCategory,
  type PlatformPartner,
  type PlatformTestimonial,
  type StaffPermission,
  type StoredTransaction,
  type StoredUser,
  type UserRole,
} from './store.ts';
import {
  ALL_STAFF_PERMISSIONS,
  getEffectivePermissions,
  hasAdminPanelAccess,
  hasPermission,
  sanitizePermissionsList,
} from '../utils/rbac.ts';

dotenv.config();

// Server-side secrets (never exposed to browser)
const MCX_FRAME_TOKEN = (process.env.MCX_FRAME_TOKEN || '').trim();
const MCX_CALLBACK_SECRET = (process.env.MCX_CALLBACK_SECRET || '').trim();
const INITIAL_MCX_ENTITY_CODE = /^\d{5}$/.test(process.env.MCX_ENTITY_CODE || '')
  ? String(process.env.MCX_ENTITY_CODE)
  : '00741';

const DEPLOYMENT_ENV = (process.env.VERCEL_ENV || '').trim().toLowerCase();
const IS_VERCEL_DEPLOYMENT = process.env.VERCEL === '1';
const IS_CLOUDFLARE_DEPLOYMENT = process.env.REALIZA_RUNTIME === 'cloudflare-worker';
const IS_MANAGED_DEPLOYMENT = IS_VERCEL_DEPLOYMENT || IS_CLOUDFLARE_DEPLOYMENT;
const IS_PRODUCTION_DEPLOYMENT = DEPLOYMENT_ENV
  ? DEPLOYMENT_ENV === 'production'
  : process.env.NODE_ENV === 'production';
const MCX_SANDBOX_ENABLED =
  !IS_PRODUCTION_DEPLOYMENT && process.env.MCX_SANDBOX_ENABLED === 'true';

const TICKET_SIGNING_SECRET =
  (process.env.TICKET_SIGNING_SECRET || '').trim() ||
  (!IS_MANAGED_DEPLOYMENT ? crypto.randomBytes(32).toString('hex') : '');

const AUTH_SESSION_SECRET =
  (process.env.AUTH_SESSION_SECRET || '').trim() ||
  (!IS_MANAGED_DEPLOYMENT ? crypto.randomBytes(32).toString('hex') : '');

// Optional env-configured Admin credentials (when set, always override first-run claimed admin)
const ENV_ADMIN_PASSCODE = (process.env.ADMIN_PASSCODE || '').trim();
const ENV_ADMIN_EMAIL =
  (process.env.ADMIN_EMAIL || '').trim().toLowerCase() || 'admin@realiza.ao';

// Fixed EMIS GPO Webframe endpoint (hardcoded to avoid SSRF)
const EMIS_GPO_TOKEN_URL =
  'https://pagamentonline.emis.co.ao/online-payment-gateway/webframe/v1/frameToken';
const EMIS_GPO_FRAME_BASE =
  'https://pagamentonline.emis.co.ao/online-payment-gateway/webframe/frame';

const ANGOLA_PHONE_REGEX = /^9[1-59]\d{7}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COUPON_REGEX = /^[A-Z0-9_-]{3,24}$/;

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

interface SessionPayload {
  jti: string;
  sub: string;
  email: string;
  role: UserRole;
  exp: number;
}

// Simple sliding-window rate limiter for auth endpoints (25 requests / 15 min per IP)
const authRateMap = new Map<string, number[]>();
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 25;

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const list = (authRateMap.get(ip) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);
  if (list.length >= AUTH_MAX_ATTEMPTS) {
    authRateMap.set(ip, list);
    return false;
  }
  list.push(now);
  authRateMap.set(ip, list);
  return true;
}

function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  if (!password || !salt || !expectedHash) return false;
  const candidate = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function timingSafeCompareStrings(input: string, secret: string): boolean {
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

function signSessionToken(payload: Omit<SessionPayload, 'jti' | 'exp'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    jti: crypto.randomUUID(),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', AUTH_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function parseVerifiedSessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', AUTH_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(providedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function serializeUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    status: u.status,
    permissions: getEffectivePermissions(u.role, u.permissions),
    department: u.department,
    createdBy: u.createdBy,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
  };
}

function sanitizeSafeHttpUrl(raw: unknown, maxLen = 300): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, maxLen);
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function sanitizeSafeImageInput(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1_500_000) return undefined;
  if (trimmed.startsWith('/src/assets/')) return trimmed.slice(0, 260);
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return sanitizeSafeHttpUrl(trimmed, 500);
}

const VALID_PARTNER_CATEGORIES = new Set<PartnerCategory>([
  'partner',
  'sponsor',
  'supporter',
  'client_company',
]);

function normalizeAngolaPhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('244') && digits.length === 12) {
    return digits.slice(3);
  }
  return digits;
}

function maskPhone(phone: string): string {
  if (phone.length !== 9) return '+244 ••• ••• •••';
  return `+244 ${phone.slice(0, 3)} ••• ${phone.slice(6)}`;
}

function generateMcxReference(): string {
  const num = crypto.randomInt(100_000_000, 999_999_999);
  const str = String(num);
  return `${str.slice(0, 3)} ${str.slice(3, 6)} ${str.slice(6, 9)}`;
}

function signTicketCode(code: string): string {
  return crypto
    .createHmac('sha256', TICKET_SIGNING_SECRET)
    .update(code)
    .digest('hex')
    .slice(0, 24)
    .toUpperCase();
}

function verifyTicketSignature(code: string, signature: string): boolean {
  if (!code || !signature) return false;
  const expected = signTicketCode(code);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.trim().toUpperCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function mintTicketsForTransaction(tx: StoredTransaction): StoredSignedTicket[] {
  const issuedAt = new Date().toISOString();
  const tickets: StoredSignedTicket[] = [];
  const orderSuffix = tx.orderId.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase();

  for (const item of tx.items) {
    for (let i = 0; i < item.quantity; i += 1) {
      const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase();
      const code = `RLZ-${orderSuffix}-${randomPart}`;
      const signature = signTicketCode(code);
      tickets.push({
        id: crypto.randomUUID(),
        code,
        signature,
        orderId: tx.orderId,
        mcxReference: tx.mcxReference,
        eventId: item.eventId,
        eventTitle: item.eventTitle,
        eventDate: item.eventDate,
        eventVenue: item.eventVenue,
        eventCity: item.eventCity,
        tierId: item.tierId,
        tierName: item.tierName,
        unitPriceKz: item.unitPriceKz,
        holderName: tx.buyerName,
        holderEmail: tx.buyerEmail,
        holderPhone: `+244 ${tx.phone.slice(0, 3)} ${tx.phone.slice(3, 6)} ${tx.phone.slice(6)}`,
        issuedAt,
        checkedIn: false,
        source: item.source,
        sellerName: item.sellerName,
        safeTicketProtected: true,
      });
    }
  }

  return tickets;
}

function serializeTx(tx: StoredTransaction) {
  return {
    txId: tx.txId,
    orderId: tx.orderId,
    mode: tx.mode,
    method: tx.method,
    status: tx.status,
    amountKz: tx.amountKz,
    subtotalKz: tx.subtotalKz,
    serviceFeeKz: tx.serviceFeeKz,
    discountKz: tx.discountKz,
    couponCode: tx.couponCode,
    mcxReference: tx.mcxReference,
    entityCode: tx.entityCode,
    phoneMasked: tx.phoneMasked,
    expiresAt: tx.expiresAt,
    createdAt: tx.createdAt,
    frameUrl: tx.frameUrl,
    declineReason: tx.declineReason,
    tickets: tx.status === 'AUTHORIZED' ? tx.tickets : undefined,
  };
}

function sanitizeShortString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function normalizePromoCampaign(raw: unknown): PromoCampaign | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const kinds = ['banner', 'flyer', 'popup', 'ticker', 'floating_card'];
  const screens = ['all', 'home', 'event_detail', 'agenda_ofertas', 'user_dashboard'];
  const behaviors = ['slide', 'fade', 'stretch', 'float', 'zoom'];
  const tones = ['orange', 'dark', 'blue'];
  const title = sanitizeShortString(input.title, 240);
  const id = sanitizeShortString(input.id, 80);
  if (!id || title.length < 3 || !kinds.includes(String(input.kind)) ||
      !screens.includes(String(input.targetScreen)) || !behaviors.includes(String(input.behavior)) ||
      !tones.includes(String(input.accentTone))) return null;
  const imageUrl = sanitizeSafeImageInput(input.imageUrl);
  const externalUrl = sanitizeSafeHttpUrl(input.externalUrl);
  return {
    id,
    title,
    subtitle: sanitizeShortString(input.subtitle, 400),
    ctaLabel: sanitizeShortString(input.ctaLabel, 80),
    targetEventId: sanitizeShortString(input.targetEventId, 60) || undefined,
    externalUrl,
    imageUrl,
    kind: input.kind as PromoCampaign['kind'],
    targetScreen: input.targetScreen as PromoCampaign['targetScreen'],
    behavior: input.behavior as PromoCampaign['behavior'],
    accentTone: input.accentTone as PromoCampaign['accentTone'],
    autoHideSeconds: Math.max(0, Math.min(3600, Number(input.autoHideSeconds) || 0)),
    active: Boolean(input.active),
    createdAt: sanitizeShortString(input.createdAt, 40) || new Date().toISOString(),
  };
}

function normalizeTicketEvent(raw: unknown): TicketEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const category = input.category;
  const validCategories = ['Música', 'Festivais', 'Teatro & Cultura', 'Conferências', 'Desporto'];
  const tiersRaw = Array.isArray(input.tiers) ? input.tiers : [];
  if (!validCategories.includes(String(category)) || tiersRaw.length < 1 || tiersRaw.length > 20) return null;

  const tiers = [];
  for (const rawTier of tiersRaw) {
    if (!rawTier || typeof rawTier !== 'object') return null;
    const tier = rawTier as Record<string, unknown>;
    const priceKz = Number(tier.priceKz);
    const capacity = Number(tier.capacity);
    const id = sanitizeShortString(tier.id, 60);
    const name = sanitizeShortString(tier.name, 80);
    if (!id || !name || !Number.isInteger(priceKz) || priceKz < 500 || priceKz > 5_000_000 ||
        !Number.isInteger(capacity) || capacity < 1 || capacity > 1_000_000) return null;
    tiers.push({
      id,
      name,
      description: sanitizeShortString(tier.description, 500),
      priceKz,
      capacity,
      sold: 0,
      perks: Array.isArray(tier.perks)
        ? tier.perks.filter((item): item is string => typeof item === 'string').slice(0, 20).map((item) => item.slice(0, 120))
        : [],
      ...(Number.isFinite(Number(tier.previousPriceKz)) ? { previousPriceKz: Number(tier.previousPriceKz) } : {}),
      ...(typeof tier.ticketBannerUrl === 'string' ? { ticketBannerUrl: sanitizeSafeImageInput(tier.ticketBannerUrl) } : {}),
    });
  }

  const id = sanitizeShortString(input.id, 60);
  const slug = sanitizeShortString(input.slug, 100).toLowerCase();
  const title = sanitizeShortString(input.title, 140);
  const imageUrl = sanitizeSafeImageInput(input.imageUrl);
  if (!id || !slug || !/^[a-z0-9-]+$/.test(slug) || title.length < 3 || !imageUrl) return null;

  return {
    id,
    slug,
    title,
    subtitle: sanitizeShortString(input.subtitle, 240),
    category: category as TicketEvent['category'],
    dateLabel: sanitizeShortString(input.dateLabel, 80),
    isoDate: sanitizeShortString(input.isoDate, 20),
    timeLabel: sanitizeShortString(input.timeLabel, 80),
    doorsOpen: sanitizeShortString(input.doorsOpen, 40),
    venue: sanitizeShortString(input.venue, 140),
    city: sanitizeShortString(input.city, 80),
    organizer: sanitizeShortString(input.organizer, 120),
    imageUrl,
    bannerUrl: sanitizeSafeImageInput(input.bannerUrl),
    featured: Boolean(input.featured),
    ageRating: sanitizeShortString(input.ageRating, 30),
    description: sanitizeShortString(input.description, 4000),
    highlights: Array.isArray(input.highlights)
      ? input.highlights.filter((item): item is string => typeof item === 'string').slice(0, 30).map((item) => item.slice(0, 300))
      : [],
    tiers,
  };
}

const store = createDataStore(INITIAL_MCX_ENTITY_CODE);

export function createApiApp(): express.Express {
  if (IS_MANAGED_DEPLOYMENT) {
    const missing: string[] = [];
    if (!isNeonConfigured()) missing.push('DATABASE_URL');
    if (Buffer.byteLength(AUTH_SESSION_SECRET, 'utf8') < 32) missing.push('AUTH_SESSION_SECRET (mínimo 32 bytes)');
    if (Buffer.byteLength(TICKET_SIGNING_SECRET, 'utf8') < 32) missing.push('TICKET_SIGNING_SECRET (mínimo 32 bytes)');
    if (IS_PRODUCTION_DEPLOYMENT && IS_VERCEL_DEPLOYMENT) {
      if (!ENV_ADMIN_PASSCODE || ENV_ADMIN_PASSCODE.length < 16) missing.push('ADMIN_PASSCODE (mínimo 16 caracteres)');
      if (!MCX_FRAME_TOKEN) missing.push('MCX_FRAME_TOKEN');
      if (!MCX_CALLBACK_SECRET) missing.push('MCX_CALLBACK_SECRET');
      if (!process.env.APP_URL || !/^https:\/\//i.test(process.env.APP_URL.trim())) missing.push('APP_URL (HTTPS)');
    }
    if (missing.length > 0) {
      throw new Error(`Configuração do servidor incompleta: ${missing.join(', ')}`);
    }
  }

  const app = express();
  app.set('trust proxy', 1);

  // Capture raw body for webhook HMAC verification while parsing JSON safely
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  interface ResolvedActor {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    permissions: StaffPermission[];
    department?: string;
    jti: string;
  }

  async function resolveActorFromRequest(
    req: express.Request
  ): Promise<{ ok: true; actor: ResolvedActor } | { ok: false; status: number; error: string }> {
    const token = extractBearerToken(req);
    const session = parseVerifiedSessionToken(token);
    if (!session || (await store.isTokenRevoked(session.jti))) {
      return {
        ok: false,
        status: 401,
        error: 'Sessão inválida ou expirada. Faça login novamente.',
      };
    }

    // Master ENV admin
    if (session.sub === 'admin-env' && ENV_ADMIN_PASSCODE) {
      return {
        ok: true,
        actor: {
          id: 'admin-env',
          name: 'Administrador Master',
          email: ENV_ADMIN_EMAIL,
          role: 'super_admin',
          permissions: [...ALL_STAFF_PERMISSIONS],
          department: 'Direcção Geral',
          jti: session.jti,
        },
      };
    }

    // Server-claimed Master admin
    if (session.sub === 'admin-master') {
      const claimed = await store.getClaimedAdmin();
      if (!claimed) {
        return { ok: false, status: 401, error: 'Sessão administrativa expirada.' };
      }
      return {
        ok: true,
        actor: {
          id: claimed.id,
          name: claimed.name,
          email: claimed.email,
          role: 'super_admin',
          permissions: [...ALL_STAFF_PERMISSIONS],
          department: 'Direcção Geral',
          jti: session.jti,
        },
      };
    }

    // Regular, organizer, staff, or additional admin stored in DB — always re-read fresh role/status/permissions
    const stored = await store.findUserById(session.sub);
    if (!stored) {
      return { ok: false, status: 401, error: 'Conta não encontrada.' };
    }
    if (stored.status === 'SUSPENDED') {
      return {
        ok: false,
        status: 403,
        error: 'Esta conta foi suspensa pela administração.',
      };
    }

    return {
      ok: true,
      actor: {
        id: stored.id,
        name: stored.name,
        email: stored.email,
        role: stored.role,
        permissions: getEffectivePermissions(stored.role, stored.permissions),
        department: stored.department,
        jti: session.jti,
      },
    };
  }

  // Middleware: Require authenticated User (any active role)
  async function requireUser(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    try {
      const resolved = await resolveActorFromRequest(req);
      if (!resolved.ok) {
        return res.status(resolved.status).json({ error: resolved.error });
      }
      (req as express.Request & { auth?: SessionPayload; actor?: ResolvedActor }).auth = {
        jti: resolved.actor.jti,
        sub: resolved.actor.id,
        email: resolved.actor.email,
        role: resolved.actor.role,
        exp: Date.now() + SESSION_TTL_MS,
      };
      (req as express.Request & { actor?: ResolvedActor }).actor = resolved.actor;
      return next();
    } catch (error) {
      console.error('requireUser error:', error);
      return res.status(500).json({ error: 'Erro interno ao validar sessão.' });
    }
  }

  // Middleware factory: Require Admin or Staff with strict server-verified permission check
  function requireAccess(requiredPermission?: StaffPermission) {
    return async (
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      try {
        const resolved = await resolveActorFromRequest(req);
        if (!resolved.ok) {
          return res.status(resolved.status).json({ error: resolved.error });
        }
        const { actor } = resolved;
        if (!hasAdminPanelAccess(actor.role)) {
          await store.recordAudit(
            actor.email,
            'Tentativa bloqueada de acesso administrativo',
            req.originalUrl
          );
          return res
            .status(403)
            .json({ error: 'Acesso restrito a administradores e funcionários autorizados.' });
        }

        if (
          requiredPermission &&
          !hasPermission(actor.role, actor.permissions, requiredPermission)
        ) {
          await store.recordAudit(
            actor.email,
            `Acesso negado (sem permissão: ${requiredPermission})`,
            req.originalUrl
          );
          return res.status(403).json({
            error: 'O seu nível de acesso não permite executar esta operação.',
          });
        }

        (req as express.Request & { auth?: SessionPayload; actor?: ResolvedActor }).auth = {
          jti: actor.jti,
          sub: actor.id,
          email: actor.email,
          role: actor.role,
          exp: Date.now() + SESSION_TTL_MS,
        };
        (req as express.Request & { actor?: ResolvedActor }).actor = actor;
        return next();
      } catch (error) {
        console.error('requireAccess error:', error);
        return res.status(500).json({ error: 'Erro interno ao validar permissões de acesso.' });
      }
    };
  }

  // Readiness check: verify the configured database, not just that the process is alive.
  app.get('/api/health', async (_req, res) => {
    try {
      if (IS_MANAGED_DEPLOYMENT && !isNeonConfigured()) {
        return res.status(503).json({
          ok: false,
          service: 'realiza.ao',
          database: 'unavailable',
          error: 'A base de dados Neon não está configurada neste deployment.',
        });
      }
      await store.getPlatformSettings();
      return res.json({
        ok: true,
        service: 'realiza.ao',
        database: isNeonConfigured() ? 'neon' : 'memory',
      });
    } catch (error) {
      console.error('Healthcheck database error:', error);
      return res.status(503).json({
        ok: false,
        service: 'realiza.ao',
        database: 'unavailable',
      });
    }
  });

  app.get('/api/campaigns', async (_req, res) => {
    try {
      const campaigns = await store.listCampaigns();
      return res.json({ campaigns: campaigns.filter((campaign) => campaign.active) });
    } catch (error) {
      console.error('List campaigns error:', error);
      return res.status(500).json({ error: 'Não foi possível carregar campanhas.' });
    }
  });

  app.get('/api/admin/campaigns', requireAccess('manage_campaigns'), async (_req, res) => {
    try {
      return res.json({ campaigns: await store.listCampaigns() });
    } catch (error) {
      console.error('Admin list campaigns error:', error);
      return res.status(500).json({ error: 'Não foi possível carregar campanhas.' });
    }
  });

  app.post('/api/admin/campaigns', requireAccess('manage_campaigns'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const campaign = normalizePromoCampaign((req.body as Record<string, unknown>)?.campaign);
      if (!campaign) return res.status(400).json({ error: 'Dados da campanha inválidos.' });
      await store.upsertCampaign(campaign);
      await store.recordAudit(actor.email, 'Criou campanha promocional', campaign.title);
      return res.status(201).json({ campaign });
    } catch (error) {
      console.error('Create campaign error:', error);
      return res.status(500).json({ error: 'Não foi possível guardar a campanha.' });
    }
  });

  app.patch('/api/admin/campaigns/:campaignId', requireAccess('manage_campaigns'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const campaignId = sanitizeShortString(req.params.campaignId, 80);
      const campaign = normalizePromoCampaign((req.body as Record<string, unknown>)?.campaign);
      if (!campaign || campaign.id !== campaignId) return res.status(400).json({ error: 'Dados da campanha inválidos.' });
      await store.upsertCampaign(campaign);
      await store.recordAudit(actor.email, 'Actualizou campanha promocional', campaign.title);
      return res.json({ campaign });
    } catch (error) {
      console.error('Update campaign error:', error);
      return res.status(500).json({ error: 'Não foi possível actualizar a campanha.' });
    }
  });

  app.delete('/api/admin/campaigns/:campaignId', requireAccess('manage_campaigns'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const campaignId = sanitizeShortString(req.params.campaignId, 80);
      const deleted = await store.deleteCampaign(campaignId);
      if (!deleted) return res.status(404).json({ error: 'Campanha não encontrada.' });
      await store.recordAudit(actor.email, 'Removeu campanha promocional', campaignId);
      return res.json({ deleted: true, campaignId });
    } catch (error) {
      console.error('Delete campaign error:', error);
      return res.status(500).json({ error: 'Não foi possível remover a campanha.' });
    }
  });

  // Public, database-backed event catalogue.
  app.get('/api/events', async (_req, res) => {
    try {
      return res.json({ events: await store.listEvents() });
    } catch (error) {
      console.error('List events error:', error);
      return res.status(500).json({ error: 'Não foi possível carregar os eventos.' });
    }
  });

  // Organizers can manage only events they own; staff/admin need manage_events permission.
  app.post('/api/events', requireUser, async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const canManageAll = hasAdminPanelAccess(actor.role) &&
        hasPermission(actor.role, actor.permissions, 'manage_events');
      if (!canManageAll && actor.role !== 'organizer') {
        return res.status(403).json({ error: 'Apenas organizadores e equipa autorizada podem criar eventos.' });
      }
      const body = req.body as Record<string, unknown>;
      const event = normalizeTicketEvent(body?.event);
      if (!event) return res.status(400).json({ error: 'Dados do evento inválidos.' });
      const saved = await store.saveEvent(event, actor.id, canManageAll);
      await store.recordAudit(actor.email, 'Criou evento', saved.title);
      return res.status(201).json({ event: saved });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN_EVENT_OWNER') {
        return res.status(403).json({ error: 'Não tem permissão para alterar este evento.' });
      }
      if (error instanceof Error && error.message === 'CAPACITY_BELOW_SOLD_OR_RESERVED') {
        return res.status(409).json({ error: 'A capacidade não pode ser inferior aos bilhetes vendidos ou reservados.' });
      }
      console.error('Create event error:', error);
      return res.status(500).json({ error: 'Não foi possível guardar o evento.' });
    }
  });

  app.patch('/api/events/:eventId', requireUser, async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const canManageAll = hasAdminPanelAccess(actor.role) &&
        hasPermission(actor.role, actor.permissions, 'manage_events');
      if (!canManageAll && actor.role !== 'organizer') {
        return res.status(403).json({ error: 'Apenas organizadores e equipa autorizada podem editar eventos.' });
      }
      const eventId = sanitizeShortString(req.params.eventId, 60);
      const event = normalizeTicketEvent((req.body as Record<string, unknown>)?.event);
      if (!event || event.id !== eventId) return res.status(400).json({ error: 'Dados do evento inválidos.' });
      const saved = await store.saveEvent(event, actor.id, canManageAll);
      await store.recordAudit(actor.email, 'Actualizou evento', saved.title);
      return res.json({ event: saved });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN_EVENT_OWNER') {
        return res.status(403).json({ error: 'Não tem permissão para alterar este evento.' });
      }
      if (error instanceof Error && error.message === 'CAPACITY_BELOW_SOLD_OR_RESERVED') {
        return res.status(409).json({ error: 'A capacidade não pode ser inferior aos bilhetes vendidos ou reservados.' });
      }
      console.error('Update event error:', error);
      return res.status(500).json({ error: 'Não foi possível actualizar o evento.' });
    }
  });

  app.delete('/api/events/:eventId', requireUser, async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const canManageAll = hasAdminPanelAccess(actor.role) &&
        hasPermission(actor.role, actor.permissions, 'manage_events');
      if (!canManageAll && actor.role !== 'organizer') {
        return res.status(403).json({ error: 'Apenas organizadores e equipa autorizada podem remover eventos.' });
      }
      const eventId = sanitizeShortString(req.params.eventId, 60);
      const deleted = await store.deleteEvent(eventId, actor.id, canManageAll);
      if (!deleted) return res.status(404).json({ error: 'Evento não encontrado.' });
      await store.recordAudit(actor.email, 'Removeu evento', eventId);
      return res.json({ deleted: true, eventId });
    } catch (error) {
      if (error instanceof Error && error.message === 'FORBIDDEN_EVENT_OWNER') {
        return res.status(403).json({ error: 'Não tem permissão para remover este evento.' });
      }
      if (error instanceof Error && error.message === 'EVENT_HAS_TICKETS') {
        return res.status(409).json({ error: 'Este evento já tem bilhetes vendidos ou reservados e não pode ser removido.' });
      }
      console.error('Delete event error:', error);
      return res.status(500).json({ error: 'Não foi possível remover o evento.' });
    }
  });

  // Public showcase endpoint for Partners, Sponsors, Supporters, Client Companies & Testimonials
  app.get('/api/showcase', async (_req, res) => {
    try {
      const [partners, testimonials] = await Promise.all([
        store.listPartners(true),
        store.listTestimonials(true),
      ]);
      return res.json({ partners, testimonials });
    } catch (error) {
      console.error('Showcase error:', error);
      return res.status(500).json({ error: 'Erro ao carregar parceiros e depoimentos.' });
    }
  });

  // =========================================================================
  // USER AUTHENTICATION ROUTES
  // =========================================================================

  app.post('/api/auth/register', async (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (!checkAuthRateLimit(ip)) {
        return res.status(429).json({
          error: 'Muitas tentativas recentes. Aguarde alguns minutos e tente novamente.',
        });
      }

      const body = req.body as Record<string, unknown>;
      const name = sanitizeShortString(body?.name, 100);
      const email = sanitizeShortString(body?.email, 120).toLowerCase();
      const phone = normalizeAngolaPhone(body?.phone);
      const password = typeof body?.password === 'string' ? body.password : '';

      if (name.length < 3) {
        return res
          .status(400)
          .json({ error: 'Informe o seu nome completo (mínimo 3 caracteres).' });
      }
      if (!EMAIL_REGEX.test(email)) {
        return res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      }
      if (!ANGOLA_PHONE_REGEX.test(phone)) {
        return res.status(400).json({
          error: 'Informe um número angolano de 9 dígitos (ex.: 923 456 789).',
        });
      }
      if (password.length < 8 || password.length > 128) {
        return res
          .status(400)
          .json({ error: 'A palavra-passe deve ter entre 8 e 128 caracteres.' });
      }

      const { salt, hash } = hashPassword(password);
      const now = new Date().toISOString();
      const newUser: StoredUser = {
        id: `usr-${crypto.randomUUID().slice(0, 8)}`,
        name,
        email,
        phone: `+244 ${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`,
        role: 'user',
        status: 'ACTIVE',
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: now,
        lastLoginAt: now,
      };

      const created = await store.createUser(newUser);
      if (!created.ok) {
        if (created.reason === 'DUPLICATE') {
          return res
            .status(409)
            .json({ error: 'Já existe uma conta registada com este endereço de e-mail.' });
        }
        return res
          .status(503)
          .json({ error: 'Limite de registos atingido nesta instância.' });
      }

      const token = signSessionToken({
        sub: newUser.id,
        email: newUser.email,
        role: newUser.role,
      });

      return res.status(201).json({
        token,
        user: serializeUser(newUser),
      });
    } catch (error) {
      console.error('Register error:', error);
      return res.status(500).json({ error: 'Erro interno ao criar conta. Tente novamente.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (!checkAuthRateLimit(ip)) {
        return res.status(429).json({
          error: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.',
        });
      }

      const body = req.body as Record<string, unknown>;
      const email = sanitizeShortString(body?.email, 120).toLowerCase();
      const password = typeof body?.password === 'string' ? body.password : '';

      if (!EMAIL_REGEX.test(email) || !password) {
        return res.status(400).json({ error: 'Preencha o e-mail e a palavra-passe.' });
      }

      const user = await store.findUserByEmail(email);
      if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
        return res
          .status(401)
          .json({ error: 'Credenciais inválidas. Verifique o e-mail e a palavra-passe.' });
      }
      if (user.status === 'SUSPENDED') {
        return res.status(403).json({
          error: 'A sua conta encontra-se suspensa. Contacte o suporte realiza.ao.',
        });
      }

      const lastLoginAt = new Date().toISOString();
      const updated = (await store.updateUser(user.id, { lastLoginAt })) || {
        ...user,
        lastLoginAt,
      };

      const token = signSessionToken({
        sub: updated.id,
        email: updated.email,
        role: updated.role,
      });

      return res.json({
        token,
        user: serializeUser(updated),
      });
    } catch (error) {
      console.error('Login error:', error);
      return res.status(500).json({ error: 'Erro interno ao iniciar sessão. Tente novamente.' });
    }
  });

  app.get('/api/auth/me', requireUser, async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      if (actor.id === 'admin-env' || actor.id === 'admin-master') {
        const claimed = await store.getClaimedAdmin();
        return res.json({
          user: {
            id: actor.id,
            name: actor.name,
            email: actor.email,
            phone: '+244 923 000 000',
            role: 'super_admin' as const,
            status: 'ACTIVE' as const,
            permissions: [...ALL_STAFF_PERMISSIONS],
            department: 'Direcção Geral',
            createdAt: claimed?.claimedAt || new Date().toISOString(),
          },
        });
      }
      const user = await store.findUserById(actor.id);
      if (!user) {
        return res.status(404).json({ error: 'Conta não localizada.' });
      }
      return res.json({ user: serializeUser(user) });
    } catch (error) {
      console.error('Auth me error:', error);
      return res.status(500).json({ error: 'Erro interno ao carregar perfil.' });
    }
  });

  app.patch('/api/auth/profile', requireUser, async (req, res) => {
    try {
      const auth = (req as express.Request & { auth: SessionPayload }).auth;
      const user = await store.findUserById(auth.sub);
      if (!user) {
        return res.status(404).json({ error: 'Utilizador não encontrado.' });
      }

      const body = req.body as Record<string, unknown>;
      const name = sanitizeShortString(body?.name, 100);
      const phoneDigits = normalizeAngolaPhone(body?.phone);
      const currentPassword =
        typeof body?.currentPassword === 'string' ? body.currentPassword : '';
      const newPassword =
        typeof body?.newPassword === 'string' ? body.newPassword : '';

      const patch: Partial<StoredUser> = {};

      if (name && name.length >= 3) {
        patch.name = name;
      }
      if (phoneDigits) {
        if (!ANGOLA_PHONE_REGEX.test(phoneDigits)) {
          return res.status(400).json({
            error: 'Número de telemóvel inválido. Utilize 9 dígitos angolanos.',
          });
        }
        patch.phone = `+244 ${phoneDigits.slice(0, 3)} ${phoneDigits.slice(3, 6)} ${phoneDigits.slice(6)}`;
      }

      if (newPassword) {
        if (!verifyPassword(currentPassword, user.passwordSalt, user.passwordHash)) {
          return res.status(401).json({
            error: 'A palavra-passe actual está incorrecta.',
          });
        }
        if (newPassword.length < 8 || newPassword.length > 128) {
          return res.status(400).json({
            error: 'A nova palavra-passe deve ter entre 8 e 128 caracteres.',
          });
        }
        const next = hashPassword(newPassword);
        patch.passwordSalt = next.salt;
        patch.passwordHash = next.hash;
      }

      const updated = (await store.updateUser(user.id, patch)) || user;
      return res.json({ user: serializeUser(updated) });
    } catch (error) {
      console.error('Profile patch error:', error);
      return res.status(500).json({ error: 'Erro interno ao actualizar perfil.' });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      const session = parseVerifiedSessionToken(token);
      if (session) {
        await store.revokeToken(session.jti, session.exp);
      }
      return res.json({ ok: true });
    } catch (error) {
      console.error('Logout error:', error);
      return res.json({ ok: true });
    }
  });

  // =========================================================================
  // ADMIN AUTHENTICATION & PROTECTED ADMIN DASHBOARD ROUTES
  // =========================================================================

  app.get('/api/admin/status', async (_req, res) => {
    try {
      if (ENV_ADMIN_PASSCODE) {
        return res.json({
          configured: true,
          mode: 'env',
          adminEmailHint: ENV_ADMIN_EMAIL,
        });
      }
      const claimed = await store.getClaimedAdmin();
      if (claimed) {
        return res.json({
          configured: true,
          mode: 'claimed',
          adminEmailHint: claimed.email,
        });
      }
      return res.json({
        configured: false,
        mode: 'unclaimed',
        adminEmailHint: ENV_ADMIN_EMAIL,
      });
    } catch (error) {
      console.error('Admin status error:', error);
      return res.status(500).json({ error: 'Erro interno ao verificar estado administrativo.' });
    }
  });

  // One-time atomic first-run admin bootstrap (strictly disabled once claimed or when ADMIN_PASSCODE is set)
  app.post('/api/admin/claim', async (req, res) => {
    try {
      if (IS_CLOUDFLARE_DEPLOYMENT && IS_PRODUCTION_DEPLOYMENT && !ENV_ADMIN_PASSCODE) {
        return res.status(503).json({
          error: 'A configuração do acesso administrativo está pendente. Contacte o suporte.',
        });
      }
      const ip = req.ip || 'unknown';
      if (!checkAuthRateLimit(ip)) {
        return res.status(429).json({
          error: 'Muitas tentativas recentes. Aguarde alguns minutos.',
        });
      }

      const existingClaimed = await store.getClaimedAdmin();
      if (ENV_ADMIN_PASSCODE || existingClaimed) {
        return res.status(403).json({
          error: 'O acesso administrativo já se encontra configurado. Utilize o formulário de login.',
        });
      }

      const body = req.body as Record<string, unknown>;
      const name = sanitizeShortString(body?.name, 100) || 'Administrador Master';
      const email = sanitizeShortString(body?.email, 120).toLowerCase();
      const password = typeof body?.password === 'string' ? body.password : '';

      if (!EMAIL_REGEX.test(email)) {
        return res.status(400).json({ error: 'Informe um e-mail administrativo válido.' });
      }
      if (password.length < 8 || password.length > 128) {
        return res.status(400).json({
          error: 'A palavra-passe administrativa deve ter no mínimo 8 caracteres.',
        });
      }

      const { salt, hash } = hashPassword(password);
      const cred = {
        id: 'admin-master',
        name,
        email,
        passwordSalt: salt,
        passwordHash: hash,
        claimedAt: new Date().toISOString(),
      };

      const claimed = await store.claimAdminOnce(cred);
      if (!claimed) {
        return res.status(403).json({
          error: 'O acesso administrativo já se encontra configurado. Utilize o formulário de login.',
        });
      }

      await store.recordAudit(email, 'Configurou acesso Master inicial', 'Painel Admin realiza.ao');

      const token = signSessionToken({
        sub: cred.id,
        email: cred.email,
        role: 'super_admin',
      });

      return res.status(201).json({
        token,
        admin: {
          id: cred.id,
          name: cred.name,
          email: cred.email,
          phone: '+244 923 000 000',
          role: 'super_admin' as const,
          status: 'ACTIVE' as const,
          permissions: [...ALL_STAFF_PERMISSIONS],
          department: 'Direcção Geral',
          createdAt: cred.claimedAt,
        },
      });
    } catch (error) {
      console.error('Admin claim error:', error);
      return res.status(500).json({ error: 'Erro interno ao configurar acesso administrativo.' });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (!checkAuthRateLimit(ip)) {
        return res.status(429).json({
          error: 'Muitas tentativas de acesso administrativo. Aguarde alguns minutos.',
        });
      }

      const body = req.body as Record<string, unknown>;
      const email = sanitizeShortString(body?.email, 120).toLowerCase();
      const password = typeof body?.password === 'string' ? body.password : '';

      if (!EMAIL_REGEX.test(email) || !password) {
        return res
          .status(400)
          .json({ error: 'Informe o e-mail e a palavra-passe administrativa.' });
      }

      // Priority 1: process.env.ADMIN_PASSCODE always overrides claimed fallback hash
      if (ENV_ADMIN_PASSCODE && timingSafeCompareStrings(email, ENV_ADMIN_EMAIL)) {
        const passOk = timingSafeCompareStrings(password, ENV_ADMIN_PASSCODE);
        if (!passOk) {
          return res
            .status(401)
            .json({ error: 'Credenciais administrativas inválidas.' });
        }

        await store.recordAudit(email, 'Iniciou sessão Master (ENV)', 'Painel Admin');
        const token = signSessionToken({
          sub: 'admin-env',
          email: ENV_ADMIN_EMAIL,
          role: 'super_admin',
        });

        return res.json({
          token,
          admin: {
            id: 'admin-env',
            name: 'Administrador Master',
            email: ENV_ADMIN_EMAIL,
            phone: '+244 923 000 000',
            role: 'super_admin' as const,
            status: 'ACTIVE' as const,
            permissions: [...ALL_STAFF_PERMISSIONS],
            department: 'Direcção Geral',
            createdAt: new Date().toISOString(),
          },
        });
      }

      // Priority 2: Server-claimed first-run Master admin hash
      const claimed = await store.getClaimedAdmin();
      if (claimed && timingSafeCompareStrings(email, claimed.email)) {
        const passOk = verifyPassword(password, claimed.passwordSalt, claimed.passwordHash);
        if (!passOk) {
          return res
            .status(401)
            .json({ error: 'Credenciais administrativas inválidas.' });
        }

        await store.recordAudit(claimed.email, 'Iniciou sessão Master', 'Painel Admin');
        const token = signSessionToken({
          sub: claimed.id,
          email: claimed.email,
          role: 'super_admin',
        });

        return res.json({
          token,
          admin: {
            id: claimed.id,
            name: claimed.name,
            email: claimed.email,
            phone: '+244 923 000 000',
            role: 'super_admin' as const,
            status: 'ACTIVE' as const,
            permissions: [...ALL_STAFF_PERMISSIONS],
            department: 'Direcção Geral',
            createdAt: claimed.claimedAt,
          },
        });
      }

      // Priority 3: Additional System Administrators ('admin') and Employees ('staff') in DB
      const dbUser = await store.findUserByEmail(email);
      if (dbUser && (dbUser.role === 'admin' || dbUser.role === 'staff')) {
        if (!verifyPassword(password, dbUser.passwordSalt, dbUser.passwordHash)) {
          return res
            .status(401)
            .json({ error: 'Credenciais administrativas inválidas.' });
        }
        if (dbUser.status === 'SUSPENDED') {
          await store.recordAudit(
            dbUser.email,
            'Tentativa de login com conta suspensa',
            `Perfil ${dbUser.role}`
          );
          return res.status(403).json({
            error: 'Esta conta operacional foi suspensa pela administração Master.',
          });
        }

        const lastLoginAt = new Date().toISOString();
        const updated = (await store.updateUser(dbUser.id, { lastLoginAt })) || {
          ...dbUser,
          lastLoginAt,
        };

        await store.recordAudit(
          updated.email,
          updated.role === 'admin'
            ? 'Iniciou sessão (Administrador)'
            : `Iniciou sessão (Funcionário · ${updated.department || 'Operações'})`,
          'Consola Operacional'
        );

        const token = signSessionToken({
          sub: updated.id,
          email: updated.email,
          role: updated.role,
        });

        return res.json({
          token,
          admin: serializeUser(updated),
        });
      }

      if (!ENV_ADMIN_PASSCODE && !claimed) {
        return res.status(409).json({
          error: 'Acesso administrativo ainda não configurado. Complete a configuração inicial.',
        });
      }

      return res
        .status(401)
        .json({ error: 'Credenciais administrativas inválidas ou sem nível de acesso.' });
    } catch (error) {
      console.error('Admin login error:', error);
      return res.status(500).json({ error: 'Erro interno na autenticação administrativa.' });
    }
  });

  app.get('/api/admin/overview', requireAccess(), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const canUsers = hasPermission(actor.role, actor.permissions, 'manage_users');
      const canTxs = hasPermission(actor.role, actor.permissions, 'view_transactions');
      const canCoupons =
        hasPermission(actor.role, actor.permissions, 'manage_coupons') ||
        hasPermission(actor.role, actor.permissions, 'manage_settings');
      const canAudit = hasPermission(actor.role, actor.permissions, 'view_audit');
      const canPartners = hasPermission(actor.role, actor.permissions, 'manage_partners');

      const [allUsers, allTxs, allCoupons, settings, logs, partners, testimonials] =
        await Promise.all([
          canUsers ? store.listUsers() : Promise.resolve([]),
          canTxs ? store.listTransactions() : Promise.resolve([]),
          canCoupons ? store.listCoupons() : Promise.resolve([]),
          store.getPlatformSettings(),
          canAudit ? store.listAuditLogs() : Promise.resolve([]),
          canPartners ? store.listPartners(false) : store.listPartners(true),
          canPartners ? store.listTestimonials(false) : store.listTestimonials(true),
        ]);

      // Scope visible user accounts strictly by actor role level
      const scopedUsers = allUsers.filter((u) => {
        if (actor.role === 'super_admin' || actor.role === 'admin') return true;
        // Staff with manage_users can ONLY view/manage normal customers & organizers
        return u.role === 'user' || u.role === 'organizer';
      });

      const serializedTxs = allTxs.map((tx) => ({
        txId: tx.txId,
        orderId: tx.orderId,
        mode: tx.mode,
        method: tx.method,
        status: tx.status,
        amountKz: tx.amountKz,
        subtotalKz: tx.subtotalKz,
        serviceFeeKz: tx.serviceFeeKz,
        discountKz: tx.discountKz,
        couponCode: tx.couponCode,
        mcxReference: tx.mcxReference,
        phoneMasked: tx.phoneMasked,
        buyerName: tx.buyerName,
        buyerEmail: tx.buyerEmail,
        itemCount: tx.items.reduce((sum, i) => sum + i.quantity, 0),
        createdAt: tx.createdAt,
        paidAt: tx.paidAt,
      }));

      return res.json({
        actor: {
          id: actor.id,
          name: actor.name,
          email: actor.email,
          role: actor.role,
          permissions: actor.permissions,
          department: actor.department,
        },
        users: scopedUsers.map(serializeUser),
        transactions: serializedTxs,
        coupons: allCoupons,
        settings: {
          serviceFeeRate: settings.serviceFeeRate,
          mcxEntityCode: settings.mcxEntityCode,
          mcxMode: MCX_FRAME_TOKEN ? 'live' : MCX_SANDBOX_ENABLED ? 'sandbox' : 'unavailable',
          maintenanceNotice: settings.maintenanceNotice,
        },
        auditLogs: logs,
        partners,
        testimonials,
      });
    } catch (error) {
      console.error('Admin overview error:', error);
      return res.status(500).json({ error: 'Erro interno ao carregar visão geral.' });
    }
  });

  // Provision new Customer, Organizer, Staff Employee (with granular permissions), or System Admin
  app.post('/api/admin/users', requireAccess('manage_users'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const body = req.body as Record<string, unknown>;

      const name = sanitizeShortString(body?.name, 100);
      const email = sanitizeShortString(body?.email, 120).toLowerCase();
      const phone = normalizeAngolaPhone(body?.phone);
      const password = typeof body?.password === 'string' ? body.password : '';
      const requestedRole = String(body?.role || 'user');
      const department = sanitizeShortString(body?.department, 80);
      const rawPermissions = sanitizePermissionsList(body?.permissions);

      if (name.length < 3) {
        return res
          .status(400)
          .json({ error: 'Informe o nome completo (mínimo 3 caracteres).' });
      }
      if (!EMAIL_REGEX.test(email)) {
        return res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      }
      if (!ANGOLA_PHONE_REGEX.test(phone)) {
        return res.status(400).json({
          error: 'Informe um telemóvel angolano de 9 dígitos (ex.: 923 456 789).',
        });
      }
      if (password.length < 8 || password.length > 128) {
        return res
          .status(400)
          .json({ error: 'A palavra-passe inicial deve ter entre 8 e 128 caracteres.' });
      }

      if (
        requestedRole !== 'user' &&
        requestedRole !== 'organizer' &&
        requestedRole !== 'staff' &&
        requestedRole !== 'admin'
      ) {
        return res.status(400).json({ error: 'Nível de acesso inválido.' });
      }

      // Strict server-side privilege hierarchy checks (never allow escalation)
      if (requestedRole === 'admin' && actor.role !== 'super_admin') {
        await store.recordAudit(
          actor.email,
          'Bloqueio de segurança: tentativa não autorizada de criar Administrador',
          email
        );
        return res.status(403).json({
          error: 'Apenas o Administrador Master pode criar novos Administradores do Sistema.',
        });
      }

      if (
        requestedRole === 'staff' &&
        actor.role !== 'super_admin' &&
        actor.role !== 'admin'
      ) {
        await store.recordAudit(
          actor.email,
          'Bloqueio de segurança: tentativa não autorizada de criar Funcionário',
          email
        );
        return res.status(403).json({
          error: 'Apenas Administradores podem criar contas de Funcionários do Sistema.',
        });
      }

      if (requestedRole === 'staff' && rawPermissions.length === 0) {
        return res.status(400).json({
          error: 'Seleccione pelo menos uma permissão operacional para o funcionário.',
        });
      }

      // Prevent colliding with Master admin email
      const claimed = await store.getClaimedAdmin();
      if (
        (ENV_ADMIN_PASSCODE && email === ENV_ADMIN_EMAIL) ||
        (claimed && email === claimed.email)
      ) {
        return res.status(409).json({
          error: 'Este e-mail já está reservado para o Administrador Master.',
        });
      }

      const { salt, hash } = hashPassword(password);
      const now = new Date().toISOString();
      const effectivePerms: StaffPermission[] =
        requestedRole === 'admin'
          ? [...ALL_STAFF_PERMISSIONS]
          : requestedRole === 'staff'
            ? rawPermissions
            : [];

      const newUser: StoredUser = {
        id:
          requestedRole === 'admin'
            ? `adm-${crypto.randomUUID().slice(0, 8)}`
            : requestedRole === 'staff'
              ? `stf-${crypto.randomUUID().slice(0, 8)}`
              : `usr-${crypto.randomUUID().slice(0, 8)}`,
        name,
        email,
        phone: `+244 ${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`,
        role: requestedRole,
        status: 'ACTIVE',
        permissions: effectivePerms,
        department:
          requestedRole === 'staff' || requestedRole === 'admin'
            ? department || (requestedRole === 'admin' ? 'Administração' : 'Operações')
            : undefined,
        createdBy: actor.email,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: now,
      };

      const created = await store.createUser(newUser);
      if (!created.ok) {
        if (created.reason === 'DUPLICATE') {
          return res
            .status(409)
            .json({ error: 'Já existe uma conta registada com este e-mail.' });
        }
        return res
          .status(503)
          .json({ error: 'Limite de contas atingido nesta instância.' });
      }

      const roleDescription =
        requestedRole === 'admin'
          ? 'Administrador do Sistema'
          : requestedRole === 'staff'
            ? `Funcionário (${effectivePerms.length} permissões)`
            : requestedRole === 'organizer'
              ? 'Organizador'
              : 'Cliente Normal';

      await store.recordAudit(
        actor.email,
        `Criou conta ${roleDescription}`,
        `${newUser.email}`
      );

      return res.status(201).json({ user: serializeUser(newUser) });
    } catch (error) {
      console.error('Admin create user error:', error);
      return res.status(500).json({ error: 'Erro interno ao criar conta.' });
    }
  });

  app.patch('/api/admin/users/:userId', requireAccess('manage_users'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const userId = sanitizeShortString(req.params.userId, 64);
      const target = await store.findUserById(userId);
      if (!target) {
        return res.status(404).json({ error: 'Utilizador não encontrado.' });
      }

      // Strict anti-escalation & self-protection rules
      if (target.id === actor.id) {
        return res.status(403).json({
          error: 'Não é permitido alterar o próprio nível de acesso ou estado aqui.',
        });
      }

      if (target.role === 'admin' && actor.role !== 'super_admin') {
        await store.recordAudit(
          actor.email,
          'Bloqueio de segurança: tentativa de modificar outro Administrador',
          target.email
        );
        return res.status(403).json({
          error: 'Apenas o Administrador Master pode modificar contas de Administradores.',
        });
      }

      if (
        target.role === 'staff' &&
        actor.role !== 'super_admin' &&
        actor.role !== 'admin'
      ) {
        await store.recordAudit(
          actor.email,
          'Bloqueio de segurança: funcionário tentou alterar conta de equipa',
          target.email
        );
        return res.status(403).json({
          error: 'Sem permissão para alterar contas de funcionários do sistema.',
        });
      }

      const body = req.body as Record<string, unknown>;
      const patch: Partial<StoredUser> = {};

      if (body?.status === 'ACTIVE' || body?.status === 'SUSPENDED') {
        patch.status = body.status;
        await store.recordAudit(
          actor.email,
          body.status === 'SUSPENDED' ? 'Suspendeu conta' : 'Reactivou conta',
          target.email
        );
      }

      if (
        body?.role === 'user' ||
        body?.role === 'organizer' ||
        body?.role === 'staff' ||
        body?.role === 'admin'
      ) {
        if (body.role === 'admin' && actor.role !== 'super_admin') {
          await store.recordAudit(
            actor.email,
            'Bloqueio de segurança: tentativa de promoção a Administrador',
            target.email
          );
          return res.status(403).json({
            error: 'Apenas o Administrador Master pode promover para Administrador.',
          });
        }
        if (
          body.role === 'staff' &&
          actor.role !== 'super_admin' &&
          actor.role !== 'admin'
        ) {
          return res.status(403).json({
            error: 'Apenas Administradores podem atribuir o perfil de Funcionário.',
          });
        }
        patch.role = body.role;
        if (body.role === 'admin') {
          patch.permissions = [...ALL_STAFF_PERMISSIONS];
        } else if (body.role === 'user' || body.role === 'organizer') {
          patch.permissions = [];
        }
        await store.recordAudit(
          actor.email,
          `Alterou nível de acesso para ${body.role}`,
          target.email
        );
      }

      if (Array.isArray(body?.permissions)) {
        if (actor.role !== 'super_admin' && actor.role !== 'admin') {
          return res.status(403).json({
            error: 'Apenas Administradores podem editar permissões de funcionários.',
          });
        }
        const nextRole = patch.role || target.role;
        if (nextRole === 'staff') {
          const cleanPerms = sanitizePermissionsList(body.permissions);
          if (cleanPerms.length === 0) {
            return res.status(400).json({
              error: 'Um funcionário deve manter pelo menos 1 permissão activa.',
            });
          }
          patch.permissions = cleanPerms;
          await store.recordAudit(
            actor.email,
            `Actualizou permissões (${cleanPerms.join(', ')})`,
            target.email
          );
        }
      }

      if (typeof body?.department === 'string') {
        patch.department = sanitizeShortString(body.department, 80);
      }

      if (typeof body?.resetPassword === 'string' && body.resetPassword.length > 0) {
        if (body.resetPassword.length < 8 || body.resetPassword.length > 128) {
          return res.status(400).json({
            error: 'A nova palavra-passe deve ter entre 8 e 128 caracteres.',
          });
        }
        const nextHash = hashPassword(body.resetPassword);
        patch.passwordSalt = nextHash.salt;
        patch.passwordHash = nextHash.hash;
        await store.recordAudit(actor.email, 'Redefiniu palavra-passe', target.email);
      }

      const updated = (await store.updateUser(userId, patch)) || target;
      return res.json({ user: serializeUser(updated) });
    } catch (error) {
      console.error('Admin patch user error:', error);
      return res.status(500).json({ error: 'Erro interno ao actualizar utilizador.' });
    }
  });

  app.delete('/api/admin/users/:userId', requireAccess('manage_users'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const userId = sanitizeShortString(req.params.userId, 64);
      const target = await store.findUserById(userId);
      if (!target) {
        return res.status(404).json({ error: 'Utilizador não encontrado.' });
      }

      if (target.id === actor.id) {
        return res
          .status(403)
          .json({ error: 'Não pode eliminar a sua própria conta em sessão.' });
      }
      if (target.role === 'admin' && actor.role !== 'super_admin') {
        await store.recordAudit(
          actor.email,
          'Bloqueio de segurança: tentativa de eliminar Administrador',
          target.email
        );
        return res.status(403).json({
          error: 'Apenas o Administrador Master pode eliminar Administradores.',
        });
      }
      if (
        target.role === 'staff' &&
        actor.role !== 'super_admin' &&
        actor.role !== 'admin'
      ) {
        return res.status(403).json({
          error: 'Sem permissão para remover funcionários do sistema.',
        });
      }

      const removed = await store.deleteUser(userId);
      if (!removed) {
        return res.status(404).json({ error: 'Utilizador não encontrado.' });
      }

      await store.recordAudit(
        actor.email,
        `Removeu conta (${removed.role})`,
        removed.email
      );
      return res.json({ deleted: true, id: userId });
    } catch (error) {
      console.error('Admin delete user error:', error);
      return res.status(500).json({ error: 'Erro interno ao remover utilizador.' });
    }
  });

  // =========================================================================
  // PARTNERS, SPONSORS, SUPPORTERS, CLIENT COMPANIES & TESTIMONIALS CRUD
  // =========================================================================

  app.post('/api/admin/partners', requireAccess('manage_partners'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const body = req.body as Record<string, unknown>;
      const name = sanitizeShortString(body?.name, 100);
      const category = String(body?.category || 'partner') as PartnerCategory;

      if (name.length < 2) {
        return res.status(400).json({ error: 'Informe o nome da marca ou empresa.' });
      }
      if (!VALID_PARTNER_CATEGORIES.has(category)) {
        return res.status(400).json({ error: 'Categoria institucional inválida.' });
      }

      const partner: PlatformPartner = {
        id: `prt-${crypto.randomUUID().slice(0, 8)}`,
        name,
        category,
        sector: sanitizeShortString(body?.sector, 80) || undefined,
        description: sanitizeShortString(body?.description, 260) || undefined,
        logoUrl: sanitizeSafeImageInput(body?.logoUrl),
        websiteUrl: sanitizeSafeHttpUrl(body?.websiteUrl),
        featured: Boolean(body?.featured),
        active: body?.active !== false,
        createdAt: new Date().toISOString(),
      };

      await store.createPartner(partner);
      await store.recordAudit(actor.email, `Adicionou ${category}`, partner.name);
      return res.status(201).json({ partner });
    } catch (error) {
      console.error('Create partner error:', error);
      return res.status(500).json({ error: 'Erro interno ao guardar parceiro.' });
    }
  });

  app.patch(
    '/api/admin/partners/:partnerId',
    requireAccess('manage_partners'),
    async (req, res) => {
      try {
        const actor = (req as express.Request & { actor: ResolvedActor }).actor;
        const partnerId = sanitizeShortString(req.params.partnerId, 64);
        const body = req.body as Record<string, unknown>;
        const patch: Partial<Omit<PlatformPartner, 'id' | 'createdAt'>> = {};

        if (typeof body?.name === 'string' && body.name.trim().length >= 2) {
          patch.name = sanitizeShortString(body.name, 100);
        }
        if (typeof body?.category === 'string' && VALID_PARTNER_CATEGORIES.has(body.category as PartnerCategory)) {
          patch.category = body.category as PartnerCategory;
        }
        if (body?.sector !== undefined) {
          patch.sector = sanitizeShortString(body.sector, 80) || undefined;
        }
        if (body?.description !== undefined) {
          patch.description = sanitizeShortString(body.description, 260) || undefined;
        }
        if (body?.logoUrl !== undefined) {
          patch.logoUrl =
            body.logoUrl === null || body.logoUrl === ''
              ? undefined
              : sanitizeSafeImageInput(body.logoUrl);
        }
        if (body?.websiteUrl !== undefined) {
          patch.websiteUrl =
            body.websiteUrl === null || body.websiteUrl === ''
              ? undefined
              : sanitizeSafeHttpUrl(body.websiteUrl);
        }
        if (typeof body?.featured === 'boolean') {
          patch.featured = body.featured;
        }
        if (typeof body?.active === 'boolean') {
          patch.active = body.active;
        }

        const updated = await store.updatePartner(partnerId, patch);
        if (!updated) {
          return res.status(404).json({ error: 'Parceiro não encontrado.' });
        }
        await store.recordAudit(actor.email, 'Actualizou parceiro/empresa', updated.name);
        return res.json({ partner: updated });
      } catch (error) {
        console.error('Update partner error:', error);
        return res.status(500).json({ error: 'Erro interno ao actualizar parceiro.' });
      }
    }
  );

  app.delete(
    '/api/admin/partners/:partnerId',
    requireAccess('manage_partners'),
    async (req, res) => {
      try {
        const actor = (req as express.Request & { actor: ResolvedActor }).actor;
        const partnerId = sanitizeShortString(req.params.partnerId, 64);
        const removed = await store.deletePartner(partnerId);
        if (!removed) {
          return res.status(404).json({ error: 'Parceiro não encontrado.' });
        }
        await store.recordAudit(actor.email, 'Removeu parceiro/empresa', removed.name);
        return res.json({ deleted: true, id: partnerId });
      } catch (error) {
        console.error('Delete partner error:', error);
        return res.status(500).json({ error: 'Erro interno ao remover parceiro.' });
      }
    }
  );

  app.post('/api/admin/testimonials', requireAccess('manage_partners'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const body = req.body as Record<string, unknown>;
      const authorName = sanitizeShortString(body?.authorName, 90);
      const authorRole = sanitizeShortString(body?.authorRole, 90);
      const companyName = sanitizeShortString(body?.companyName, 100);
      const quote = sanitizeShortString(body?.quote, 500);
      const ratingRaw = Number(body?.rating);
      const rating = Number.isFinite(ratingRaw)
        ? Math.min(5, Math.max(1, Math.round(ratingRaw)))
        : 5;

      if (authorName.length < 2 || companyName.length < 2 || quote.length < 12) {
        return res.status(400).json({
          error: 'Preencha o autor, empresa e um comentário com pelo menos 12 caracteres.',
        });
      }

      const testimonial: PlatformTestimonial = {
        id: `tst-${crypto.randomUUID().slice(0, 8)}`,
        authorName,
        authorRole: authorRole || 'Cliente realiza.ao',
        companyName,
        quote,
        impactHighlight: sanitizeShortString(body?.impactHighlight, 60) || undefined,
        rating,
        avatarUrl: sanitizeSafeImageInput(body?.avatarUrl),
        featured: Boolean(body?.featured),
        active: body?.active !== false,
        createdAt: new Date().toISOString(),
      };

      await store.createTestimonial(testimonial);
      await store.recordAudit(
        actor.email,
        'Publicou comentário de cliente/empresa',
        `${testimonial.authorName} · ${testimonial.companyName}`
      );
      return res.status(201).json({ testimonial });
    } catch (error) {
      console.error('Create testimonial error:', error);
      return res.status(500).json({ error: 'Erro interno ao guardar depoimento.' });
    }
  });

  app.patch(
    '/api/admin/testimonials/:testimonialId',
    requireAccess('manage_partners'),
    async (req, res) => {
      try {
        const actor = (req as express.Request & { actor: ResolvedActor }).actor;
        const testimonialId = sanitizeShortString(req.params.testimonialId, 64);
        const body = req.body as Record<string, unknown>;
        const patch: Partial<Omit<PlatformTestimonial, 'id' | 'createdAt'>> = {};

        if (typeof body?.authorName === 'string' && body.authorName.trim().length >= 2) {
          patch.authorName = sanitizeShortString(body.authorName, 90);
        }
        if (typeof body?.authorRole === 'string') {
          patch.authorRole = sanitizeShortString(body.authorRole, 90) || 'Cliente realiza.ao';
        }
        if (typeof body?.companyName === 'string' && body.companyName.trim().length >= 2) {
          patch.companyName = sanitizeShortString(body.companyName, 100);
        }
        if (typeof body?.quote === 'string' && body.quote.trim().length >= 12) {
          patch.quote = sanitizeShortString(body.quote, 500);
        }
        if (body?.impactHighlight !== undefined) {
          patch.impactHighlight =
            sanitizeShortString(body.impactHighlight, 60) || undefined;
        }
        if (body?.rating !== undefined) {
          const r = Number(body.rating);
          if (Number.isFinite(r)) {
            patch.rating = Math.min(5, Math.max(1, Math.round(r)));
          }
        }
        if (body?.avatarUrl !== undefined) {
          patch.avatarUrl =
            body.avatarUrl === null || body.avatarUrl === ''
              ? undefined
              : sanitizeSafeImageInput(body.avatarUrl);
        }
        if (typeof body?.featured === 'boolean') {
          patch.featured = body.featured;
        }
        if (typeof body?.active === 'boolean') {
          patch.active = body.active;
        }

        const updated = await store.updateTestimonial(testimonialId, patch);
        if (!updated) {
          return res.status(404).json({ error: 'Comentário não encontrado.' });
        }
        await store.recordAudit(actor.email, 'Actualizou depoimento', updated.companyName);
        return res.json({ testimonial: updated });
      } catch (error) {
        console.error('Update testimonial error:', error);
        return res.status(500).json({ error: 'Erro interno ao actualizar depoimento.' });
      }
    }
  );

  app.delete(
    '/api/admin/testimonials/:testimonialId',
    requireAccess('manage_partners'),
    async (req, res) => {
      try {
        const actor = (req as express.Request & { actor: ResolvedActor }).actor;
        const testimonialId = sanitizeShortString(req.params.testimonialId, 64);
        const removed = await store.deleteTestimonial(testimonialId);
        if (!removed) {
          return res.status(404).json({ error: 'Comentário não encontrado.' });
        }
        await store.recordAudit(actor.email, 'Removeu depoimento', removed.companyName);
        return res.json({ deleted: true, id: testimonialId });
      } catch (error) {
        console.error('Delete testimonial error:', error);
        return res.status(500).json({ error: 'Erro interno ao remover depoimento.' });
      }
    }
  );

  app.post('/api/admin/coupons', requireAccess('manage_coupons'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const body = req.body as Record<string, unknown>;
      const code = sanitizeShortString(body?.code, 24).toUpperCase();
      const discountPct = Number(body?.discountPct);

      if (!COUPON_REGEX.test(code)) {
        return res.status(400).json({
          error: 'Código inválido. Use 3 a 24 letras maiúsculas, números ou hífen.',
        });
      }
      if (!Number.isFinite(discountPct) || discountPct < 1 || discountPct > 50) {
        return res
          .status(400)
          .json({ error: 'O desconto do cupão deve estar entre 1% e 50%.' });
      }

      const record: CouponRecord = {
        code,
        discountRate: Number((discountPct / 100).toFixed(4)),
        active: true,
        createdAt: new Date().toISOString(),
      };
      await store.upsertCoupon(record);
      await store.recordAudit(actor.email, `Criou cupão (${discountPct}% OFF)`, code);

      return res.status(201).json({ coupon: record });
    } catch (error) {
      console.error('Admin create coupon error:', error);
      return res.status(500).json({ error: 'Erro interno ao criar cupão.' });
    }
  });

  app.delete('/api/admin/coupons/:code', requireAccess('manage_coupons'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const code = sanitizeShortString(req.params.code, 24).toUpperCase();
      const deleted = await store.deleteCoupon(code);
      if (!deleted) {
        return res.status(404).json({ error: 'Cupão não encontrado.' });
      }
      await store.recordAudit(actor.email, 'Removeu cupão promocional', code);
      return res.json({ deleted: true, code });
    } catch (error) {
      console.error('Admin delete coupon error:', error);
      return res.status(500).json({ error: 'Erro interno ao remover cupão.' });
    }
  });

  app.patch('/api/admin/settings', requireAccess('manage_settings'), async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const body = req.body as Record<string, unknown>;
      const patch: Partial<{
        serviceFeeRate: number;
        mcxEntityCode: string;
        maintenanceNotice: string;
      }> = {};

      if (body?.serviceFeeRate !== undefined) {
        const rate = Number(body.serviceFeeRate);
        if (!Number.isFinite(rate) || rate < 0 || rate > 0.2) {
          return res
            .status(400)
            .json({ error: 'A taxa de serviço deve estar entre 0% e 20%.' });
        }
        patch.serviceFeeRate = Number(rate.toFixed(4));
      }
      if (typeof body?.mcxEntityCode === 'string') {
        const cleanEntity = body.mcxEntityCode.trim();
        if (!/^\d{5}$/.test(cleanEntity)) {
          return res
            .status(400)
            .json({ error: 'A Entidade EMIS deve conter exactamente 5 dígitos.' });
        }
        patch.mcxEntityCode = cleanEntity;
      }
      if (typeof body?.maintenanceNotice === 'string') {
        patch.maintenanceNotice = sanitizeShortString(body.maintenanceNotice, 180);
      }

      const updated = await store.updatePlatformSettings(patch);
      await store.recordAudit(
        actor.email,
        `Actualizou configurações (Taxa ${(updated.serviceFeeRate * 100).toFixed(1)}%, Entidade ${updated.mcxEntityCode})`,
        'Plataforma realiza.ao'
      );

      return res.json({
        settings: {
          serviceFeeRate: updated.serviceFeeRate,
          mcxEntityCode: updated.mcxEntityCode,
          mcxMode: MCX_FRAME_TOKEN ? 'live' : MCX_SANDBOX_ENABLED ? 'sandbox' : 'unavailable',
          maintenanceNotice: updated.maintenanceNotice,
        },
      });
    } catch (error) {
      console.error('Admin settings error:', error);
      return res.status(500).json({ error: 'Erro interno ao guardar configurações.' });
    }
  });

  // =========================================================================
  // MULTICAIXA EXPRESS (EMIS) PAYMENT & TICKET VERIFICATION ROUTES
  // =========================================================================

  // Public gateway configuration (never returns secrets)
  app.get('/api/payments/mcx/config', async (_req, res) => {
    try {
      const settings = await store.getPlatformSettings();
      return res.json({
        mode: MCX_FRAME_TOKEN ? 'live' : MCX_SANDBOX_ENABLED ? 'sandbox' : 'unavailable',
        currency: 'AOA',
        entityCode: settings.mcxEntityCode,
        serviceFeeRate: settings.serviceFeeRate,
        expressTimeoutSeconds: 90,
        maintenanceNotice: settings.maintenanceNotice,
      });
    } catch (error) {
      console.error('MCX config error:', error);
      return res.status(500).json({ error: 'Erro interno ao carregar configuração Multicaixa.' });
    }
  });

  // Initiate Multicaixa Express (Push App) or Multicaixa Reference payment
  app.post('/api/payments/mcx/initiate', async (req, res) => {
    let reservedTxId: string | null = null;
    let createdTxId: string | null = null;
    try {
      if (!MCX_FRAME_TOKEN && !MCX_SANDBOX_ENABLED) {
        return res.status(503).json({
          error: 'Pagamentos temporariamente indisponíveis. O gateway Multicaixa Express ainda não está configurado.',
        });
      }

      const body = req.body as Record<string, unknown>;
      const method =
        body?.method === 'mcx_reference' ? 'mcx_reference' : 'mcx_express';
      const buyerName = sanitizeShortString(body?.buyerName, 100);
      const buyerEmail = sanitizeShortString(body?.buyerEmail, 120);
      const phone = normalizeAngolaPhone(body?.phone);
      const couponRaw = sanitizeShortString(body?.couponCode, 30).toUpperCase();
      const rawItems = Array.isArray(body?.items) ? body.items : [];

      if (buyerName.length < 3) {
        return res
          .status(400)
          .json({ error: 'Informe o nome completo do titular (mínimo 3 caracteres).' });
      }
      if (!EMAIL_REGEX.test(buyerEmail)) {
        return res.status(400).json({ error: 'Informe um endereço de e-mail válido.' });
      }
      if (!ANGOLA_PHONE_REGEX.test(phone)) {
        return res.status(400).json({
          error:
            'Número de telemóvel inválido. Utilize um número angolano de 9 dígitos (ex.: 923 456 789).',
        });
      }
      if (rawItems.length === 0 || rawItems.length > 20) {
        return res
          .status(400)
          .json({ error: 'O carrinho de bilhetes está vazio ou inválido.' });
      }

      const items: StoredLineItem[] = [];
      let subtotalKz = 0;

      for (const raw of rawItems) {
        if (!raw || typeof raw !== 'object') {
          return res.status(400).json({ error: 'Item de bilhete inválido.' });
        }
        const entry = raw as Record<string, unknown>;
        const quantity = Number(entry.quantity);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
          return res.status(400).json({ error: 'Quantidade de bilhetes inválida.' });
        }
        if (entry.source === 'resale') {
          return res.status(409).json({
            error: 'A revenda ainda não está ligada ao inventário seguro do servidor. Este bilhete não pode ser cobrado.',
          });
        }

        const eventId = sanitizeShortString(entry.eventId, 60);
        const tierId = sanitizeShortString(entry.tierId, 60);
        const catalogEvent = await store.getEventById(eventId);
        const catalogTier = catalogEvent?.tiers.find((tier) => tier.id === tierId);
        if (!catalogEvent || !catalogTier) {
          return res.status(409).json({
            error: 'Evento ou lote não existe no catálogo validado pelo servidor.',
          });
        }

        items.push({
          eventId: catalogEvent.id,
          eventTitle: catalogEvent.title,
          eventDate: catalogEvent.dateLabel,
          eventVenue: catalogEvent.venue,
          eventCity: catalogEvent.city,
          tierId: catalogTier.id,
          tierName: catalogTier.name,
          unitPriceKz: catalogTier.priceKz,
          quantity,
          source: 'official',
        });
      }

      const settings = await store.getPlatformSettings();
      const matchedCoupon = couponRaw ? await store.getCoupon(couponRaw) : null;
      const couponRate = matchedCoupon && matchedCoupon.active ? matchedCoupon.discountRate : 0;


      const txId = crypto.randomUUID();
      const orderId = `RLZ-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999).toString()}`;
      const mcxReference = generateMcxReference();
      const now = Date.now();
      const ttlMs = method === 'mcx_express' ? 90 * 1000 : 48 * 60 * 60 * 1000;

      const reservedItems = await store.reserveTicketInventory(
        txId,
        items.map((item) => ({ eventId: item.eventId, tierId: item.tierId, quantity: item.quantity }))
      );
      reservedTxId = txId;
      for (const item of items) {
        const reserved = reservedItems.find((entry) => entry.eventId === item.eventId && entry.tierId === item.tierId);
        if (!reserved) throw new Error('INVENTORY_RESERVATION_MISMATCH');
        item.unitPriceKz = reserved.unitPriceKz;
      }
      subtotalKz = items.reduce((sum, item) => sum + item.unitPriceKz * item.quantity, 0);
      const serviceFeeKz = Math.round(subtotalKz * settings.serviceFeeRate);
      const discountKz = couponRate > 0 ? Math.round(subtotalKz * couponRate) : 0;
      const amountKz = Math.max(500, subtotalKz + serviceFeeKz - discountKz);

      const tx: StoredTransaction = {
        txId,
        orderId,
        mode: MCX_FRAME_TOKEN ? 'live' : 'sandbox',
        method,
        status: 'PENDING',
        subtotalKz,
        serviceFeeKz,
        discountKz,
        couponCode: couponRate > 0 ? couponRaw : undefined,
        amountKz,
        mcxReference,
        entityCode: settings.mcxEntityCode,
        phone,
        phoneMasked: maskPhone(phone),
        buyerName,
        buyerEmail,
        items,
        createdAt: new Date(now).toISOString(),
        expiresAt: new Date(now + ttlMs).toISOString(),
      };

      await store.createTransaction(tx);
      reservedTxId = null;
      createdTxId = txId;

      // If live EMIS GPO token is configured in server environment, request real WebFrame token
      if (MCX_FRAME_TOKEN) {
        const callbackBase = (process.env.APP_URL || '').replace(/\/$/, '');
        const emisResponse = await fetch(EMIS_GPO_TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reference: orderId,
            amount: amountKz,
            token: MCX_FRAME_TOKEN,
            mobile: method === 'mcx_express' ? 'PAYMENT' : 'DISABLED',
            card: 'DISABLED',
            qrCode: 'PAYMENT',
            callbackUrl: callbackBase ? `${callbackBase}/api/payments/mcx/webhook` : undefined,
          }),
        });

        if (!emisResponse.ok) {
          await store.updateTransaction(txId, {
            status: 'DECLINED',
            declineReason: 'O gateway EMIS recusou a iniciação do pagamento.',
          });
          await store.releaseTicketInventory(txId);
          createdTxId = null;
          return res.status(502).json({
            error:
              'Não foi possível iniciar a sessão no gateway EMIS Multicaixa Express. Verifique as credenciais configuradas.',
          });
        }

        const emisData = (await emisResponse.json()) as { id?: string };
        if (!emisData.id) {
          await store.updateTransaction(txId, {
            status: 'DECLINED',
            declineReason: 'O gateway EMIS não devolveu um identificador de sessão.',
          });
          await store.releaseTicketInventory(txId);
          createdTxId = null;
          return res.status(502).json({
            error: 'O gateway EMIS não devolveu uma sessão de pagamento válida.',
          });
        }
        tx.frameUrl = `${EMIS_GPO_FRAME_BASE}?token=${encodeURIComponent(emisData.id)}`;
        await store.updateTransaction(txId, { frameUrl: tx.frameUrl });
      }

      createdTxId = null;
      return res.status(201).json(serializeTx(tx));
    } catch (err) {
      if (reservedTxId) {
        try { await store.releaseTicketInventory(reservedTxId); } catch (releaseError) {
          console.error('Inventory release after initiation failure:', releaseError);
        }
      }
      if (createdTxId) {
        try {
          await store.updateTransaction(createdTxId, {
            status: 'DECLINED',
            declineReason: 'Falha ao comunicar com o gateway de pagamentos.',
          });
          await store.releaseTicketInventory(createdTxId);
        } catch (releaseError) {
          console.error('Transaction cleanup after gateway failure:', releaseError);
        }
      }
      console.error('MCX initiate error:', err);
      return res
        .status(500)
        .json({ error: 'Erro interno ao iniciar pagamento Multicaixa Express.' });
    }
  });

  // Poll transaction status
  app.get('/api/payments/mcx/status/:txId', async (req, res) => {
    try {
      const txId = sanitizeShortString(req.params.txId, 64);
      let tx = await store.getTransactionById(txId);
      if (!tx) {
        return res.status(404).json({ error: 'Transação não encontrada.' });
      }

      if (tx.status === 'PENDING' && Date.now() > new Date(tx.expiresAt).getTime()) {
        const declineReason = 'Tempo limite de autorização no Multicaixa Express expirado.';
        tx =
          (await store.updateTransaction(txId, {
            status: 'EXPIRED',
            declineReason,
          })) || { ...tx, status: 'EXPIRED', declineReason };
        await store.releaseTicketInventory(txId);
      }

      return res.json(serializeTx(tx));
    } catch (error) {
      console.error('MCX status error:', error);
      return res.status(500).json({ error: 'Erro interno ao consultar estado do pagamento.' });
    }
  });

  // Sandbox confirmation / decline simulator (strictly disabled when live MCX_FRAME_TOKEN is configured)
  app.post('/api/payments/mcx/sandbox-action', async (req, res) => {
    try {
      if (IS_PRODUCTION_DEPLOYMENT || MCX_FRAME_TOKEN || !MCX_SANDBOX_ENABLED) {
        return res
          .status(403)
          .json({ error: 'Simulação de pagamentos desactivada neste ambiente.' });
      }

      const body = req.body as Record<string, unknown>;
      const txId = sanitizeShortString(body?.txId, 64);
      const action = body?.action;

      if (action !== 'approve' && action !== 'decline') {
        return res.status(400).json({ error: 'Ação inválida.' });
      }

      const tx = await store.getTransactionById(txId);
      if (!tx) {
        return res.status(404).json({ error: 'Transação não encontrada.' });
      }

      if (tx.status !== 'PENDING') {
        return res.json(serializeTx(tx));
      }

      if (Date.now() > new Date(tx.expiresAt).getTime()) {
        const declineReason = 'Tempo limite expirado antes da confirmação.';
        const expired =
          (await store.updateTransaction(txId, {
            status: 'EXPIRED',
            declineReason,
          })) || { ...tx, status: 'EXPIRED', declineReason };
        await store.releaseTicketInventory(txId);
        return res.json(serializeTx(expired));
      }

      if (action === 'approve') {
        await store.settleTicketInventory(txId);
        const paidAt = new Date().toISOString();
        const tickets = mintTicketsForTransaction(tx);
        const approved =
          (await store.updateTransaction(txId, {
            status: 'AUTHORIZED',
            paidAt,
            tickets,
          })) || { ...tx, status: 'AUTHORIZED', paidAt, tickets };
        return res.json(serializeTx(approved));
      }

      await store.releaseTicketInventory(txId);
      const declineReason =
        'Pagamento recusado pelo titular na aplicação Multicaixa Express.';
      const declined =
        (await store.updateTransaction(txId, {
          status: 'DECLINED',
          declineReason,
        })) || { ...tx, status: 'DECLINED', declineReason };

      return res.json(serializeTx(declined));
    } catch (error) {
      console.error('MCX sandbox action error:', error);
      return res.status(500).json({ error: 'Erro interno ao processar pagamento.' });
    }
  });

  // EMIS GPO Webhook callback endpoint (fail-closed unless callback secret is configured)
  app.post('/api/payments/mcx/webhook', async (req, res) => {
    try {
      if (!MCX_CALLBACK_SECRET) {
        return res
          .status(503)
          .json({ error: 'Webhook EMIS não configurado no servidor.' });
      }

      const providedSig = String(req.headers['x-mcx-signature'] || '');
      const rawBody =
        (req as express.Request & { rawBody?: Buffer }).rawBody ||
        Buffer.from(JSON.stringify(req.body || {}));
      const expectedSig = crypto
        .createHmac('sha256', MCX_CALLBACK_SECRET)
        .update(rawBody)
        .digest('hex');

      const a = Buffer.from(expectedSig, 'utf8');
      const b = Buffer.from(providedSig, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ error: 'Assinatura de webhook inválida.' });
      }

      const body = req.body as Record<string, unknown>;
      const reference = sanitizeShortString(body?.reference, 64);
      const status = String(body?.status || '').toUpperCase();

      const tx = await store.findTransactionByReference(reference);
      if (tx && tx.status === 'PENDING') {
        if (status === 'ACCEPTED' || status === 'PAID' || status === 'AUTHORIZED') {
          await store.settleTicketInventory(tx.txId);
          const paidAt = new Date().toISOString();
          const tickets = tx.tickets || mintTicketsForTransaction(tx);
          await store.updateTransaction(tx.txId, {
            status: 'AUTHORIZED',
            paidAt,
            tickets,
          });
        } else if (status === 'REJECTED' || status === 'DECLINED') {
          await store.releaseTicketInventory(tx.txId);
          await store.updateTransaction(tx.txId, {
            status: 'DECLINED',
            declineReason: 'Transação recusada pela rede EMIS.',
          });
        }
      }

      return res.status(200).json({ received: true });
    } catch (error) {
      console.error('MCX webhook error:', error);
      return res.status(500).json({ error: 'Erro interno ao processar webhook.' });
    }
  });

  app.get('/api/tickets/checkins', requireUser, async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const canManageAll = hasAdminPanelAccess(actor.role) &&
        hasPermission(actor.role, actor.permissions, 'manage_events');
      if (!canManageAll && actor.role !== 'organizer') {
        return res.status(403).json({ error: 'Acesso restrito a organizadores e equipa autorizada.' });
      }
      const logs = await store.listTicketCheckins(200, actor.id, canManageAll);
      return res.json({
        logs: logs.map((entry) => ({
          id: entry.ticketCode,
          ticketCode: entry.ticketCode,
          holderName: entry.holderName,
          eventTitle: entry.eventTitle,
          tierName: entry.tierName,
          result: 'VALID',
          scannedAt: entry.checkedInAt,
          note: `Entrada registada por ${entry.checkedInBy}.`,
        })),
      });
    } catch (error) {
      console.error('List check-ins error:', error);
      return res.status(500).json({ error: 'Não foi possível carregar o histórico de entradas.' });
    }
  });

  // Atomic ticket check-in: a ticket can be consumed only once across all scanners.
  app.post('/api/tickets/verify', requireUser, async (req, res) => {
    try {
      const actor = (req as express.Request & { actor: ResolvedActor }).actor;
      const canManageAll = hasAdminPanelAccess(actor.role) &&
        hasPermission(actor.role, actor.permissions, 'manage_events');
      if (!canManageAll && actor.role !== 'organizer') {
        return res.status(403).json({
          valid: false,
          result: 'INVALID',
          reason: 'A validação de entradas está restrita a organizadores e equipa autorizada.',
        });
      }

      const body = req.body as Record<string, unknown>;
      const code = sanitizeShortString(body?.code, 64).toUpperCase();
      if (!code) {
        return res.status(400).json({
          valid: false,
          result: 'INVALID',
          reason: 'Código do bilhete em falta.',
        });
      }

      const result = await store.checkInTicket(code, actor.id, verifyTicketSignature, canManageAll);
      if (result.status === 'FORBIDDEN') {
        return res.status(403).json({
          valid: false,
          result: 'INVALID',
          signatureVerified: true,
          reason: 'Este evento não pertence à sua conta de organizador.',
        });
      }
      if (result.status === 'NOT_FOUND') {
        return res.status(404).json({
          valid: false,
          result: 'INVALID',
          signatureVerified: false,
          reason: 'Bilhete não encontrado ou pagamento ainda não autorizado.',
        });
      }
      if (result.status === 'INVALID_SIGNATURE') {
        return res.status(403).json({
          valid: false,
          result: 'INVALID',
          signatureVerified: false,
          reason: 'Assinatura criptográfica inválida.',
        });
      }
      if (result.status === 'ALREADY_USED') {
        return res.status(409).json({
          valid: false,
          result: 'ALREADY_USED',
          signatureVerified: true,
          ticket: result.ticket,
          checkedInAt: result.ticket?.checkedInAt,
          reason: 'Este bilhete já foi utilizado. Entrada bloqueada.',
        });
      }

      return res.status(200).json({
        valid: true,
        result: 'VALID',
        signatureVerified: true,
        ticket: result.ticket,
        checkedInAt: result.checkedInAt,
        reason: 'Entrada autorizada e registada.',
      });
    } catch (error) {
      console.error('Ticket check-in error:', error);
      return res.status(500).json({
        valid: false,
        result: 'INVALID',
        reason: 'Não foi possível validar o bilhete. Tente novamente.',
      });
    }
  });

  return app;
}
