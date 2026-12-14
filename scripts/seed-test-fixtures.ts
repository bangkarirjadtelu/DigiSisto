import { config as loadEnv } from 'dotenv';
import { withDirectDb } from '../db/index.js';
import { runMigrations } from '../db/migrate.js';
import {
  employees,
  externalAssignments,
  formationAssignments,
  formations,
  roles,
  users,
} from '../db/schema.js';
import {
  ensureEmployeeStatus,
  ensureExternalPosition,
  ensureFormationGroup,
  ensureOrganizationalUnit,
} from '../server/lib/lookups.js';
import { hashPassword } from '../server/lib/security.js';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ path: '.env', quiet: true });

async function main() {
  const branchName = process.env.NEON_BRANCH || 'dev';
  if (branchName === 'production') {
    throw new Error('DILARANG menjalankan fixture pengujian pada branch production.');
  }

  await runMigrations();

  await withDirectDb(async (db) => {
    await db.transaction(async (tx) => {
      const unitCodes = ['REKTORAT', 'FIF', 'FTE', 'FRI', 'COE', 'SDM'];
      const unitIds: Record<string, number> = {};
      for (const code of unitCodes) {
        const unit = await ensureOrganizationalUnit(tx, code);
        unitIds[code] = unit.id;
      }

      const [statusDosen, statusTpa] = await Promise.all([
        ensureEmployeeStatus(tx, 'DOSEN PEGAWAI TETAP'),
        ensureEmployeeStatus(tx, 'TPA PEGAWAI TETAP'),
      ]);

      const synthEmployees = [
        {
          nip: 'TEST-1001',
          name: 'Dr. Raka Pratama',
          unitCode: 'FIF',
          structuralPosition: 'KETUA PROGRAM STUDI S1 INFORMATIKA',
          functionalLevel: 'LK 3',
          workLocation: 'GEDUNG TULT',
          statusId: statusDosen.id,
          statusName: statusDosen.name,
        },
        {
          nip: 'TEST-1002',
          name: 'Sari Wulandari, M.T.',
          unitCode: 'FTE',
          structuralPosition: 'SEKRETARIS PROGRAM STUDI S1 TEKNIK TELEKOMUNIKASI',
          functionalLevel: 'L 2',
          workLocation: 'GEDUNG TULT',
          statusId: statusDosen.id,
          statusName: statusDosen.name,
        },
        {
          nip: 'TEST-1003',
          name: 'Budi Santoso, S.Kom.',
          unitCode: 'SDM',
          structuralPosition: 'STAF PENGEMBANGAN SDM',
          functionalLevel: 'MADYA 2',
          workLocation: 'REKTORAT',
          statusId: statusTpa.id,
          statusName: statusTpa.name,
        },
      ];

      const empIds: Record<string, string> = {};
      for (const item of synthEmployees) {
        const upserted = await tx
          .insert(employees)
          .values({
            nip: item.nip,
            name: item.name,
            unitId: unitIds[item.unitCode]!,
            unitCode: item.unitCode,
            structuralPosition: item.structuralPosition,
            functionalLevel: item.functionalLevel,
            workLocation: item.workLocation,
            statusId: item.statusId,
            statusName: item.statusName,
            level1: 'Rektorat',
            level2: item.unitCode,
            level3: '—',
          })
          .onConflictDoUpdate({
            target: employees.nip,
            set: { name: item.name, unitCode: item.unitCode, updatedAt: new Date() },
          })
          .returning({ id: employees.id });
        empIds[item.nip] = upserted[0]!.id;
      }

      const [grpKaprodi, grpStaf] = await Promise.all([
        ensureFormationGroup(tx, 'KETUA PROGRAM STUDI', 'III', 'FIF'),
        ensureFormationGroup(tx, 'STAF', 'V – VI', 'SDM'),
      ]);

      const synthFormations = [
        {
          code: 'TEST-SOTK-01',
          sotkTitle: 'KETUA PROGRAM STUDI S1 INFORMATIKA',
          groupId: grpKaprodi.id,
          groupName: grpKaprodi.name,
          level: 'III',
          location0337: 'PROGRAM STUDI S1 INFORMATIKA',
          unitId: unitIds.FIF!,
          unitCode: 'FIF',
          employeeId: empIds['TEST-1001']!,
        },
        {
          code: 'TEST-SOTK-02',
          sotkTitle: 'STAF PENGEMBANGAN SDM',
          groupId: grpStaf.id,
          groupName: grpStaf.name,
          level: 'V – VI',
          location0337: 'URUSAN PENGEMBANGAN SDM',
          unitId: unitIds.SDM!,
          unitCode: 'SDM',
          employeeId: null,
        },
      ];

      for (const f of synthFormations) {
        const res = await tx
          .insert(formations)
          .values({
            code: f.code,
            sotkTitle: f.sotkTitle,
            groupId: f.groupId,
            groupName: f.groupName,
            level: f.level,
            location0337: f.location0337,
            unitId: f.unitId,
            unitCode: f.unitCode,
            quota: 1,
          })
          .onConflictDoUpdate({
            target: formations.code,
            set: { sotkTitle: f.sotkTitle, updatedAt: new Date() },
          })
          .returning({ id: formations.id });

        await tx
          .insert(formationAssignments)
          .values({
            formationId: res[0]!.id,
            employeeId: f.employeeId,
          })
          .onConflictDoUpdate({
            target: formationAssignments.formationId,
            set: { employeeId: f.employeeId, updatedAt: new Date() },
          });
      }

      const extPos = await ensureExternalPosition(
        tx,
        'Tim Penjaminan Mutu Yayasan',
        'Yayasan Pendidikan Telkom (YPT)',
        'YPT',
      );
      await tx
        .insert(externalAssignments)
        .values({
          code: 'TEST-EXT-01',
          externalPositionId: extPos.id,
          employeeId: empIds['TEST-1001']!,
          employeeNip: 'TEST-1001',
          employeeName: 'Dr. Raka Pratama',
          homeUnit: 'FIF',
          externalRole: extPos.title,
          organization: extPos.organization,
          category: 'YPT',
          startDate: '2025-01-10',
          endDate: null,
          skNumber: 'SK.TEST/001/2025',
          status: 'Aktif',
          note: 'Fixture pengujian terisolasi.',
        })
        .onConflictDoNothing({ target: externalAssignments.code });

      // Buat 4 user test RBAC khusus untuk pengujian dev (tidak dijalankan di production)
      const testPasswordHash = await hashPassword(
        process.env.DEV_TEST_USER_PASSWORD || 'DevTest#DigiSisto2026',
      );
      const roleRows = await tx.select().from(roles);
      const roleMap = new Map(roleRows.map((r) => [r.code, r.id]));

      const devAccounts = [
        { email: 'superadmin.dev@digisisto.test', name: 'Super Admin Dev', roleCode: 'super_admin', unitCode: null },
        { email: 'adminsdm.dev@digisisto.test', name: 'Admin SDM Dev', roleCode: 'admin_sdm', unitCode: null },
        { email: 'operator.fif@digisisto.test', name: 'Operator FIF Dev', roleCode: 'operator', unitCode: 'FIF' },
        { email: 'viewer.dev@digisisto.test', name: 'Viewer Dev', roleCode: 'viewer', unitCode: null },
      ];

      for (const acc of devAccounts) {
        const roleId = roleMap.get(acc.roleCode);
        if (!roleId) continue;
        await tx
          .insert(users)
          .values({
            roleId,
            name: acc.name,
            email: acc.email,
            unitCode: acc.unitCode,
            passwordHash: testPasswordHash,
            isActive: true,
          })
          .onConflictDoUpdate({
            target: users.email,
            set: {
              roleId,
              name: acc.name,
              unitCode: acc.unitCode,
              passwordHash: testPasswordHash,
              isActive: true,
              updatedAt: new Date(),
            },
          });
      }
    });

    const userCount = await db.select({ id: users.id }).from(users);
    console.log(`Fixture pengujian branch ${branchName} siap (${userCount.length} akun aktif).`);
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed fixture gagal:', err instanceof Error ? err.message : 'Unknown error');
    process.exit(1);
  });
