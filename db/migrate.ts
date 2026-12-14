import { config as loadEnv } from 'dotenv';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';
import path from 'node:path';
import { withDirectDb } from './index.js';
import { roles, employeeStatuses } from './schema.js';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ path: '.env', quiet: true });

export const DEFAULT_ROLES = [
  {
    code: 'super_admin',
    name: 'Super Admin',
    description: 'Kontrol penuh pengguna, role, seluruh data kepegawaian, laporan, dan audit log.',
    permissions: [
      'users:read',
      'users:manage',
      'roles:manage',
      'employees:read',
      'employees:write',
      'employees:delete',
      'formations:read',
      'formations:write',
      'external:read',
      'external:write',
      'import:execute',
      'reports:read',
      'reports:export',
      'audit:read',
    ],
  },
  {
    code: 'admin_sdm',
    name: 'Admin SDM',
    description: 'Mengelola data pegawai, formasi, penugasan, jabatan eksternal, impor, dan laporan.',
    permissions: [
      'employees:read',
      'employees:write',
      'employees:delete',
      'formations:read',
      'formations:write',
      'external:read',
      'external:write',
      'import:execute',
      'reports:read',
      'reports:export',
    ],
  },
  {
    code: 'operator',
    name: 'Operator',
    description: 'Input/pembaruan data, impor data, dan akses laporan sesuai unit kerja.',
    permissions: [
      'employees:read',
      'employees:write',
      'formations:read',
      'formations:write',
      'external:read',
      'external:write',
      'import:execute',
      'reports:read',
      'reports:export',
    ],
  },
  {
    code: 'viewer',
    name: 'Viewer',
    description: 'Hanya melihat data kepegawaian dan laporan tanpa akses ubah, hapus, atau impor.',
    permissions: ['employees:read', 'formations:read', 'external:read', 'reports:read'],
  },
] as const;

const DEFAULT_STATUSES = [
  { code: 'DOSEN PEGAWAI TETAP', name: 'DOSEN PEGAWAI TETAP', isActiveEmployment: true },
  { code: 'TPA PEGAWAI TETAP', name: 'TPA PEGAWAI TETAP', isActiveEmployment: true },
  {
    code: 'TPA PROFESIONAL FULL TIME',
    name: 'TPA PROFESIONAL FULL TIME',
    isActiveEmployment: true,
  },
  {
    code: 'DOSEN PROFESIONAL FULL TIME',
    name: 'DOSEN PROFESIONAL FULL TIME',
    isActiveEmployment: true,
  },
  { code: 'DOSEN PEGAWAI KONTRAK', name: 'DOSEN PEGAWAI KONTRAK', isActiveEmployment: true },
  { code: 'TPA PEGAWAI KONTRAK', name: 'TPA PEGAWAI KONTRAK', isActiveEmployment: true },
  { code: 'OUTSOURCE', name: 'OUTSOURCE', isActiveEmployment: true },
  { code: 'Aktif', name: 'Aktif', isActiveEmployment: true },
  { code: 'Nonaktif', name: 'Nonaktif', isActiveEmployment: false },
] as const;

export async function runMigrations() {
  const migrationsFolder = path.resolve(process.cwd(), 'db', 'migrations');
  await withDirectDb(async (db) => {
    await migrate(db, { migrationsFolder });

    for (const role of DEFAULT_ROLES) {
      await db
        .insert(roles)
        .values({
          code: role.code,
          name: role.name,
          description: role.description,
          permissions: [...role.permissions],
        })
        .onConflictDoUpdate({
          target: roles.code,
          set: {
            name: role.name,
            description: role.description,
            permissions: [...role.permissions],
            updatedAt: new Date(),
          },
        });
    }

    for (const status of DEFAULT_STATUSES) {
      await db
        .insert(employeeStatuses)
        .values({
          code: status.code,
          name: status.name,
          isActiveEmployment: status.isActiveEmployment,
        })
        .onConflictDoNothing({ target: employeeStatuses.code });
    }
  });
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('migrate.ts')) {
  runMigrations()
    .then(() => {
      console.log('Migrasi database dan sinkronisasi role berhasil dijalankan.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Gagal menjalankan migrasi:', err instanceof Error ? err.message : 'Unknown error');
      process.exit(1);
    });
}
