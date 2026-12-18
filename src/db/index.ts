import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.ts';

let poolInstance: Pool | null = null;

export function redactDatabaseUri(text: string): string {
  return text.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[REDACTED_DATABASE_URI]');
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export async function resetPool(): Promise<void> {
  if (!poolInstance) return;
  const old = poolInstance;
  poolInstance = null;
  try {
    await old.end();
  } catch {
    // ignore cleanup errors on broken pool
  }
}

export function getPool(): Pool | null {
  if (!isDatabaseConfigured()) {
    return null;
  }
  if (!poolInstance) {
    const connectionString = process.env.DATABASE_URL!.trim();
    const requiresSsl =
      connectionString.includes('neon.tech') ||
      connectionString.includes('sslmode=require') ||
      process.env.NODE_ENV === 'production';

    poolInstance = new Pool({
      connectionString,
      ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
    });

    poolInstance.on('error', (err) => {
      console.error('[DB Pool] Unexpected idle client error:', redactDatabaseUri(err.message));
    });
  }
  return poolInstance;
}

export async function pingDatabase(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false;
  const pool = getPool();
  if (!pool) return false;
  try {
    await pool.query('SELECT 1 AS ok');
    return true;
  } catch {
    return false;
  }
}

export function getDb() {
  const pool = getPool();
  if (!pool) return null;
  return drizzle(pool, { schema });
}
