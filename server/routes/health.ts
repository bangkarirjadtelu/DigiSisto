import { sql } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getDb } from '../../db/index.js';
import { sendJson } from '../lib/http.js';

export async function handleHealthRoute(_req: IncomingMessage, res: ServerResponse): Promise<void> {
  const db = getDb();
  await db.execute(sql`SELECT 1`);
  sendJson(res, 200, {
    ok: true,
    service: 'digisisto-api',
    database: 'connected',
    timestamp: new Date().toISOString(),
  });
}
