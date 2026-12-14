import { and, desc, eq, gt, sql } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getDb, schema } from '../../db/index.js';
import { assertPermission, authenticateRequest, resolveUnitScope } from '../lib/auth.js';
import { sendJson } from '../lib/http.js';

export async function handleDashboardRoute(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const session = await authenticateRequest(req);
  assertPermission(session, 'reports:read');

  const unitFilter = resolveUnitScope(session, url.searchParams.get('unit'));
  const levelFilter = url.searchParams.get('level')?.trim() || null;

  const db = getDb();

  const formationConditions = [
    eq(schema.formations.isArchived, false),
    gt(schema.formations.quota, 0),
  ];
  if (unitFilter) {
    formationConditions.push(eq(schema.formations.unitCode, unitFilter));
  }
  if (levelFilter && levelFilter !== 'all') {
    formationConditions.push(eq(schema.formations.level, levelFilter));
  }

  const employeeConditions = [eq(schema.employees.isActive, true)];
  if (unitFilter) {
    employeeConditions.push(eq(schema.employees.unitCode, unitFilter));
  }

  const externalConditions = [];
  if (unitFilter) {
    externalConditions.push(eq(schema.externalAssignments.homeUnit, unitFilter));
  }

  const [
    formationRows,
    employeeStats,
    unitRows,
    statusRows,
    externalRows,
    recentFormationEvents,
    recentEmployeeEvents,
  ] = await Promise.all([
    db
      .select({
        id: schema.formations.id,
        unitCode: schema.formations.unitCode,
        level: schema.formations.level,
        groupName: schema.formations.groupName,
        quota: schema.formations.quota,
        employeeId: schema.formationAssignments.employeeId,
        employeeFunctional: schema.employees.functionalLevel,
        employeeStatus: schema.employees.statusName,
      })
      .from(schema.formations)
      .leftJoin(
        schema.formationAssignments,
        eq(schema.formations.id, schema.formationAssignments.formationId),
      )
      .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
      .where(and(...formationConditions)),
    db
      .select({
        total: sql<number>`count(*)::int`,
      })
      .from(schema.employees)
      .where(and(...employeeConditions)),
    db
      .select({
        unitCode: schema.employees.unitCode,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.employees)
      .where(and(...employeeConditions))
      .groupBy(schema.employees.unitCode)
      .orderBy(desc(sql`count(*)`)),
    db
      .select({
        statusName: schema.employees.statusName,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.employees)
      .where(and(...employeeConditions))
      .groupBy(schema.employees.statusName)
      .orderBy(desc(sql`count(*)`)),
    db
      .select({
        category: schema.externalAssignments.category,
        status: schema.externalAssignments.status,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.externalAssignments)
      .where(externalConditions.length ? and(...externalConditions) : undefined)
      .groupBy(schema.externalAssignments.category, schema.externalAssignments.status),
    db
      .select({
        id: schema.formationHistory.id,
        formationCode: schema.formationHistory.formationCode,
        eventType: schema.formationHistory.eventType,
        summary: schema.formationHistory.summary,
        actorEmail: schema.formationHistory.actorEmail,
        createdAt: schema.formationHistory.createdAt,
      })
      .from(schema.formationHistory)
      .orderBy(desc(schema.formationHistory.createdAt))
      .limit(12),
    db
      .select({
        id: schema.employeeHistory.id,
        changeType: schema.employeeHistory.changeType,
        description: schema.employeeHistory.description,
        actorEmail: schema.employeeHistory.actorEmail,
        createdAt: schema.employeeHistory.createdAt,
      })
      .from(schema.employeeHistory)
      .orderBy(desc(schema.employeeHistory.createdAt))
      .limit(12),
  ]);

  const totalFormations = formationRows.length;
  const filledFormations = formationRows.filter((row) => Boolean(row.employeeId)).length;
  const vacantFormations = totalFormations - filledFormations;
  const occupancyRate =
    totalFormations > 0 ? Math.round((filledFormations / totalFormations) * 100) : 0;

  const byLevelMap = new Map<string, { label: string; filled: number; vacant: number; total: number }>();
  const byGroupMap = new Map<string, { label: string; filled: number; vacant: number; total: number }>();
  const byUnitFormationMap = new Map<string, { label: string; filled: number; vacant: number; total: number }>();

  for (const row of formationRows) {
    const filled = Boolean(row.employeeId);
    const addTo = (map: Map<string, { label: string; filled: number; vacant: number; total: number }>, key: string) => {
      const current = map.get(key) || { label: key, filled: 0, vacant: 0, total: 0 };
      current.total += 1;
      if (filled) current.filled += 1;
      else current.vacant += 1;
      map.set(key, current);
    };
    addTo(byLevelMap, row.level);
    addTo(byGroupMap, row.groupName);
    addTo(byUnitFormationMap, row.unitCode);
  }

  let externalActive = 0;
  let externalTotal = 0;
  let externalYptActive = 0;
  let externalOtherActive = 0;
  for (const row of externalRows) {
    externalTotal += row.count;
    if (row.status === 'Aktif') {
      externalActive += row.count;
      if (row.category === 'YPT') externalYptActive += row.count;
      else externalOtherActive += row.count;
    }
  }

  const combinedActivities = [
    ...recentFormationEvents.map((ev) => ({
      id: `FH-${ev.id}`,
      type: ev.eventType,
      reference: ev.formationCode || 'Formasi',
      description: ev.summary,
      actor: ev.actorEmail || 'Sistem',
      createdAt: ev.createdAt.toISOString(),
    })),
    ...recentEmployeeEvents.map((ev) => ({
      id: `EH-${ev.id}`,
      type: ev.changeType,
      reference: 'Pegawai',
      description: ev.description,
      actor: ev.actorEmail || 'Sistem',
      createdAt: ev.createdAt.toISOString(),
    })),
  ]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .slice(0, 10);

  sendJson(res, 200, {
    ok: true,
    scope: {
      unit: unitFilter || 'all',
      level: levelFilter || 'all',
    },
    metrics: {
      totalEmployees: employeeStats[0]?.total ?? 0,
      totalFormations,
      filledFormations,
      vacantFormations,
      occupancyRate,
      externalTotal,
      externalActive,
      externalYptActive,
      externalOtherActive,
    },
    distributions: {
      byLevel: Array.from(byLevelMap.values()),
      byGroup: Array.from(byGroupMap.values()).sort((a, b) => b.total - a.total),
      byUnitFormations: Array.from(byUnitFormationMap.values()).sort((a, b) => b.total - a.total),
      byUnitEmployees: unitRows,
      byStatus: statusRows,
    },
    recentActivities: combinedActivities,
  });
}
