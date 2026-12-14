import { eq } from 'drizzle-orm';
import type { NeonDatabase } from 'drizzle-orm/neon-serverless';
import * as schema from '../../db/schema.js';

type DbExecutor = NeonDatabase<typeof schema>;

const EXPANDABLE_GROUP_NAMES = new Set([
  'KETUA PROGRAM STUDI',
  'SEKRETARIS PROGRAM STUDI',
  'KETUA KELOMPOK KEAHLIAN',
  'KAPRODI',
  'SEKPRODI',
  'KETUA KK',
  'COE',
]);

export function isExpandableFormationGroup(groupName: string, unitCode?: string): boolean {
  const g = groupName.trim().toUpperCase();
  const u = (unitCode || '').trim().toUpperCase();
  if (EXPANDABLE_GROUP_NAMES.has(g)) return true;
  if (u === 'COE') return true;
  return false;
}

export async function ensureOrganizationalUnit(
  tx: Pick<DbExecutor, 'select' | 'insert'>,
  unitCodeRaw: string,
  unitNameRaw?: string,
) {
  const code = unitCodeRaw.trim().toUpperCase();
  const existing = await tx
    .select()
    .from(schema.organizationalUnits)
    .where(eq(schema.organizationalUnits.code, code))
    .limit(1);

  if (existing[0]) {
    return existing[0];
  }

  const inserted = await tx
    .insert(schema.organizationalUnits)
    .values({
      code,
      name: (unitNameRaw || code).trim(),
    })
    .onConflictDoNothing({ target: schema.organizationalUnits.code })
    .returning();

  if (inserted[0]) {
    return inserted[0];
  }

  const fallback = await tx
    .select()
    .from(schema.organizationalUnits)
    .where(eq(schema.organizationalUnits.code, code))
    .limit(1);
  return fallback[0]!;
}

export async function ensureEmployeeStatus(
  tx: Pick<DbExecutor, 'select' | 'insert'>,
  statusNameRaw: string,
) {
  const normalized = statusNameRaw.trim() || 'Aktif';
  const existing = await tx
    .select()
    .from(schema.employeeStatuses)
    .where(eq(schema.employeeStatuses.code, normalized))
    .limit(1);

  if (existing[0]) {
    return existing[0];
  }

  const isActiveEmployment = normalized.toUpperCase() !== 'NONAKTIF';
  const inserted = await tx
    .insert(schema.employeeStatuses)
    .values({
      code: normalized,
      name: normalized,
      isActiveEmployment,
    })
    .onConflictDoNothing({ target: schema.employeeStatuses.code })
    .returning();

  if (inserted[0]) {
    return inserted[0];
  }

  const fallback = await tx
    .select()
    .from(schema.employeeStatuses)
    .where(eq(schema.employeeStatuses.code, normalized))
    .limit(1);
  return fallback[0]!;
}

export async function ensureFormationGroup(
  tx: Pick<DbExecutor, 'select' | 'insert'>,
  groupNameRaw: string,
  levelRaw: string,
  unitCode?: string,
) {
  const name = groupNameRaw.trim().toUpperCase();
  const level = levelRaw.trim() || 'IV';
  const code = `${name}::${level}`.slice(0, 120);

  const existing = await tx
    .select()
    .from(schema.formationGroups)
    .where(eq(schema.formationGroups.code, code))
    .limit(1);

  if (existing[0]) {
    return existing[0];
  }

  const inserted = await tx
    .insert(schema.formationGroups)
    .values({
      code,
      name,
      level,
      isExpandable: isExpandableFormationGroup(name, unitCode),
    })
    .onConflictDoNothing({ target: schema.formationGroups.code })
    .returning();

  if (inserted[0]) {
    return inserted[0];
  }

  const fallback = await tx
    .select()
    .from(schema.formationGroups)
    .where(eq(schema.formationGroups.code, code))
    .limit(1);
  return fallback[0]!;
}

export async function ensureExternalPosition(
  tx: Pick<DbExecutor, 'select' | 'insert'>,
  titleRaw: string,
  organizationRaw: string,
  categoryRaw: 'YPT' | 'Instansi Lain',
) {
  const title = titleRaw.trim();
  const organization = organizationRaw.trim();

  const existing = await tx
    .select()
    .from(schema.externalPositions)
    .where(eq(schema.externalPositions.title, title))
    .limit(10);

  const exact = existing.find(
    (item) => item.organization.toLowerCase() === organization.toLowerCase(),
  );
  if (exact) {
    return exact;
  }

  const inserted = await tx
    .insert(schema.externalPositions)
    .values({
      title,
      organization,
      category: categoryRaw,
    })
    .onConflictDoNothing()
    .returning();

  if (inserted[0]) {
    return inserted[0];
  }

  const retry = await tx
    .select()
    .from(schema.externalPositions)
    .where(eq(schema.externalPositions.title, title))
    .limit(10);
  return retry.find((item) => item.organization.toLowerCase() === organization.toLowerCase())!;
}
