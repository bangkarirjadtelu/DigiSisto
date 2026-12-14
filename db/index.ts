import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import ws from 'ws';
import * as schema from './schema.js';

if (typeof globalThis.WebSocket === 'undefined') {
  neonConfig.webSocketConstructor = ws;
}

let cachedPool: Pool | null = null;
let cachedDb: NeonDatabase<typeof schema> | null = null;

function resolveConnectionString(preferUnpooled = false): string {
  const url = preferUnpooled
    ? process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
    : process.env.DATABASE_URL || process.env.DATABASE_URL_UNPOOLED;

  if (!url) {
    throw new Error('Konfigurasi koneksi database belum tersedia.');
  }
  return url;
}

export function getPool(): Pool {
  if (!cachedPool) {
    cachedPool = new Pool({
      connectionString: resolveConnectionString(false),
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }
  return cachedPool;
}

export function getDb(): NeonDatabase<typeof schema> {
  if (!cachedDb) {
    cachedDb = drizzle(getPool(), { schema });
  }
  return cachedDb;
}

export async function withDirectDb<T>(
  callback: (db: NeonDatabase<typeof schema>) => Promise<T>,
): Promise<T> {
  const directPool = new Pool({
    connectionString: resolveConnectionString(true),
    max: 3,
  });
  const directDb = drizzle(directPool, { schema });
  try {
    return await callback(directDb);
  } finally {
    await directPool.end();
  }
}

export { schema };
