import { and, asc, desc, eq, gt, ilike, isNotNull, isNull, or, sql } from 'drizzle-orm';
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
import {
  ensureFormationGroup,
  ensureOrganizationalUnit,
  isExpandableFormationGroup,
} from '../lib/lookups.js';
import {
  calculateRetirementSummary,
  matchesRetirementFilter,
  normalizeRetirementFilter,
} from '../../src/utils/retirement.js';

const createFormationSchema = z
  .object({
    sotkTitle: z.string().trim().min(2, 'Nama posisi SOTK wajib diisi.').max(255),
    groupName: z.string().trim().min(2, 'Kelompok posisi wajib diisi.').max(120),
    level: z.string().trim().min(1, 'Level wajib diisi.').max(32),
    location0337: z.string().trim().min(2, 'Lokasi kerja 0337 wajib diisi.').max(255),
    unitCode: z.string().trim().min(1, 'Unit posisi wajib diisi.').max(64),
    quota: z.number().int().min(0).max(50).optional().default(1),
    employeeId: z.string().uuid().optional().nullable(),
    skNumber: z.string().trim().max(120).optional().nullable(),
    note: z.string().trim().max(500).optional().nullable(),
    keepExistingAssignments: z.boolean().optional().default(false),
  })
  .strict();

const assignFormationSchema = z
  .object({
    employeeId: z.string().uuid('ID pegawai tidak valid.'),
    periodLabel: z.string().trim().max(120).optional().nullable(),
    skNumber: z.string().trim().max(120).optional().nullable(),
    note: z.string().trim().max(500).optional().nullable(),
    keepExistingAssignments: z.boolean().optional().default(false),
  })
  .strict();

const vacateFormationSchema = z
  .object({
    note: z.string().trim().max(500).optional().nullable(),
    periodLabel: z.string().trim().max(120).optional().nullable(),
  })
  .strict();

type DbTransaction = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

function requiresSinglePlacement(statusName: string): boolean {
  const upper = statusName.toUpperCase();
  return upper.includes('TPA') || upper.includes('OUTSOURCE');
}

async function syncEmployeeMutationToFormation(
  tx: DbTransaction,
  params: {
    employee: typeof schema.employees.$inferSelect;
    targetFormation: typeof schema.formations.$inferSelect;
    sessionUserId: string;
    sessionUserEmail: string;
    periodLabel?: string | null;
    keepExistingAssignments?: boolean;
    now: Date;
  },
): Promise<{ movedFromCodes: string[] }> {
  const { employee, targetFormation, sessionUserId, sessionUserEmail, periodLabel, now } = params;
  const shouldVacateOthers =
    requiresSinglePlacement(employee.statusName) || !params.keepExistingAssignments;

  const movedFromCodes: string[] = [];

  if (shouldVacateOthers) {
    const otherAssignments = await tx
      .select({
        formationId: schema.formationAssignments.formationId,
        code: schema.formations.code,
        sotkTitle: schema.formations.sotkTitle,
        unitCode: schema.formations.unitCode,
        location0337: schema.formations.location0337,
      })
      .from(schema.formationAssignments)
      .innerJoin(schema.formations, eq(schema.formationAssignments.formationId, schema.formations.id))
      .where(
        and(
          eq(schema.formationAssignments.employeeId, employee.id),
          sql`${schema.formationAssignments.formationId} <> ${targetFormation.id}`,
        ),
      );

    for (const oldPos of otherAssignments) {
      movedFromCodes.push(oldPos.code);
      await tx
        .update(schema.formationAssignments)
        .set({ employeeId: null, updatedAt: now })
        .where(eq(schema.formationAssignments.formationId, oldPos.formationId));

      await tx.insert(schema.positionHistory).values({
        formationId: oldPos.formationId,
        employeeId: employee.id,
        employeeNip: employee.nip,
        employeeName: employee.name,
        action: 'VACATE',
        previousEmployeeName: employee.name,
        periodLabel: periodLabel?.trim() || null,
        note: `Dipindahkan ke formasi ${targetFormation.code} (${targetFormation.unitCode} · ${targetFormation.location0337}).`,
        actorUserId: sessionUserId,
      });

      await tx.insert(schema.formationHistory).values({
        formationId: oldPos.formationId,
        formationCode: oldPos.code,
        eventType: 'VACATED',
        summary: `${employee.name} dipindahkan dari ${oldPos.sotkTitle} (${oldPos.unitCode}) ke ${targetFormation.sotkTitle} (${targetFormation.unitCode}).`,
        payload: {
          employeeId: employee.id,
          employeeNip: employee.nip,
          movedToFormationCode: targetFormation.code,
          movedToUnitCode: targetFormation.unitCode,
        },
        actorUserId: sessionUserId,
        actorEmail: sessionUserEmail,
      });
    }
  }

  const prevPosition = employee.structuralPosition;
  const prevUnit = employee.unitCode;
  const prevLocation = employee.workLocation;
  const unitChanged = prevUnit !== targetFormation.unitCode;
  const positionChanged =
    prevPosition !== targetFormation.sotkTitle ||
    prevLocation !== targetFormation.location0337 ||
    unitChanged;

  if (positionChanged) {
    await tx
      .update(schema.employees)
      .set({
        unitId: targetFormation.unitId,
        unitCode: targetFormation.unitCode,
        structuralPosition: targetFormation.sotkTitle,
        workLocation: targetFormation.location0337,
        updatedAt: now,
      })
      .where(eq(schema.employees.id, employee.id));
  }

  const movedFromLabel =
    movedFromCodes.length > 0 ? `dari ${prevUnit} (${movedFromCodes.join(', ')}) ` : '';
  await tx.insert(schema.employeeHistory).values({
    employeeId: employee.id,
    changeType: unitChanged ? 'UNIT_CHANGED' : 'POSITION_CHANGED',
    oldValue: {
      structuralPosition: prevPosition,
      unitCode: prevUnit,
      workLocation: prevLocation,
    },
    newValue: {
      structuralPosition: targetFormation.sotkTitle,
      unitCode: targetFormation.unitCode,
      workLocation: targetFormation.location0337,
      formationCode: targetFormation.code,
    },
    description: `${
      movedFromCodes.length > 0 ? 'Dimutasikan' : 'Ditempatkan'
    } ${movedFromLabel}pada formasi ${targetFormation.sotkTitle} (${targetFormation.unitCode} · ${targetFormation.location0337}).`,
    actorUserId: sessionUserId,
    actorEmail: sessionUserEmail,
  });

  return { movedFromCodes };
}

export async function handleFormationsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  url: URL,
): Promise<void> {
  const session = await authenticateRequest(req);
  const method = (req.method || 'GET').toUpperCase();
  const db = getDb();

  if (segments[0] === 'options' && method === 'GET') {
    assertPermission(session, 'formations:read');
    const unitScope = resolveUnitScope(session, null);

    const [units, groups, statuses] = await Promise.all([
      db
        .select({ code: schema.organizationalUnits.code, name: schema.organizationalUnits.name })
        .from(schema.organizationalUnits)
        .where(unitScope ? eq(schema.organizationalUnits.code, unitScope) : undefined)
        .orderBy(asc(schema.organizationalUnits.code)),
      db
        .select({
          name: schema.formationGroups.name,
          level: schema.formationGroups.level,
          isExpandable: schema.formationGroups.isExpandable,
        })
        .from(schema.formationGroups)
        .orderBy(asc(schema.formationGroups.name)),
      db
        .select({ name: schema.employeeStatuses.name })
        .from(schema.employeeStatuses)
        .orderBy(asc(schema.employeeStatuses.name)),
    ]);

    const distinctGroups = Array.from(new Set(groups.map((g) => g.name))).sort();
    sendJson(res, 200, {
      ok: true,
      units: units.map((u) => u.code),
      groups: distinctGroups,
      levels: ['I', 'II', 'III', 'IV', 'V – VI'],
      statuses: statuses.map((s) => s.name),
    });
    return;
  }

  if (segments.length === 0 && method === 'GET') {
    assertPermission(session, 'formations:read');

    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(
      200,
      Math.max(1, Number.parseInt(url.searchParams.get('pageSize') || '30', 10) || 30),
    );
    const search = (url.searchParams.get('search') || '').trim();
    const unitScope = resolveUnitScope(session, url.searchParams.get('unit'));
    const groupFilter = (url.searchParams.get('group') || '').trim();
    const levelFilter = (url.searchParams.get('level') || '').trim();
    const occupancy = (url.searchParams.get('occupancy') || 'all').trim(); // all | filled | vacant | zero
    const statusFilter = (url.searchParams.get('status') || '').trim();
    const retirementFilter = normalizeRetirementFilter(url.searchParams.get('retirement'));
    const includeArchived = url.searchParams.get('includeArchived') === 'true';

    const baseConditions = [];
    if (unitScope) {
      baseConditions.push(eq(schema.formations.unitCode, unitScope));
    }
    if (groupFilter && groupFilter !== 'all') {
      baseConditions.push(eq(schema.formations.groupName, groupFilter));
    }
    if (levelFilter && levelFilter !== 'all') {
      baseConditions.push(eq(schema.formations.level, levelFilter));
    }

    const rowConditions = [...baseConditions];
    if (!includeArchived) {
      rowConditions.push(eq(schema.formations.isArchived, false));
    }
    if (occupancy === 'filled') {
      rowConditions.push(isNotNull(schema.formationAssignments.employeeId));
    } else if (occupancy === 'vacant') {
      rowConditions.push(
        isNull(schema.formationAssignments.employeeId),
        gt(schema.formations.quota, 0),
      );
    } else if (occupancy === 'zero') {
      rowConditions.push(eq(schema.formations.quota, 0));
    }
    if (statusFilter && statusFilter !== 'all') {
      rowConditions.push(eq(schema.employees.statusName, statusFilter));
    }

    if (search) {
      const pattern = `%${search}%`;
      const searchCond = or(
        ilike(schema.formations.code, pattern),
        ilike(schema.formations.sotkTitle, pattern),
        ilike(schema.formations.groupName, pattern),
        ilike(schema.formations.location0337, pattern),
        ilike(schema.formations.unitCode, pattern),
        ilike(schema.employees.name, pattern),
        ilike(schema.employees.nip, pattern),
      );
      if (searchCond) {
        rowConditions.push(searchCond);
      }
    }

    const whereClause = rowConditions.length > 0 ? and(...rowConditions) : undefined;
    const summaryWhereClause = baseConditions.length > 0 ? and(...baseConditions) : undefined;

    const formationSelectFields = {
      id: schema.formations.id,
      code: schema.formations.code,
      sotkTitle: schema.formations.sotkTitle,
      groupName: schema.formations.groupName,
      level: schema.formations.level,
      location0337: schema.formations.location0337,
      unitCode: schema.formations.unitCode,
      quota: schema.formations.quota,
      isArchived: schema.formations.isArchived,
      employeeId: schema.employees.id,
      nip: schema.employees.nip,
      employeeName: schema.employees.name,
      employeeBirthDate: schema.employees.birthDate,
      employeeUnit: schema.employees.unitCode,
      functionalLevel: schema.employees.functionalLevel,
      employeeStatus: schema.employees.statusName,
      assignedAt: schema.formationAssignments.assignedAt,
      skNumber: schema.formationAssignments.skNumber,
    };

    const [countRows, rawFormationRows, summaryRows, historyRows] = await Promise.all([
      retirementFilter === 'all'
        ? db
            .select({ total: sql<number>`count(*)::int` })
            .from(schema.formations)
            .leftJoin(
              schema.formationAssignments,
              eq(schema.formations.id, schema.formationAssignments.formationId),
            )
            .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
            .where(whereClause)
        : Promise.resolve([{ total: 0 }]),
      retirementFilter === 'all'
        ? db
            .select(formationSelectFields)
            .from(schema.formations)
            .leftJoin(
              schema.formationAssignments,
              eq(schema.formations.id, schema.formationAssignments.formationId),
            )
            .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
            .where(whereClause)
            .orderBy(asc(schema.formations.code))
            .limit(pageSize)
            .offset((page - 1) * pageSize)
        : db
            .select(formationSelectFields)
            .from(schema.formations)
            .leftJoin(
              schema.formationAssignments,
              eq(schema.formations.id, schema.formationAssignments.formationId),
            )
            .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
            .where(whereClause)
            .orderBy(asc(schema.formations.code)),
      db
        .select({
          groupName: schema.formations.groupName,
          level: schema.formations.level,
          unitCode: schema.formations.unitCode,
          quota: schema.formations.quota,
          isArchived: schema.formations.isArchived,
          employeeId: schema.formationAssignments.employeeId,
        })
        .from(schema.formations)
        .leftJoin(
          schema.formationAssignments,
          eq(schema.formations.id, schema.formationAssignments.formationId),
        )
        .where(summaryWhereClause),
      db
        .select({
          id: schema.formationHistory.id,
          formationId: schema.formationHistory.formationId,
          formationCode: schema.formationHistory.formationCode,
          eventType: schema.formationHistory.eventType,
          summary: schema.formationHistory.summary,
          actorEmail: schema.formationHistory.actorEmail,
          createdAt: schema.formationHistory.createdAt,
        })
        .from(schema.formationHistory)
        .orderBy(desc(schema.formationHistory.createdAt))
        .limit(30),
    ]);

    // Hitung ringkasan level kosong & rekap kelompok secara akurat dari semua baris terfilter
    const vacantByLevelMap = new Map<string, number>();
    const groupRecapMap = new Map<
      string,
      { groupName: string; total: number; filled: number; vacant: number; expandable: boolean }
    >();
    let activeFormations = 0;
    let filledFormations = 0;
    let vacantFormations = 0;
    let zeroQuotaFormations = 0;
    let archivedFormations = 0;

    for (const sRow of summaryRows) {
      if (sRow.isArchived) {
        archivedFormations += 1;
        continue;
      }
      if (sRow.quota === 0) {
        zeroQuotaFormations += 1;
        continue;
      }
      activeFormations += 1;
      const isFilled = Boolean(sRow.employeeId);
      if (isFilled) {
        filledFormations += 1;
      } else {
        vacantFormations += 1;
        vacantByLevelMap.set(sRow.level, (vacantByLevelMap.get(sRow.level) || 0) + 1);
      }

      const grp = groupRecapMap.get(sRow.groupName) || {
        groupName: sRow.groupName,
        total: 0,
        filled: 0,
        vacant: 0,
        expandable: isExpandableFormationGroup(sRow.groupName, sRow.unitCode),
      };
      grp.total += 1;
      if (isFilled) grp.filled += 1;
      else grp.vacant += 1;
      groupRecapMap.set(sRow.groupName, grp);
    }

    let rows = rawFormationRows;
    let total = countRows[0]?.total ?? 0;

    if (retirementFilter !== 'all') {
      const filtered = rawFormationRows.filter(
        (row) =>
          Boolean(row.employeeName) &&
          matchesRetirementFilter(
            calculateRetirementSummary({
              birthDate: row.employeeBirthDate,
              statusName: row.employeeStatus,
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
      items: rows.map((row) => ({
        ...row,
        isExpandable: isExpandableFormationGroup(row.groupName, row.unitCode),
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      summary: {
        activeFormations,
        filledFormations,
        vacantFormations,
        zeroQuotaFormations,
        archivedFormations,
        vacantByLevel: Array.from(vacantByLevelMap.entries()).map(([level, count]) => ({
          level,
          count,
        })),
        groupRecap: Array.from(groupRecapMap.values()).sort((a, b) => b.total - a.total),
      },
      recentEvents: historyRows.map((h) => ({
        ...h,
        createdAt: h.createdAt.toISOString(),
      })),
    });
    return;
  }

  if (segments.length === 1 && method === 'GET') {
    assertPermission(session, 'formations:read');
    const idOrCode = segments[0]!;

    const rows = await db
      .select({
        id: schema.formations.id,
        code: schema.formations.code,
        sotkTitle: schema.formations.sotkTitle,
        groupName: schema.formations.groupName,
        level: schema.formations.level,
        location0337: schema.formations.location0337,
        unitCode: schema.formations.unitCode,
        quota: schema.formations.quota,
        isArchived: schema.formations.isArchived,
        archivedAt: schema.formations.archivedAt,
        employeeId: schema.employees.id,
        nip: schema.employees.nip,
        employeeName: schema.employees.name,
        employeeBirthDate: schema.employees.birthDate,
        employeeUnit: schema.employees.unitCode,
        functionalLevel: schema.employees.functionalLevel,
        employeeStatus: schema.employees.statusName,
        assignedAt: schema.formationAssignments.assignedAt,
        skNumber: schema.formationAssignments.skNumber,
        note: schema.formationAssignments.note,
      })
      .from(schema.formations)
      .leftJoin(
        schema.formationAssignments,
        eq(schema.formations.id, schema.formationAssignments.formationId),
      )
      .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
      .where(or(eq(schema.formations.id, idOrCode), eq(schema.formations.code, idOrCode)))
      .limit(1);

    const formation = rows[0];
    if (!formation) {
      throw new HttpError(404, 'Formasi tidak ditemukan.', 'NOT_FOUND');
    }
    assertRecordUnitAllowed(session, formation.unitCode);

    const positionHistory = await db
      .select()
      .from(schema.positionHistory)
      .where(eq(schema.positionHistory.formationId, formation.id))
      .orderBy(desc(schema.positionHistory.createdAt))
      .limit(50);

    sendJson(res, 200, {
      ok: true,
      item: {
        ...formation,
        isExpandable: isExpandableFormationGroup(formation.groupName, formation.unitCode),
      },
      positionHistory,
    });
    return;
  }

  if (segments.length === 0 && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'formations:write');
    const payload = await readJsonBody(req, createFormationSchema);
    const unitCode = payload.unitCode.trim().toUpperCase();
    assertRecordUnitAllowed(session, unitCode);

    if (!isExpandableFormationGroup(payload.groupName, unitCode)) {
      throw new HttpError(
        400,
        'Penambahan formasi baru hanya diizinkan untuk kelompok dinamis (Kaprodi, Sekprodi, Ketua KK, atau unit CoE).',
        'NON_EXPANDABLE_GROUP',
      );
    }

    const created = await db.transaction(async (tx) => {
      const [unit, group] = await Promise.all([
        ensureOrganizationalUnit(tx, unitCode),
        ensureFormationGroup(tx, payload.groupName, payload.level, unitCode),
      ]);

      const countRes = await tx.select({ count: sql<number>`count(*)::int` }).from(schema.formations);
      const nextIndex = (countRes[0]?.count ?? 0) + 1;
      const code = `SOTK-DYN-${String(nextIndex).padStart(4, '0')}-${Date.now().toString(36).slice(-4).toUpperCase()}`;

      const inserted = await tx
        .insert(schema.formations)
        .values({
          code,
          sotkTitle: payload.sotkTitle.trim().toUpperCase(),
          groupId: group.id,
          groupName: group.name,
          level: payload.level.trim(),
          location0337: payload.location0337.trim().toUpperCase(),
          unitId: unit.id,
          unitCode: unit.code,
          quota: payload.quota,
        })
        .returning();

      const formation = inserted[0]!;
      let assignedEmployeeName: string | null = null;

      if (payload.employeeId) {
        const empRows = await tx
          .select()
          .from(schema.employees)
          .where(and(eq(schema.employees.id, payload.employeeId), eq(schema.employees.isActive, true)))
          .limit(1);
        const emp = empRows[0];
        if (!emp) {
          throw new HttpError(404, 'Pegawai yang dipilih tidak ditemukan atau nonaktif.', 'EMPLOYEE_NOT_FOUND');
        }
        assignedEmployeeName = emp.name;
        const now = new Date();

        await tx.insert(schema.formationAssignments).values({
          formationId: formation.id,
          employeeId: emp.id,
          assignedAt: now,
          assignedByUserId: session.user.id,
          skNumber: payload.skNumber?.trim() || null,
          note: payload.note?.trim() || null,
        });

        await tx.insert(schema.positionHistory).values({
          formationId: formation.id,
          employeeId: emp.id,
          employeeNip: emp.nip,
          employeeName: emp.name,
          action: 'ASSIGN',
          note: payload.note?.trim() || 'Penempatan awal saat formasi dibuat.',
          actorUserId: session.user.id,
        });

        await syncEmployeeMutationToFormation(tx, {
          employee: emp,
          targetFormation: formation,
          sessionUserId: session.user.id,
          sessionUserEmail: session.user.email,
          keepExistingAssignments: payload.keepExistingAssignments,
          now,
        });
      } else {
        await tx.insert(schema.formationAssignments).values({
          formationId: formation.id,
          employeeId: null,
          assignedByUserId: session.user.id,
        });
      }

      await tx.insert(schema.formationHistory).values({
        formationId: formation.id,
        formationCode: formation.code,
        eventType: 'CREATED',
        summary: assignedEmployeeName
          ? `Formasi baru ${formation.sotkTitle} (${formation.unitCode}) ditambahkan dan diisi oleh ${assignedEmployeeName}.`
          : `Formasi baru ${formation.sotkTitle} (${formation.unitCode}) ditambahkan dalam status kosong.`,
        payload: { groupName: formation.groupName, level: formation.level },
        actorUserId: session.user.id,
        actorEmail: session.user.email,
      });

      return formation;
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'FORMATION_CREATED',
      resourceType: 'formation',
      resourceId: created.id,
      ipAddress: getClientIp(req),
      metadata: { code: created.code, unitCode: created.unitCode },
    });

    sendJson(res, 201, { ok: true, item: created });
    return;
  }

  if (segments.length === 2 && segments[1] === 'assign' && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'formations:write');
    const formationId = segments[0]!;
    const payload = await readJsonBody(req, assignFormationSchema);

    const result = await db.transaction(async (tx) => {
      const fRows = await tx
        .select()
        .from(schema.formations)
        .where(eq(schema.formations.id, formationId))
        .limit(1);
      const formation = fRows[0];
      if (!formation || formation.isArchived) {
        throw new HttpError(404, 'Formasi tidak ditemukan atau sudah diarsipkan.', 'NOT_FOUND');
      }
      if (formation.quota === 0) {
        throw new HttpError(400, 'Formasi dengan kuota 0 tidak dapat diisi.', 'ZERO_QUOTA');
      }
      assertRecordUnitAllowed(session, formation.unitCode);

      const eRows = await tx
        .select()
        .from(schema.employees)
        .where(and(eq(schema.employees.id, payload.employeeId), eq(schema.employees.isActive, true)))
        .limit(1);
      const employee = eRows[0];
      if (!employee) {
        throw new HttpError(404, 'Pegawai tidak ditemukan atau sudah nonaktif.', 'EMPLOYEE_NOT_FOUND');
      }

      const currentAssignRows = await tx
        .select({
          id: schema.formationAssignments.id,
          employeeId: schema.formationAssignments.employeeId,
          prevName: schema.employees.name,
          prevNip: schema.employees.nip,
        })
        .from(schema.formationAssignments)
        .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
        .where(eq(schema.formationAssignments.formationId, formation.id))
        .limit(1);

      const prevHolder = currentAssignRows[0];
      const now = new Date();

      if (prevHolder) {
        await tx
          .update(schema.formationAssignments)
          .set({
            employeeId: employee.id,
            assignedAt: now,
            assignedByUserId: session.user.id,
            skNumber: payload.skNumber?.trim() || null,
            note: payload.note?.trim() || null,
            updatedAt: now,
          })
          .where(eq(schema.formationAssignments.formationId, formation.id));
      } else {
        await tx.insert(schema.formationAssignments).values({
          formationId: formation.id,
          employeeId: employee.id,
          assignedAt: now,
          assignedByUserId: session.user.id,
          skNumber: payload.skNumber?.trim() || null,
          note: payload.note?.trim() || null,
        });
      }

      const isReplace = Boolean(prevHolder?.employeeId && prevHolder.employeeId !== employee.id);
      const cleanPeriod = payload.periodLabel?.trim() || null;
      await tx.insert(schema.positionHistory).values({
        formationId: formation.id,
        employeeId: employee.id,
        employeeNip: employee.nip,
        employeeName: employee.name,
        action: isReplace ? 'REPLACE' : 'ASSIGN',
        previousEmployeeName: prevHolder?.prevName || null,
        periodLabel: cleanPeriod,
        effectiveFrom: cleanPeriod && /^\d{4}-\d{2}-\d{2}$/.test(cleanPeriod) ? cleanPeriod : null,
        note: payload.note?.trim() || null,
        actorUserId: session.user.id,
      });

      await tx.insert(schema.formationHistory).values({
        formationId: formation.id,
        formationCode: formation.code,
        eventType: isReplace ? 'REPLACED' : 'ASSIGNED',
        summary: isReplace
          ? `Pergantian pemangku ${formation.sotkTitle} (${formation.unitCode}): ${prevHolder?.prevName} → ${employee.name}.`
          : `Penempatan ${employee.name} pada formasi ${formation.sotkTitle} (${formation.unitCode}).`,
        payload: {
          employeeId: employee.id,
          employeeNip: employee.nip,
          previousEmployeeName: prevHolder?.prevName || null,
        },
        actorUserId: session.user.id,
        actorEmail: session.user.email,
      });

      const { movedFromCodes } = await syncEmployeeMutationToFormation(tx, {
        employee,
        targetFormation: formation,
        sessionUserId: session.user.id,
        sessionUserEmail: session.user.email,
        periodLabel: payload.periodLabel,
        keepExistingAssignments: payload.keepExistingAssignments,
        now,
      });

      return { formationCode: formation.code, employeeName: employee.name, movedFromCodes };
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'FORMATION_ASSIGNED',
      resourceType: 'formation',
      resourceId: formationId,
      ipAddress: getClientIp(req),
      metadata: result,
    });

    sendJson(res, 200, { ok: true, ...result });
    return;
  }

  if (segments.length === 2 && segments[1] === 'vacate' && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'formations:write');
    const formationId = segments[0]!;
    const payload = await readJsonBody(req, vacateFormationSchema);

    const result = await db.transaction(async (tx) => {
      const fRows = await tx
        .select()
        .from(schema.formations)
        .where(eq(schema.formations.id, formationId))
        .limit(1);
      const formation = fRows[0];
      if (!formation || formation.isArchived) {
        throw new HttpError(404, 'Formasi tidak ditemukan.', 'NOT_FOUND');
      }
      assertRecordUnitAllowed(session, formation.unitCode);

      const assignRows = await tx
        .select({
          employeeId: schema.formationAssignments.employeeId,
          employeeName: schema.employees.name,
          employeeNip: schema.employees.nip,
        })
        .from(schema.formationAssignments)
        .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
        .where(eq(schema.formationAssignments.formationId, formation.id))
        .limit(1);

      const holder = assignRows[0];
      if (!holder?.employeeId) {
        throw new HttpError(400, 'Formasi sudah dalam kondisi kosong.', 'ALREADY_VACANT');
      }

      await tx
        .update(schema.formationAssignments)
        .set({
          employeeId: null,
          note: payload.note?.trim() || null,
          updatedAt: new Date(),
        })
        .where(eq(schema.formationAssignments.formationId, formation.id));

      await tx.insert(schema.positionHistory).values({
        formationId: formation.id,
        employeeId: holder.employeeId,
        employeeNip: holder.employeeNip,
        employeeName: holder.employeeName,
        action: 'VACATE',
        previousEmployeeName: holder.employeeName,
        periodLabel: payload.periodLabel?.trim() || null,
        note: payload.note?.trim() || null,
        actorUserId: session.user.id,
      });

      await tx.insert(schema.formationHistory).values({
        formationId: formation.id,
        formationCode: formation.code,
        eventType: 'VACATED',
        summary: `Posisi ${formation.sotkTitle} (${formation.unitCode}) dikosongkan dari ${holder.employeeName}.`,
        actorUserId: session.user.id,
        actorEmail: session.user.email,
      });

      await tx.insert(schema.employeeHistory).values({
        employeeId: holder.employeeId,
        changeType: 'POSITION_CHANGED',
        oldValue: { formationCode: formation.code, sotkTitle: formation.sotkTitle },
        newValue: { formationCode: null },
        description: `Dibebastugaskan / dikosongkan dari formasi ${formation.sotkTitle} (${formation.unitCode}).`,
        actorUserId: session.user.id,
        actorEmail: session.user.email,
      });

      return { formationCode: formation.code, previousEmployee: holder.employeeName };
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'FORMATION_VACATED',
      resourceType: 'formation',
      resourceId: formationId,
      ipAddress: getClientIp(req),
      metadata: result,
    });

    sendJson(res, 200, { ok: true, ...result });
    return;
  }

  if (
    ((segments.length === 2 && segments[1] === 'archive' && method === 'POST') ||
      (segments.length === 1 && method === 'DELETE'))
  ) {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'formations:write');
    const formationId = segments[0]!;

    const archived = await db.transaction(async (tx) => {
      const fRows = await tx
        .select()
        .from(schema.formations)
        .where(eq(schema.formations.id, formationId))
        .limit(1);
      const formation = fRows[0];
      if (!formation || formation.isArchived) {
        throw new HttpError(404, 'Formasi tidak ditemukan atau sudah diarsipkan.', 'NOT_FOUND');
      }
      assertRecordUnitAllowed(session, formation.unitCode);

      if (!isExpandableFormationGroup(formation.groupName, formation.unitCode)) {
        throw new HttpError(
          400,
          'Formasi tetap SOTK tidak dapat dihapus atau diarsipkan; gunakan fitur kosongkan atau ganti pegawai.',
          'CANNOT_ARCHIVE_FIXED_FORMATION',
        );
      }

      const now = new Date();
      await tx
        .update(schema.formationAssignments)
        .set({ employeeId: null, updatedAt: now })
        .where(eq(schema.formationAssignments.formationId, formation.id));

      await tx
        .update(schema.formations)
        .set({ isArchived: true, archivedAt: now, updatedAt: now })
        .where(eq(schema.formations.id, formation.id));

      await tx.insert(schema.formationHistory).values({
        formationId: formation.id,
        formationCode: formation.code,
        eventType: 'ARCHIVED',
        summary: `Formasi dinamis ${formation.sotkTitle} (${formation.unitCode}) diarsipkan.`,
        actorUserId: session.user.id,
        actorEmail: session.user.email,
      });

      return formation;
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'FORMATION_ARCHIVED',
      resourceType: 'formation',
      resourceId: archived.id,
      ipAddress: getClientIp(req),
      metadata: { code: archived.code },
    });

    sendJson(res, 200, { ok: true, id: archived.id, archived: true });
    return;
  }

  throw new HttpError(404, 'Endpoint Master Formasi tidak ditemukan.', 'NOT_FOUND');
}
