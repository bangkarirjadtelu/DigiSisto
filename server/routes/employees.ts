import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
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
import { ensureEmployeeStatus, ensureOrganizationalUnit } from '../lib/lookups.js';
import { normalizeGenderCode } from '../../src/utils/gender.js';
import {
  calculateRetirementSummary,
  matchesRetirementFilter,
  normalizeRetirementFilter,
  parseBirthDateToIso,
} from '../../src/utils/retirement.js';

const optionalGenderSchema = z
  .union([z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    const code = normalizeGenderCode(val);
    if (!code) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Jenis kelamin tidak valid (gunakan L atau P).',
      });
      return z.NEVER;
    }
    return code;
  });

const optionalBirthDateSchema = z
  .union([z.string().trim(), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    const iso = parseBirthDateToIso(val);
    if (!iso) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Format tanggal lahir tidak valid (gunakan YYYY-MM-DD atau DD-MM-YYYY).',
      });
      return z.NEVER;
    }
    return iso;
  });

const createEmployeeSchema = z
  .object({
    nip: z.string().trim().min(3, 'NIP minimal 3 karakter.').max(64),
    name: z.string().trim().min(2, 'Nama pegawai minimal 2 karakter.').max(200),
    gender: optionalGenderSchema,
    birthDate: optionalBirthDateSchema,
    unitCode: z.string().trim().min(1, 'Unit kerja wajib dipilih.').max(64),
    structuralPosition: z.string().trim().max(200).default('Staf Administrasi'),
    functionalLevel: z.string().trim().max(80).default(''),
    workLocation: z.string().trim().max(200).default('Kampus Utama'),
    statusName: z.string().trim().min(1, 'Status pegawai wajib diisi.').max(120).default('TPA PEGAWAI TETAP'),
    level1: z.string().trim().max(160).default('Rektorat'),
    level2: z.string().trim().max(160).optional(),
    level3: z.string().trim().max(160).default('—'),
  })
  .strict();

const updateEmployeeSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    gender: optionalGenderSchema,
    birthDate: optionalBirthDateSchema,
    unitCode: z.string().trim().min(1).max(64).optional(),
    structuralPosition: z.string().trim().max(200).optional(),
    functionalLevel: z.string().trim().max(80).optional(),
    workLocation: z.string().trim().max(200).optional(),
    statusName: z.string().trim().min(1).max(120).optional(),
    level1: z.string().trim().max(160).optional(),
    level2: z.string().trim().max(160).optional(),
    level3: z.string().trim().max(160).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export async function handleEmployeesRoute(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  url: URL,
): Promise<void> {
  const session = await authenticateRequest(req);
  const method = (req.method || 'GET').toUpperCase();
  const db = getDb();

  if (segments[0] === 'options' && method === 'GET') {
    assertPermission(session, 'employees:read');
    const unitScope = resolveUnitScope(session, null);

    const [units, statuses, positionRows] = await Promise.all([
      db
        .select({ code: schema.organizationalUnits.code, name: schema.organizationalUnits.name })
        .from(schema.organizationalUnits)
        .where(unitScope ? eq(schema.organizationalUnits.code, unitScope) : undefined)
        .orderBy(asc(schema.organizationalUnits.code)),
      db
        .select({ code: schema.employeeStatuses.code, name: schema.employeeStatuses.name })
        .from(schema.employeeStatuses)
        .orderBy(asc(schema.employeeStatuses.name)),
      db
        .selectDistinct({ position: schema.employees.structuralPosition })
        .from(schema.employees)
        .where(
          unitScope
            ? and(eq(schema.employees.isActive, true), eq(schema.employees.unitCode, unitScope))
            : eq(schema.employees.isActive, true),
        )
        .orderBy(asc(schema.employees.structuralPosition)),
    ]);

    sendJson(res, 200, {
      ok: true,
      units: units.map((u) => u.code),
      statuses: statuses.map((s) => s.name),
      positions: positionRows.map((p) => p.position).filter(Boolean),
    });
    return;
  }

  if (segments.length === 0 && method === 'GET') {
    assertPermission(session, 'employees:read');

    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(url.searchParams.get('pageSize') || '20', 10) || 20),
    );
    const search = (url.searchParams.get('search') || '').trim();
    const unitScope = resolveUnitScope(session, url.searchParams.get('unit'));
    const statusFilter = (url.searchParams.get('status') || '').trim();
    const positionFilter = (url.searchParams.get('position') || '').trim();
    const retirementFilter = normalizeRetirementFilter(url.searchParams.get('retirement'));
    const includeInactive = url.searchParams.get('includeInactive') === 'true';

    const conditions = [];
    if (!includeInactive) {
      conditions.push(eq(schema.employees.isActive, true));
    }
    if (unitScope) {
      conditions.push(eq(schema.employees.unitCode, unitScope));
    }
    if (statusFilter && statusFilter !== 'all') {
      conditions.push(eq(schema.employees.statusName, statusFilter));
    }
    if (positionFilter && positionFilter !== 'all') {
      conditions.push(eq(schema.employees.structuralPosition, positionFilter));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(schema.employees.nip, pattern),
          ilike(schema.employees.name, pattern),
          ilike(schema.employees.structuralPosition, pattern),
          ilike(schema.employees.unitCode, pattern),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const selectEmployeeFields = {
      id: schema.employees.id,
      nip: schema.employees.nip,
      name: schema.employees.name,
      gender: schema.employees.gender,
      birthDate: schema.employees.birthDate,
      unitCode: schema.employees.unitCode,
      structuralPosition: schema.employees.structuralPosition,
      functionalLevel: schema.employees.functionalLevel,
      workLocation: schema.employees.workLocation,
      statusName: schema.employees.statusName,
      level1: schema.employees.level1,
      level2: schema.employees.level2,
      level3: schema.employees.level3,
      isActive: schema.employees.isActive,
      createdAt: schema.employees.createdAt,
      updatedAt: schema.employees.updatedAt,
    };

    let rows;
    let total: number;

    if (retirementFilter === 'all') {
      const [countRows, pagedRows] = await Promise.all([
        db
          .select({ total: sql<number>`count(*)::int` })
          .from(schema.employees)
          .where(whereClause),
        db
          .select(selectEmployeeFields)
          .from(schema.employees)
          .where(whereClause)
          .orderBy(asc(schema.employees.name))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
      ]);
      rows = pagedRows;
      total = countRows[0]?.total ?? 0;
    } else {
      const allMatched = await db
        .select(selectEmployeeFields)
        .from(schema.employees)
        .where(whereClause)
        .orderBy(asc(schema.employees.name));

      const filtered = allMatched.filter((row) =>
        matchesRetirementFilter(
          calculateRetirementSummary({
            birthDate: row.birthDate,
            statusName: row.statusName,
            functionalLevel: row.functionalLevel,
          }),
          retirementFilter,
        ),
      );
      total = filtered.length;
      rows = filtered.slice((page - 1) * pageSize, page * pageSize);
    }

    sendJson(res, 200, {
      ok: true,
      items: rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
    return;
  }

  if (segments.length === 0 && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'employees:write');
    const payload = await readJsonBody(req, createEmployeeSchema);
    const targetUnitCode = payload.unitCode.trim().toUpperCase();
    assertRecordUnitAllowed(session, targetUnitCode);

    const created = await db.transaction(async (tx) => {
      const existingNip = await tx
        .select({ id: schema.employees.id })
        .from(schema.employees)
        .where(eq(schema.employees.nip, payload.nip.trim()))
        .limit(1);

      if (existingNip[0]) {
        throw new HttpError(409, 'NIP pegawai sudah terdaftar dalam sistem.', 'DUPLICATE_NIP');
      }

      const [unit, status] = await Promise.all([
        ensureOrganizationalUnit(tx, targetUnitCode),
        ensureEmployeeStatus(tx, payload.statusName),
      ]);

      const inserted = await tx
        .insert(schema.employees)
        .values({
          nip: payload.nip.trim(),
          name: payload.name.trim(),
          gender: payload.gender ?? null,
          birthDate: payload.birthDate ?? null,
          unitId: unit.id,
          unitCode: unit.code,
          structuralPosition: payload.structuralPosition.trim() || 'Staf Administrasi',
          functionalLevel: payload.functionalLevel.trim(),
          workLocation: payload.workLocation.trim() || unit.code,
          statusId: status.id,
          statusName: status.name,
          level1: payload.level1.trim() || 'Rektorat',
          level2: payload.level2?.trim() || unit.code,
          level3: payload.level3.trim() || '—',
          isActive: status.isActiveEmployment,
        })
        .returning();

      const emp = inserted[0]!;
      await tx.insert(schema.employeeHistory).values({
        employeeId: emp.id,
        changeType: 'CREATED',
        oldValue: null,
        newValue: {
          nip: emp.nip,
          name: emp.name,
          unitCode: emp.unitCode,
          structuralPosition: emp.structuralPosition,
          statusName: emp.statusName,
        },
        description: `Menambahkan pegawai baru ${emp.name} (${emp.nip}) pada unit ${emp.unitCode}.`,
        actorUserId: session.user.id,
        actorEmail: session.user.email,
      });

      return emp;
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'EMPLOYEE_CREATED',
      resourceType: 'employee',
      resourceId: created.id,
      ipAddress: getClientIp(req),
      metadata: { unitCode: created.unitCode },
    });

    sendJson(res, 201, { ok: true, item: created });
    return;
  }

  if (segments.length === 1 && method === 'GET') {
    assertPermission(session, 'employees:read');
    const employeeId = segments[0]!;

    const rows = await db
      .select()
      .from(schema.employees)
      .where(or(eq(schema.employees.id, employeeId), eq(schema.employees.nip, employeeId)))
      .limit(1);

    const emp = rows[0];
    if (!emp) {
      throw new HttpError(404, 'Data pegawai tidak ditemukan.', 'NOT_FOUND');
    }
    assertRecordUnitAllowed(session, emp.unitCode);

    const [historyRows, activeFormations] = await Promise.all([
      db
        .select()
        .from(schema.employeeHistory)
        .where(eq(schema.employeeHistory.employeeId, emp.id))
        .orderBy(desc(schema.employeeHistory.createdAt))
        .limit(50),
      db
        .select({
          formationId: schema.formations.id,
          code: schema.formations.code,
          sotkTitle: schema.formations.sotkTitle,
          unitCode: schema.formations.unitCode,
          level: schema.formations.level,
        })
        .from(schema.formationAssignments)
        .innerJoin(
          schema.formations,
          eq(schema.formationAssignments.formationId, schema.formations.id),
        )
        .where(eq(schema.formationAssignments.employeeId, emp.id)),
    ]);

    sendJson(res, 200, {
      ok: true,
      item: emp,
      formations: activeFormations,
      history: historyRows,
    });
    return;
  }

  if (segments.length === 2 && segments[1] === 'history' && method === 'GET') {
    assertPermission(session, 'employees:read');
    const employeeId = segments[0]!;

    const empRows = await db
      .select({ id: schema.employees.id, unitCode: schema.employees.unitCode })
      .from(schema.employees)
      .where(eq(schema.employees.id, employeeId))
      .limit(1);

    if (!empRows[0]) {
      throw new HttpError(404, 'Pegawai tidak ditemukan.', 'NOT_FOUND');
    }
    assertRecordUnitAllowed(session, empRows[0].unitCode);

    const historyRows = await db
      .select()
      .from(schema.employeeHistory)
      .where(eq(schema.employeeHistory.employeeId, empRows[0].id))
      .orderBy(desc(schema.employeeHistory.createdAt))
      .limit(100);

    sendJson(res, 200, { ok: true, items: historyRows });
    return;
  }

  if (segments.length === 1 && (method === 'PATCH' || method === 'PUT')) {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'employees:write');
    const employeeId = segments[0]!;
    const payload = await readJsonBody(req, updateEmployeeSchema);

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(schema.employees)
        .where(eq(schema.employees.id, employeeId))
        .limit(1);
      const current = existingRows[0];
      if (!current) {
        throw new HttpError(404, 'Data pegawai tidak ditemukan.', 'NOT_FOUND');
      }
      assertRecordUnitAllowed(session, current.unitCode);

      const updateValues: Partial<typeof schema.employees.$inferInsert> = {
        updatedAt: new Date(),
      };
      const changes: string[] = [];

      if (payload.name !== undefined && payload.name !== current.name) {
        updateValues.name = payload.name;
        changes.push(`nama (${current.name} → ${payload.name})`);
      }
      if (payload.gender !== undefined && payload.gender !== (current.gender ?? null)) {
        updateValues.gender = payload.gender;
        changes.push(`jenis kelamin (${current.gender || '-'} → ${payload.gender || '-'})`);
      }
      if (payload.birthDate !== undefined && payload.birthDate !== (current.birthDate ?? null)) {
        updateValues.birthDate = payload.birthDate;
        changes.push(`tanggal lahir (${current.birthDate || '-'} → ${payload.birthDate || '-'})`);
      }
      if (payload.unitCode !== undefined) {
        const nextUnit = payload.unitCode.trim().toUpperCase();
        assertRecordUnitAllowed(session, nextUnit);
        if (nextUnit !== current.unitCode) {
          const unit = await ensureOrganizationalUnit(tx, nextUnit);
          updateValues.unitId = unit.id;
          updateValues.unitCode = unit.code;
          updateValues.level2 = payload.level2 ?? unit.code;
          changes.push(`unit (${current.unitCode} → ${unit.code})`);
        }
      }
      if (
        payload.structuralPosition !== undefined &&
        payload.structuralPosition !== current.structuralPosition
      ) {
        updateValues.structuralPosition = payload.structuralPosition;
        changes.push(`jabatan (${current.structuralPosition} → ${payload.structuralPosition})`);
      }
      if (
        payload.functionalLevel !== undefined &&
        payload.functionalLevel !== current.functionalLevel
      ) {
        updateValues.functionalLevel = payload.functionalLevel;
        changes.push(`fungsional (${current.functionalLevel || '-'} → ${payload.functionalLevel})`);
      }
      if (payload.workLocation !== undefined && payload.workLocation !== current.workLocation) {
        updateValues.workLocation = payload.workLocation;
        changes.push(`lokasi (${current.workLocation} → ${payload.workLocation})`);
      }
      if (payload.statusName !== undefined && payload.statusName !== current.statusName) {
        const status = await ensureEmployeeStatus(tx, payload.statusName);
        updateValues.statusId = status.id;
        updateValues.statusName = status.name;
        updateValues.isActive = payload.isActive ?? status.isActiveEmployment;
        changes.push(`status (${current.statusName} → ${status.name})`);
      } else if (payload.isActive !== undefined && payload.isActive !== current.isActive) {
        updateValues.isActive = payload.isActive;
        updateValues.deletedAt = payload.isActive ? null : new Date();
        changes.push(`keaktifan (${current.isActive ? 'Aktif' : 'Nonaktif'} → ${payload.isActive ? 'Aktif' : 'Nonaktif'})`);
      }
      if (payload.level1 !== undefined) updateValues.level1 = payload.level1;
      if (payload.level2 !== undefined && updateValues.level2 === undefined) {
        updateValues.level2 = payload.level2;
      }
      if (payload.level3 !== undefined) updateValues.level3 = payload.level3;

      const rows = await tx
        .update(schema.employees)
        .set(updateValues)
        .where(eq(schema.employees.id, employeeId))
        .returning();

      const next = rows[0]!;
      if (changes.length > 0) {
        const changeType =
          updateValues.statusId !== undefined
            ? 'STATUS_CHANGED'
            : updateValues.unitId !== undefined
              ? 'UNIT_CHANGED'
              : updateValues.structuralPosition !== undefined
                ? 'POSITION_CHANGED'
                : 'UPDATED';

        await tx.insert(schema.employeeHistory).values({
          employeeId: next.id,
          changeType,
          oldValue: {
            name: current.name,
            gender: current.gender,
            birthDate: current.birthDate,
            unitCode: current.unitCode,
            structuralPosition: current.structuralPosition,
            functionalLevel: current.functionalLevel,
            workLocation: current.workLocation,
            statusName: current.statusName,
            isActive: current.isActive,
          },
          newValue: {
            name: next.name,
            gender: next.gender,
            birthDate: next.birthDate,
            unitCode: next.unitCode,
            structuralPosition: next.structuralPosition,
            functionalLevel: next.functionalLevel,
            workLocation: next.workLocation,
            statusName: next.statusName,
            isActive: next.isActive,
          },
          description: `Pembaruan data ${next.name}: ${changes.join(', ')}.`,
          actorUserId: session.user.id,
          actorEmail: session.user.email,
        });
      }

      return next;
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'EMPLOYEE_UPDATED',
      resourceType: 'employee',
      resourceId: updated.id,
      ipAddress: getClientIp(req),
      metadata: { unitCode: updated.unitCode },
    });

    sendJson(res, 200, { ok: true, item: updated });
    return;
  }

  if (segments.length === 1 && method === 'DELETE') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'employees:delete');
    const employeeId = segments[0]!;

    const deactivated = await db.transaction(async (tx) => {
      const existingRows = await tx
        .select()
        .from(schema.employees)
        .where(eq(schema.employees.id, employeeId))
        .limit(1);
      const current = existingRows[0];
      if (!current) {
        throw new HttpError(404, 'Data pegawai tidak ditemukan.', 'NOT_FOUND');
      }
      assertRecordUnitAllowed(session, current.unitCode);

      const inactiveStatus = await ensureEmployeeStatus(tx, 'Nonaktif');
      const now = new Date();

      // Kosongkan penugasan formasi aktif jika pegawai dinonaktifkan
      const activeAssignments = await tx
        .select({
          formationId: schema.formationAssignments.formationId,
          formationCode: schema.formations.code,
          sotkTitle: schema.formations.sotkTitle,
        })
        .from(schema.formationAssignments)
        .innerJoin(
          schema.formations,
          eq(schema.formationAssignments.formationId, schema.formations.id),
        )
        .where(eq(schema.formationAssignments.employeeId, current.id));

      for (const assignment of activeAssignments) {
        await tx
          .update(schema.formationAssignments)
          .set({ employeeId: null, updatedAt: now })
          .where(eq(schema.formationAssignments.formationId, assignment.formationId));

        await tx.insert(schema.positionHistory).values({
          formationId: assignment.formationId,
          employeeId: current.id,
          employeeNip: current.nip,
          employeeName: current.name,
          action: 'VACATE',
          previousEmployeeName: current.name,
          note: 'Otomatis dikosongkan karena pegawai dinonaktifkan.',
          actorUserId: session.user.id,
        });

        await tx.insert(schema.formationHistory).values({
          formationId: assignment.formationId,
          formationCode: assignment.formationCode,
          eventType: 'VACATED',
          summary: `Posisi ${assignment.sotkTitle} dikosongkan otomatis karena ${current.name} dinonaktifkan.`,
          actorUserId: session.user.id,
          actorEmail: session.user.email,
        });
      }

      const rows = await tx
        .update(schema.employees)
        .set({
          isActive: false,
          deletedAt: now,
          statusId: inactiveStatus.id,
          statusName: inactiveStatus.name,
          updatedAt: now,
        })
        .where(eq(schema.employees.id, current.id))
        .returning();

      await tx.insert(schema.employeeHistory).values({
        employeeId: current.id,
        changeType: 'DEACTIVATED',
        oldValue: { isActive: current.isActive, statusName: current.statusName },
        newValue: { isActive: false, statusName: inactiveStatus.name },
        description: `Pegawai ${current.name} (${current.nip}) dinonaktifkan.`,
        actorUserId: session.user.id,
        actorEmail: session.user.email,
      });

      return rows[0]!;
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'EMPLOYEE_DEACTIVATED',
      resourceType: 'employee',
      resourceId: deactivated.id,
      ipAddress: getClientIp(req),
      metadata: { unitCode: deactivated.unitCode },
    });

    sendJson(res, 200, { ok: true, item: deactivated });
    return;
  }

  throw new HttpError(404, 'Endpoint data pegawai tidak ditemukan.', 'NOT_FOUND');
}
