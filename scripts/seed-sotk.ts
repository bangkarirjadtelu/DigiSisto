import { config as loadEnv } from 'dotenv';
import { eq, sql } from 'drizzle-orm';
import fs from 'node:fs/promises';
import path from 'node:path';
import { withDirectDb } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import {
  employees,
  formationAssignments,
  formations,
  positionHistory,
} from '../db/schema.js';
import {
  ensureEmployeeStatus,
  ensureFormationGroup,
  ensureOrganizationalUnit,
} from '../server/lib/lookups.js';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ path: '.env', quiet: true });

interface RawSotkRow {
  id: string;
  sotk: string;
  group: {
    name: string;
    level: string;
    location0337: string;
    faculty: string;
  };
  nip: string;
  name: string;
  faculty: string;
  functional: string;
  status: string;
  history: string;
}

function isZeroQuotaSlot(row: RawSotkRow): boolean {
  return (
    row.status.trim().toUpperCase().includes('FORMASI 0') ||
    row.group.name.trim().toUpperCase().includes('FORMASI 0') ||
    row.sotk.trim().toUpperCase().includes('FORMASI 0')
  );
}

async function loadDataset(sourceFile: string): Promise<RawSotkRow[]> {
  const fullPath = path.resolve(process.cwd(), sourceFile);
  const content = await fs.readFile(fullPath, 'utf8');
  const parsed = JSON.parse(content);
  if (!Array.isArray(parsed)) {
    throw new Error('Format dataset SOTK tidak valid (harus berupa array JSON).');
  }
  return parsed as RawSotkRow[];
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const confirmed = process.argv.includes('--confirm-authorized');
  const sourceArg = process.argv.find((arg) => arg.startsWith('--source='));
  const sourceFile = sourceArg ? sourceArg.slice('--source='.length) : 'src/data/mock/sotk-0337.json';

  const rows = await loadDataset(sourceFile);

  const uniqueUnits = new Set<string>();
  const uniqueGroups = new Set<string>();
  const employeeMap = new Map<string, RawSotkRow>();
  const duplicateEmployeeNips: string[] = [];
  let filledSlots = 0;
  let vacantSlots = 0;
  let zeroQuotaSlots = 0;
  let historyNotesCount = 0;

  for (const row of rows) {
    const unitCode = (row.group.faculty || row.faculty || 'REKTORAT').trim().toUpperCase();
    uniqueUnits.add(unitCode);
    uniqueGroups.add(`${row.group.name.trim().toUpperCase()}::${row.group.level.trim()}`);

    if (isZeroQuotaSlot(row)) {
      zeroQuotaSlots += 1;
    } else if (row.nip.trim() && row.name.trim()) {
      filledSlots += 1;
    } else {
      vacantSlots += 1;
    }

    const nip = row.nip.trim();
    if (nip) {
      if (employeeMap.has(nip)) {
        duplicateEmployeeNips.push(nip);
      } else {
        employeeMap.set(nip, row);
      }
    }

    if (row.history && row.history.trim() && row.history.trim() !== '—') {
      historyNotesCount += 1;
    }
  }

  console.log('=== LAPORAN ANALISIS DATASET SOTK ===');
  console.log(`Sumber file          : ${sourceFile}`);
  console.log(`Total baris SOTK     : ${rows.length}`);
  console.log(`Formasi aktif (kuota 1): ${filledSlots + vacantSlots}`);
  console.log(`  - Terisi           : ${filledSlots}`);
  console.log(`  - Kosong           : ${vacantSlots}`);
  console.log(`Formasi kuota 0      : ${zeroQuotaSlots}`);
  console.log(`Unit organisasi unik : ${uniqueUnits.size}`);
  console.log(`Kelompok posisi unik : ${uniqueGroups.size}`);
  console.log(`Pegawai unik (NIP)   : ${employeeMap.size}`);
  console.log(`Pegawai rangkap slot : ${duplicateEmployeeNips.length}`);
  console.log(`Catatan riwayat awal : ${historyNotesCount}`);

  if (dryRun) {
    console.log('Mode --dry-run aktif: validasi selesai tanpa menulis ke database.');
    return;
  }

  if (!confirmed) {
    console.error(
      'Diperlukan flag --confirm-authorized untuk mengimpor dataset kepegawaian ke database Neon.',
    );
    process.exit(2);
  }

  await runMigrations();

  await withDirectDb(async (db) => {
    const summary = await db.transaction(async (tx) => {
      const unitCache = new Map<string, number>();
      const statusCache = new Map<string, number>();
      const groupCache = new Map<string, number>();
      const empIdByNip = new Map<string, string>();

      const getUnitId = async (codeRaw: string) => {
        const code = codeRaw.trim().toUpperCase() || 'REKTORAT';
        if (unitCache.has(code)) return unitCache.get(code)!;
        const unit = await ensureOrganizationalUnit(tx, code);
        unitCache.set(code, unit.id);
        return unit.id;
      };

      const getStatusId = async (statusRaw: string) => {
        const code = statusRaw.trim() || 'TPA PEGAWAI TETAP';
        if (statusCache.has(code)) return statusCache.get(code)!;
        const status = await ensureEmployeeStatus(tx, code);
        statusCache.set(code, status.id);
        return status.id;
      };

      const getGroupId = async (groupRaw: string, levelRaw: string, unitRaw: string) => {
        const key = `${groupRaw.trim().toUpperCase()}::${levelRaw.trim()}`;
        if (groupCache.has(key)) return groupCache.get(key)!;
        const grp = await ensureFormationGroup(tx, groupRaw, levelRaw, unitRaw);
        groupCache.set(key, grp.id);
        return grp.id;
      };

      let employeesUpserted = 0;
      for (const [nip, row] of employeeMap.entries()) {
        const unitCode = (row.faculty || row.group.faculty || 'REKTORAT').trim().toUpperCase();
        const statusName = row.status.trim() || 'TPA PEGAWAI TETAP';
        const [unitId, statusId] = await Promise.all([
          getUnitId(unitCode),
          getStatusId(statusName),
        ]);

        const upserted = await tx
          .insert(employees)
          .values({
            nip,
            name: row.name.trim(),
            unitId,
            unitCode,
            structuralPosition: row.sotk.trim(),
            functionalLevel: row.functional.trim(),
            workLocation: row.group.location0337.trim() || unitCode,
            statusId,
            statusName,
            level1: 'Rektorat',
            level2: unitCode,
            level3: row.group.location0337.trim() || '—',
            isActive: true,
          })
          .onConflictDoUpdate({
            target: employees.nip,
            set: {
              name: row.name.trim(),
              unitId,
              unitCode,
              structuralPosition: row.sotk.trim(),
              functionalLevel: row.functional.trim(),
              workLocation: row.group.location0337.trim() || unitCode,
              statusId,
              statusName,
              updatedAt: new Date(),
            },
          })
          .returning({ id: employees.id, nip: employees.nip });

        empIdByNip.set(nip, upserted[0]!.id);
        employeesUpserted += 1;
      }

      let formationsUpserted = 0;
      let assignmentsUpserted = 0;
      let legacyHistoryInserted = 0;

      for (const row of rows) {
        const unitCode = (row.group.faculty || row.faculty || 'REKTORAT').trim().toUpperCase();
        const groupName = row.group.name.trim().toUpperCase();
        const level = row.group.level.trim() || 'IV';
        const quota = isZeroQuotaSlot(row) ? 0 : 1;

        const [unitId, groupId] = await Promise.all([
          getUnitId(unitCode),
          getGroupId(groupName, level, unitCode),
        ]);

        const formationRows = await tx
          .insert(formations)
          .values({
            code: row.id.trim(),
            sotkTitle: row.sotk.trim(),
            groupId,
            groupName,
            level,
            location0337: row.group.location0337.trim(),
            unitId,
            unitCode,
            quota,
            isArchived: false,
          })
          .onConflictDoUpdate({
            target: formations.code,
            set: {
              sotkTitle: row.sotk.trim(),
              groupId,
              groupName,
              level,
              location0337: row.group.location0337.trim(),
              unitId,
              unitCode,
              quota,
              updatedAt: new Date(),
            },
          })
          .returning({ id: formations.id });

        const formationId = formationRows[0]!.id;
        formationsUpserted += 1;

        const employeeId = row.nip.trim() ? empIdByNip.get(row.nip.trim()) ?? null : null;

        await tx
          .insert(formationAssignments)
          .values({
            formationId,
            employeeId,
            note: employeeId ? 'Dimigrasikan dari SOTK 0337.' : null,
          })
          .onConflictDoUpdate({
            target: formationAssignments.formationId,
            set: {
              employeeId,
              updatedAt: new Date(),
            },
          });
        assignmentsUpserted += 1;

        const historyNote = row.history?.trim();
        if (historyNote && historyNote !== '—') {
          const existingLegacy = await tx
            .select({ id: positionHistory.id })
            .from(positionHistory)
            .where(eq(positionHistory.formationId, formationId))
            .limit(1);

          if (!existingLegacy[0]) {
            await tx.insert(positionHistory).values({
              formationId,
              employeeId,
              employeeNip: row.nip.trim() || null,
              employeeName: row.name.trim() || null,
              action: 'LEGACY_NOTE',
              previousEmployeeName: historyNote,
              note: `Catatan riwayat SOTK: ${historyNote}`,
            });
            legacyHistoryInserted += 1;
          }
        }
      }

      const [dbEmpCount, dbFormCount] = await Promise.all([
        tx.select({ count: sql<number>`count(*)::int` }).from(employees),
        tx.select({ count: sql<number>`count(*)::int` }).from(formations),
      ]);

      return {
        employeesUpserted,
        formationsUpserted,
        assignmentsUpserted,
        legacyHistoryInserted,
        totalEmployeesInDb: dbEmpCount[0]?.count ?? 0,
        totalFormationsInDb: dbFormCount[0]?.count ?? 0,
      };
    });

    console.log('=== HASIL MIGRASI KE NEON ===');
    console.log(JSON.stringify(summary, null, 2));
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Migrasi dataset SOTK gagal:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  });
