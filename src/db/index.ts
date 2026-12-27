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
          created_at TEXT NOT NULL
        )
      `;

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
        CREATE TABLE IF NOT EXISTS ticket_checkins (
          ticket_code TEXT PRIMARY KEY,
          transaction_id TEXT NOT NULL REFERENCES transactions(tx_id),
          checked_in_by TEXT NOT NULL,
          checked_in_at TEXT NOT NULL
        )
      `;

      await sql`
        CREATE INDEX IF NOT EXISTS ticket_checkins_transaction_idx
        ON ticket_checkins (transaction_id)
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
