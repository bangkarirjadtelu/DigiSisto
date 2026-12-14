import { desc, eq, sql } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getDb, schema } from '../../db/index.js';
import { assertPermission, authenticateRequest, resolveUnitScope } from '../lib/auth.js';
import { HttpError, sendJson } from '../lib/http.js';

export async function handleHistoryRoute(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const session = await authenticateRequest(req);
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    throw new HttpError(405, 'Metode tidak diizinkan untuk riwayat append-only.', 'METHOD_NOT_ALLOWED');
  }

  const type = (url.searchParams.get('type') || 'employees').trim();
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(url.searchParams.get('pageSize') || '25', 10) || 25),
  );
  const unitScope = resolveUnitScope(session, url.searchParams.get('unit'));
  const db = getDb();

  if (type === 'employees') {
    assertPermission(session, 'employees:read');
    const whereClause = unitScope ? eq(schema.employees.unitCode, unitScope) : undefined;

    const [countRows, rows] = await Promise.all([
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(schema.employeeHistory)
        .innerJoin(schema.employees, eq(schema.employeeHistory.employeeId, schema.employees.id))
        .where(whereClause),
      db
        .select({
          id: schema.employeeHistory.id,
          employeeId: schema.employeeHistory.employeeId,
          employeeNip: schema.employees.nip,
          employeeName: schema.employees.name,
          unitCode: schema.employees.unitCode,
          changeType: schema.employeeHistory.changeType,
          description: schema.employeeHistory.description,
          oldValue: schema.employeeHistory.oldValue,
          newValue: schema.employeeHistory.newValue,
          actorEmail: schema.employeeHistory.actorEmail,
          createdAt: schema.employeeHistory.createdAt,
        })
        .from(schema.employeeHistory)
        .innerJoin(schema.employees, eq(schema.employeeHistory.employeeId, schema.employees.id))
        .where(whereClause)
        .orderBy(desc(schema.employeeHistory.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const total = countRows[0]?.total ?? 0;
    sendJson(res, 200, {
      ok: true,
      type,
      items: rows,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
    return;
  }

  if (type === 'formations') {
    assertPermission(session, 'formations:read');
    const whereClause = unitScope ? eq(schema.formations.unitCode, unitScope) : undefined;

    const [countRows, rows] = await Promise.all([
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(schema.formationHistory)
        .leftJoin(schema.formations, eq(schema.formationHistory.formationId, schema.formations.id))
        .where(whereClause),
      db
        .select({
          id: schema.formationHistory.id,
          formationId: schema.formationHistory.formationId,
          formationCode: schema.formationHistory.formationCode,
          sotkTitle: schema.formations.sotkTitle,
          unitCode: schema.formations.unitCode,
          eventType: schema.formationHistory.eventType,
          summary: schema.formationHistory.summary,
          actorEmail: schema.formationHistory.actorEmail,
          createdAt: schema.formationHistory.createdAt,
        })
        .from(schema.formationHistory)
        .leftJoin(schema.formations, eq(schema.formationHistory.formationId, schema.formations.id))
        .where(whereClause)
        .orderBy(desc(schema.formationHistory.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const total = countRows[0]?.total ?? 0;
    sendJson(res, 200, {
      ok: true,
      type,
      items: rows,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
    return;
  }

  if (type === 'audit') {
    assertPermission(session, 'audit:read');
    const [countRows, rows] = await Promise.all([
      db.select({ total: sql<number>`count(*)::int` }).from(schema.auditLogs),
      db
        .select()
        .from(schema.auditLogs)
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
    ]);

    const total = countRows[0]?.total ?? 0;
    sendJson(res, 200, {
      ok: true,
      type,
      items: rows,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    });
    return;
  }

  throw new HttpError(400, 'Tipe riwayat tidak valid.', 'INVALID_HISTORY_TYPE');
}
