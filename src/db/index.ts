import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import * as schema from './schema.ts';

export type NeonDb = NeonHttpDatabase<typeof schema>;

let cachedSql: NeonQueryFunction<false, false> | null = null;
let cachedDb: NeonDb | null = null;
let schemaBootstrapPromise: Promise<void> | null = null;

export function isNeonConfigured(): boolean {
  const url = (process.env.DATABASE_URL || '').trim();
  return url.startsWith('postgres://') || url.startsWith('postgresql://');
}

export function getNeonSql(): NeonQueryFunction<false, false> | null {
  if (!isNeonConfigured()) return null;
  if (!cachedSql) {
    cachedSql = neon((process.env.DATABASE_URL || '').trim());
  }
  return cachedSql;
}

export function getNeonDb(): NeonDb | null {
  const sql = getNeonSql();
  if (!sql) return null;
  if (!cachedDb) {
    cachedDb = drizzle(sql, { schema });
  }
  return cachedDb;
}

/**
 * Ensures Neon PostgreSQL tables and default records exist on first request
 * so production deployments on Vercel + Neon work immediately even before
 * running `npm run db:push`.
 */
export async function ensureNeonSchema(initialMcxEntityCode: string): Promise<void> {
  const sql = getNeonSql();
  if (!sql) return;

  if (!schemaBootstrapPromise) {
    schemaBootstrapPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          phone TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user',
          status TEXT NOT NULL DEFAULT 'ACTIVE',
          permissions JSONB,
          department TEXT,
          created_by TEXT,
          password_salt TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          created_at TEXT NOT NULL,
          last_login_at TEXT
        )
      `;

      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS permissions JSONB`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS department TEXT`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS created_by TEXT`;
      await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS status_reason TEXT`;

      await sql`
        CREATE TABLE IF NOT EXISTS admin_credentials (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          claimed_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS revoked_tokens (
          jti TEXT PRIMARY KEY,
          expires_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS platform_settings (
          id TEXT PRIMARY KEY,
          service_fee_rate DOUBLE PRECISION NOT NULL DEFAULT 0.05,
          mcx_entity_code TEXT NOT NULL DEFAULT '00741',
          maintenance_notice TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS coupons (
          code TEXT PRIMARY KEY,
          discount_rate DOUBLE PRECISION NOT NULL,
          active BOOLEAN NOT NULL DEFAULT true,
          created_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS transactions (
          tx_id TEXT PRIMARY KEY,
          order_id TEXT NOT NULL UNIQUE,
          mode TEXT NOT NULL,
          method TEXT NOT NULL,
          status TEXT NOT NULL,
          subtotal_kz INTEGER NOT NULL,
          service_fee_kz INTEGER NOT NULL,
          discount_kz INTEGER NOT NULL DEFAULT 0,
          coupon_code TEXT,
          amount_kz INTEGER NOT NULL,
          mcx_reference TEXT NOT NULL,
          entity_code TEXT NOT NULL,
          phone TEXT NOT NULL,
          phone_masked TEXT NOT NULL,
          buyer_name TEXT NOT NULL,
          buyer_email TEXT NOT NULL,
          items JSONB NOT NULL,
          tickets JSONB,
          frame_url TEXT,
          decline_reason TEXT,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          paid_at TEXT
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS admin_audit_logs (
          id TEXT PRIMARY KEY,
          actor_email TEXT NOT NULL,
          action TEXT NOT NULL,
          target TEXT NOT NULL,
          severity TEXT NOT NULL DEFAULT 'info',
          category TEXT NOT NULL DEFAULT 'system',
          created_at TEXT NOT NULL
        )
      `;
      await sql`ALTER TABLE admin_audit_logs ADD COLUMN IF NOT EXISTS severity TEXT NOT NULL DEFAULT 'info'`;
      await sql`ALTER TABLE admin_audit_logs ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'system'`;

      await sql`
        CREATE TABLE IF NOT EXISTS platform_partners (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL,
          sector TEXT,
          description TEXT,
          logo_url TEXT,
          website_url TEXT,
          featured BOOLEAN NOT NULL DEFAULT false,
          active BOOLEAN NOT NULL DEFAULT true,
          created_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS platform_testimonials (
          id TEXT PRIMARY KEY,
          author_name TEXT NOT NULL,
          author_role TEXT NOT NULL,
          company_name TEXT NOT NULL,
          quote TEXT NOT NULL,
          impact_highlight TEXT,
          rating INTEGER NOT NULL DEFAULT 5,
          avatar_url TEXT,
          featured BOOLEAN NOT NULL DEFAULT false,
          active BOOLEAN NOT NULL DEFAULT true,
          created_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS ticket_inventory (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          tier_id TEXT NOT NULL,
          tier_name TEXT NOT NULL,
          owner_user_id TEXT,
          quantidade_total INTEGER NOT NULL,
          quantidade_vendida INTEGER NOT NULL DEFAULT 0,
          quantidade_reservada INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'ATIVO',
          updated_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS issued_tickets (
          id TEXT PRIMARY KEY,
          qr_token TEXT NOT NULL UNIQUE,
          code TEXT NOT NULL UNIQUE,
          signature TEXT NOT NULL,
          order_id TEXT NOT NULL,
          mcx_reference TEXT NOT NULL,
          event_id TEXT NOT NULL,
          event_title TEXT NOT NULL,
          event_date TEXT NOT NULL,
          event_venue TEXT NOT NULL,
          event_city TEXT NOT NULL,
          tier_id TEXT NOT NULL,
          tier_name TEXT NOT NULL,
          unit_price_kz INTEGER NOT NULL,
          holder_name TEXT NOT NULL,
          holder_email TEXT NOT NULL,
          holder_phone TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'VALIDO',
          issued_at TEXT NOT NULL,
          checked_in_at TEXT,
          checked_in_by TEXT,
          source TEXT NOT NULL DEFAULT 'official',
          seller_name TEXT
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS checkin_logs (
          id TEXT PRIMARY KEY,
          ticket_code TEXT NOT NULL,
          holder_name TEXT NOT NULL,
          event_id TEXT,
          event_title TEXT NOT NULL,
          tier_name TEXT NOT NULL,
          result TEXT NOT NULL,
          scanned_at TEXT NOT NULL,
          scanned_by TEXT,
          first_used_at TEXT,
          note TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS event_waitlist (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          event_title TEXT NOT NULL,
          tier_id TEXT,
          tier_name TEXT,
          name TEXT NOT NULL,
          contact TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS system_notifications (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          type TEXT NOT NULL DEFAULT 'info',
          audience TEXT NOT NULL DEFAULT 'all',
          target_user_id TEXT,
          target_user_email TEXT,
          cta_label TEXT,
          cta_url TEXT,
          active BOOLEAN NOT NULL DEFAULT true,
          read_by_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          created_by TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS site_content (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_by TEXT,
          updated_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS promo_campaigns (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          subtitle TEXT,
          cta_label TEXT,
          target_event_id TEXT,
          external_url TEXT,
          image_url TEXT,
          kind TEXT NOT NULL DEFAULT 'banner',
          target_screen TEXT NOT NULL DEFAULT 'all',
          behavior TEXT NOT NULL DEFAULT 'slide',
          accent_tone TEXT NOT NULL DEFAULT 'orange',
          auto_hide_seconds INTEGER NOT NULL DEFAULT 0,
          impressions INTEGER NOT NULL DEFAULT 0,
          clicks INTEGER NOT NULL DEFAULT 0,
          active BOOLEAN NOT NULL DEFAULT true,
          created_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE TABLE IF NOT EXISTS page_visits (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          page TEXT NOT NULL,
          path TEXT NOT NULL,
          event_id TEXT,
          user_id TEXT,
          device_type TEXT NOT NULL DEFAULT 'desktop',
          referrer TEXT,
          created_at TEXT NOT NULL
        )
      `;

      const now = new Date().toISOString();
      await sql`
        INSERT INTO platform_settings (id, service_fee_rate, mcx_entity_code, maintenance_notice, updated_at)
        VALUES ('default', 0.05, ${initialMcxEntityCode}, '', ${now})
        ON CONFLICT (id) DO NOTHING
      `;

      await sql`
        INSERT INTO coupons (code, discount_rate, active, created_at)
        VALUES
          ('BUYTICKET10', 0.1, true, '2026-12-01T09:00:00.000Z'),
          ('SAFETICKET5', 0.05, true, '2026-12-01T09:00:00.000Z')
        ON CONFLICT (code) DO NOTHING
      `;
    })().catch((err) => {
      schemaBootstrapPromise = null;
      throw err;
    });
  }

  await schemaBootstrapPromise;
}
