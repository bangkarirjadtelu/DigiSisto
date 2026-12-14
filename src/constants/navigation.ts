import { SOTK_LEVELS, SOTK_UNITS } from '@/constants/sotk';

export const navItems = [
  { label: 'Dashboard', path: '/', icon: 'grid' },
  { label: 'Data Pegawai', path: '/employees', icon: 'users' },
  { label: 'Master Formasi', path: '/formations', icon: 'brief' },
  { label: 'Jabatan Eksternal', path: '/external-positions', icon: 'globe' },
] as const;

export const nav = navItems.map((item) => item.label);

export const changes = [
  'Pegawai Baru',
  'Perubahan Jabatan',
  'Perubahan Lokasi Kerja',
  'Pegawai Tidak Ditemukan',
  'Data Tidak Berubah',
  'Data Perlu Ditinjau',
];

export const titles: Record<string, string> = {
  Dashboard: 'Dashboard Pengawakan',
  'Data Pegawai': 'Data Pegawai',
  'Master Formasi': 'Master Formasi',
  'Jabatan Eksternal': 'Jabatan Eksternal',
  'Pengaturan Admin': 'Pengaturan Admin',
};

export const subtitles: Record<string, string> = {
  Dashboard: 'Ringkasan kondisi pengawakan dan laporan unit kerja SOTK 0337.',
  'Data Pegawai': 'Kelola daftar pegawai aktif dan pembaruan data Excel.',
  'Master Formasi': 'Kelola struktur jabatan, rekap kelompok, dan kebutuhan formasi SOTK 0337.',
  'Jabatan Eksternal':
    'Kelola dosen dan pegawai yang menjabat di Yayasan Pendidikan Telkom (YPT) maupun instansi luar lainnya.',
  'Pengaturan Admin': 'Kelola akun pengelola, hak akses RBAC, dan audit log keamanan sistem.',
};

export const units = ['Semua Unit Kerja', ...SOTK_UNITS];
export const levels = ['Semua Level', ...SOTK_LEVELS];

export const routePaths: Record<string, string> = {
  ...Object.fromEntries(navItems.map((item) => [item.label, item.path])),
  'Pengaturan Admin': '/admin',
};

export const pageForPath = (pathname: string) => {
  if (pathname === '/admin') return 'Pengaturan Admin';
  return navItems.find((item) => item.path === pathname)?.label || 'NotFound';
};
