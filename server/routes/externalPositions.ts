import { and, desc, eq, ilike, or, sql } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { getDb, schema } from '../../db/index.js';
import {
  assertCsrfValid,
  assertPermission,
  assertRecordUnitAllowed,
  authenticateRequest,
  resolveUnitScope,
  writeAuditLog,
} from '../lib/auth.js';
import { HttpError, getClientIp, readJsonBody, sendJson } from '../lib/http.js';
import { ensureExternalPosition } from '../lib/lookups.js';

const createExternalSchema = z
  .object({
    nip: z.string().trim().min(3, 'NIP wajib diisi.').max(64),
    employeeName: z.string().trim().min(2, 'Nama pegawai wajib diisi.').max(200),
    homeUnit: z.string().trim().min(1, 'Unit asal wajib diisi.').max(64),
    externalRole: z.string().trim().min(2, 'Jabatan eksternal wajib diisi.').max(255),
    organization: z.string().trim().min(2, 'Nama instansi/organisasi wajib diisi.').max(255),
    category: z.enum(['YPT', 'Instansi Lain']),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal mulai harus YYYY-MM-DD.'),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal selesai harus YYYY-MM-DD.')
      .optional()
      .nullable(),
    skNumber: z.string().trim().min(2, 'Nomor SK/ST wajib diisi.').max(120),
    status: z.enum(['Aktif', 'Selesai']).default('Aktif'),
    note: z.string().trim().max(1000).optional().default(''),
  })
  .strict();

const updateExternalSchema = z
  .object({
    nip: z.string().trim().min(3).max(64).optional(),
    employeeName: z.string().trim().min(2).max(200).optional(),
    homeUnit: z.string().trim().min(1).max(64).optional(),
    externalRole: z.string().trim().min(2).max(255).optional(),
    organization: z.string().trim().min(2).max(255).optional(),
    category: z.enum(['YPT', 'Instansi Lain']).optional(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
    skNumber: z.string().trim().min(2).max(120).optional(),
    status: z.enum(['Aktif', 'Selesai']).optional(),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export async function handleExternalPositionsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  url: URL,
): Promise<void> {
  const session = await authenticateRequest(req);
  const method = (req.method || 'GET').toUpperCase();
  const db = getDb();

  if (segments.length === 0 && method === 'GET') {
    assertPermission(session, 'external:read');

    const unitScope = resolveUnitScope(session, url.searchParams.get('unit'));
    const category = (url.searchParams.get('category') || '').trim();
    const status = (url.searchParams.get('status') || '').trim();
    const search = (url.searchParams.get('search') || '').trim();

    const conditions = [];
    if (unitScope) {
      conditions.push(eq(schema.externalAssignments.homeUnit, unitScope));
    }
    if (category && category !== 'all') {
      conditions.push(eq(schema.externalAssignments.category, category));
    }
    if (status && status !== 'all') {
      conditions.push(eq(schema.externalAssignments.status, status));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(schema.externalAssignments.employeeName, pattern),
          ilike(schema.externalAssignments.employeeNip, pattern),
          ilike(schema.externalAssignments.externalRole, pattern),
          ilike(schema.externalAssignments.organization, pattern),
          ilike(schema.externalAssignments.skNumber, pattern),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const summaryWhere = unitScope
      ? eq(schema.externalAssignments.homeUnit, unitScope)
      : undefined;

    const [rows, allForStats] = await Promise.all([
      db
        .select()
        .from(schema.externalAssignments)
        .where(whereClause)
        .orderBy(desc(schema.externalAssignments.createdAt)),
      db
        .select({
          category: schema.externalAssignments.category,
          status: schema.externalAssignments.status,
        })
        .from(schema.externalAssignments)
        .where(summaryWhere),
    ]);

    const items = rows.map((row) => ({
      id: row.id,
      code: row.code,
      nip: row.employeeNip,
      employeeName: row.employeeName,
      homeUnit: row.homeUnit,
      externalRole: row.externalRole,
      organization: row.organization,
      category: row.category as 'YPT' | 'Instansi Lain',
      startDate: row.startDate,
      endDate: row.endDate,
      skNumber: row.skNumber,
      status: row.status as 'Aktif' | 'Selesai',
      note: row.note,
    }));

    const stats = {
      total: allForStats.length,
      active: allForStats.filter((r) => r.status === 'Aktif').length,
      yptActive: allForStats.filter((r) => r.status === 'Aktif' && r.category === 'YPT').length,
      otherActive: allForStats.filter((r) => r.status === 'Aktif' && r.category === 'Instansi Lain').length,
    };

    sendJson(res, 200, { ok: true, items, stats });
    return;
  }

  if (segments.length === 0 && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'external:write');
    const payload = await readJsonBody(req, createExternalSchema);
    const homeUnit = payload.homeUnit.trim().toUpperCase();
    assertRecordUnitAllowed(session, homeUnit);

    const created = await db.transaction(async (tx) => {
      const [extPos, matchingEmployees, countRes] = await Promise.all([
        ensureExternalPosition(tx, payload.externalRole, payload.organization, payload.category),
        tx
          .select({ id: schema.employees.id })
          .from(schema.employees)
          .where(eq(schema.employees.nip, payload.nip.trim()))
          .limit(1),
        tx.select({ count: sql<number>`count(*)::int` }).from(schema.externalAssignments),
      ]);

      const employeeId = matchingEmployees[0]?.id ?? null;
      const code = `EXT-${String((countRes[0]?.count ?? 0) + 1).padStart(3, '0')}-${Date.now().toString(36).slice(-3).toUpperCase()}`;

      const inserted = await tx
        .insert(schema.externalAssignments)
        .values({
          code,
          externalPositionId: extPos.id,
          employeeId,
          employeeNip: payload.nip.trim(),
          employeeName: payload.employeeName.trim(),
          homeUnit,
          externalRole: payload.externalRole.trim(),
          organization: payload.organization.trim(),
          category: payload.category,
          startDate: payload.startDate,
          endDate: payload.endDate ?? null,
          skNumber: payload.skNumber.trim(),
          status: payload.status,
          note: payload.note.trim(),
          createdByUserId: session.user.id,
        })
        .returning();

      const item = inserted[0]!;
      if (employeeId) {
        await tx.insert(schema.employeeHistory).values({
          employeeId,
          changeType: 'EXTERNAL_ASSIGNED',
          oldValue: null,
          newValue: {
            externalRole: item.externalRole,
            organization: item.organization,
            skNumber: item.skNumber,
            status: item.status,
          },
          description: `Penugasan jabatan eksternal: ${item.externalRole} di ${item.organization} (${item.skNumber}).`,
          actorUserId: session.user.id,
          actorEmail: session.user.email,
        });
      }

      return item;
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'EXTERNAL_ASSIGNMENT_CREATED',
      resourceType: 'external_assignment',
      resourceId: created.id,
      ipAddress: getClientIp(req),
      metadata: { category: created.category, homeUnit: created.homeUnit },
    });

    sendJson(res, 201, {
      ok: true,
      item: {
        id: created.id,
        code: created.code,
        nip: created.employeeNip,
        employeeName: created.employeeName,
        homeUnit: created.homeUnit,
        externalRole: created.externalRole,
        organization: created.organization,
        category: created.category,
        startDate: created.startDate,
        endDate: created.endDate,
        skNumber: created.skNumber,
        status: created.status,
        note: created.note,
      },
    });
    return;
  }

  if (segments.length === 1 && (method === 'PATCH' || method === 'PUT')) {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'external:write');
    const id = segments[0]!;
    const payload = await readJsonBody(req, updateExternalSchema);

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(schema.externalAssignments)
        .where(eq(schema.externalAssignments.id, id))
        .limit(1);
      const current = existingRows[0];
      if (!current) {
        throw new HttpError(404, 'Penugasan eksternal tidak ditemukan.', 'NOT_FOUND');
      }
      assertRecordUnitAllowed(session, current.homeUnit);

      const nextHomeUnit = payload.homeUnit?.trim().toUpperCase() || current.homeUnit;
      assertRecordUnitAllowed(session, nextHomeUnit);

      const nextRole = payload.externalRole?.trim() || current.externalRole;
      const nextOrg = payload.organization?.trim() || current.organization;
      const nextCategory = (payload.category || current.category) as 'YPT' | 'Instansi Lain';
      const extPos = await ensureExternalPosition(tx, nextRole, nextOrg, nextCategory);

      const rows = await tx
        .update(schema.externalAssignments)
        .set({
          externalPositionId: extPos.id,
          employeeNip: payload.nip?.trim() ?? current.employeeNip,
          employeeName: payload.employeeName?.trim() ?? current.employeeName,
          homeUnit: nextHomeUnit,
          externalRole: nextRole,
          organization: nextOrg,
          category: nextCategory,
          startDate: payload.startDate ?? current.startDate,
          endDate: payload.endDate !== undefined ? payload.endDate : current.endDate,
          skNumber: payload.skNumber?.trim() ?? current.skNumber,
          status: payload.status ?? current.status,
          note: payload.note !== undefined ? payload.note.trim() : current.note,
          updatedAt: new Date(),
        })
        .where(eq(schema.externalAssignments.id, id))
        .returning();

      const item = rows[0]!;
      if (item.employeeId && payload.status && payload.status !== current.status) {
        await tx.insert(schema.employeeHistory).values({
          employeeId: item.employeeId,
          changeType: 'EXTERNAL_ASSIGNED',
          oldValue: { status: current.status },
          newValue: { status: item.status, endDate: item.endDate },
          description: `Status penugasan eksternal ${item.externalRole} diubah menjadi ${item.status}.`,
          actorUserId: session.user.id,
          actorEmail: session.user.email,
        });
      }

      return item;
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'EXTERNAL_ASSIGNMENT_UPDATED',
      resourceType: 'external_assignment',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
    });

    sendJson(res, 200, {
      ok: true,
      item: {
        id: updated.id,
        code: updated.code,
        nip: updated.employeeNip,
        employeeName: updated.employeeName,
        homeUnit: updated.homeUnit,
        externalRole: updated.externalRole,
        organization: updated.organization,
        category: updated.category,
        startDate: updated.startDate,
        endDate: updated.endDate,
        skNumber: updated.skNumber,
        status: updated.status,
        note: updated.note,
      },
    });
    return;
  }

  if (segments.length === 1 && method === 'DELETE') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'external:write');
    const id = segments[0]!;

    const existingRows = await db
      .select()
      .from(schema.externalAssignments)
      .where(eq(schema.externalAssignments.id, id))
      .limit(1);
    const current = existingRows[0];
    if (!current) {
      throw new HttpError(404, 'Penugasan eksternal tidak ditemukan.', 'NOT_FOUND');
    }
    assertRecordUnitAllowed(session, current.homeUnit);

    await db.delete(schema.externalAssignments).where(eq(schema.externalAssignments.id, id));

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'EXTERNAL_ASSIGNMENT_DELETED',
      resourceType: 'external_assignment',
      resourceId: id,
      ipAddress: getClientIp(req),
      metadata: { code: current.code, organization: current.organization },
    });

    sendJson(res, 200, { ok: true, id });
    return;
  }

  throw new HttpError(404, 'Endpoint Jabatan Eksternal tidak ditemukan.', 'NOT_FOUND');
}
