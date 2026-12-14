import { config as loadEnv } from 'dotenv';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { withDirectDb } from '../db/index.js';
import {
  employeeStatuses,
  employees,
  externalAssignments,
  formationAssignments,
  formationGroups,
  formations,
  organizationalUnits,
  positionHistory,
  roles,
  users,
} from '../db/schema.js';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ path: '.env', quiet: true });

function safeDbHost(rawUrl?: string): string {
  if (!rawUrl) return 'NOT_SET';
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname;
  } catch {
    return 'INVALID_URL';
  }
}

async function main() {
  const neonBranch = process.env.NEON_BRANCH || 'UNKNOWN';
  const neonBranchId = process.env.NEON_BRANCH_ID || 'UNKNOWN';
  const pooledHost = safeDbHost(process.env.DATABASE_URL);
  const directHost = safeDbHost(process.env.DATABASE_URL_UNPOOLED);

  await withDirectDb(async (db) => {
    const [
      dbMeta,
      migrationRes,
      roleRes,
      adminRes,
      userRes,
      unitRes,
      statusRes,
      groupRes,
      empRes,
      dupNipRes,
      formTotalRes,
      formActiveRes,
      formZeroRes,
      assignFilledRes,
      assignVacantRes,
      orphanEmpRes,
      orphanFormRes,
      posHistRes,
      extRes,
    ] = await Promise.all([
      db.execute(sql`SELECT current_database() AS database_name, current_user AS db_user, version() AS pg_version`),
      db.execute(sql`SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations`),
      db.select({ count: sql<number>`count(*)::int` }).from(roles),
      db
        .select({
          email: users.email,
          name: users.name,
          isActive: users.isActive,
        })
        .from(users)
        .innerJoin(roles, eq(users.roleId, roles.id))
        .where(eq(roles.code, 'super_admin')),
      db.select({ count: sql<number>`count(*)::int` }).from(users),
      db.select({ count: sql<number>`count(*)::int` }).from(organizationalUnits),
      db.select({ count: sql<number>`count(*)::int` }).from(employeeStatuses),
      db.select({ count: sql<number>`count(*)::int` }).from(formationGroups),
      db.select({ count: sql<number>`count(*)::int` }).from(employees),
      db.execute(
        sql`SELECT nip, count(*)::int AS cnt FROM employees GROUP BY nip HAVING count(*) > 1`,
      ),
      db.select({ count: sql<number>`count(*)::int` }).from(formations),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(formations)
        .where(and(eq(formations.isArchived, false), gt(formations.quota, 0))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(formations)
        .where(eq(formations.quota, 0)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(formationAssignments)
        .innerJoin(formations, eq(formationAssignments.formationId, formations.id))
        .innerJoin(employees, eq(formationAssignments.employeeId, employees.id))
        .where(and(eq(formations.isArchived, false), gt(formations.quota, 0))),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(formations)
        .leftJoin(formationAssignments, eq(formations.id, formationAssignments.formationId))
        .where(
          and(
            eq(formations.isArchived, false),
            gt(formations.quota, 0),
            isNull(formationAssignments.employeeId),
          ),
        ),
      db.execute(
        sql`SELECT count(*)::int AS count FROM employees e LEFT JOIN organizational_units u ON e.unit_id = u.id WHERE u.id IS NULL`,
      ),
      db.execute(
        sql`SELECT count(*)::int AS count FROM formations f LEFT JOIN formation_assignments fa ON fa.formation_id = f.id WHERE fa.id IS NULL`,
      ),
      db.select({ count: sql<number>`count(*)::int` }).from(positionHistory),
      db.select({ count: sql<number>`count(*)::int` }).from(externalAssignments),
    ]);

    const report = {
      environment: {
        NEON_BRANCH: neonBranch,
        NEON_BRANCH_ID: neonBranchId,
        pooledHost,
        directHost,
        databaseName: dbMeta.rows[0]?.database_name,
      },
      migrationsApplied: Number(migrationRes.rows[0]?.count ?? 0),
      counts: {
        roles: roleRes[0]?.count ?? 0,
        users: userRes[0]?.count ?? 0,
        superAdmins: adminRes.length,
        superAdminEmails: adminRes.map((a) => ({ email: a.email, isActive: a.isActive })),
        organizationalUnits: unitRes[0]?.count ?? 0,
        employeeStatuses: statusRes[0]?.count ?? 0,
        formationGroups: groupRes[0]?.count ?? 0,
        employeesUniqueNip: empRes[0]?.count ?? 0,
        formationsTotal: formTotalRes[0]?.count ?? 0,
        formationsActiveQuota1: formActiveRes[0]?.count ?? 0,
        formationsQuota0: formZeroRes[0]?.count ?? 0,
        assignmentsFilled: assignFilledRes[0]?.count ?? 0,
        formationsVacant: assignVacantRes[0]?.count ?? 0,
        positionHistoryRows: posHistRes[0]?.count ?? 0,
        externalAssignments: extRes[0]?.count ?? 0,
      },
      integrityChecks: {
        duplicateNips: dupNipRes.rows.length,
        employeesWithoutValidUnit: Number(orphanEmpRes.rows[0]?.count ?? 0),
        formationsWithoutAssignmentRow: Number(orphanFormRes.rows[0]?.count ?? 0),
      },
    };

    console.log(JSON.stringify(report, null, 2));
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Pemeriksaan database gagal:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  });
