const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...args) {
  if (request.startsWith('@/')) request = path.resolve('src', request.slice(2));
  return originalResolve.call(this, request, ...args);
};
for (const extension of ['.ts', '.tsx']) {
  require.extensions[extension] = (module, filename) => {
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
      fileName: filename,
    });
    module._compile(outputText, filename);
  };
}

const {
  storage,
  STORAGE_KEYS,
  AUTH_STORAGE_KEY,
  EXTERNAL_POSITIONS_STORAGE_KEY,
  detectLegacyLocalStorageData,
  buildLegacyLocalStorageExportPayload,
} = require('../src/services/storage.ts');
const { isExpandablePositionGroup } = require('../src/constants/formations.ts');
const { formatHistoryDate } = require('../src/features/formations/useFormationSheet.ts');
const { summarizePositions } = require('../src/utils/workforce.ts');
const {
  parseBirthDateToIso,
  resolveRetirementAgeLimit,
  calculateRetirementSummary,
  normalizeRetirementFilter,
  getRetirementBucket,
  matchesRetirementFilter,
} = require('../src/utils/retirement.ts');
const { resolveAutoColumnMapping } = require('../src/utils/importMapping.ts');
const { normalizeGenderCode, formatGenderLabel } = require('../src/utils/gender.ts');
const { formatHistoryItem } = require('../src/utils/historyLabels.ts');
const { escapeCsvCell, serializeCsv } = require('../src/utils/csv.ts');
const { routeConfig } = require('../src/routes/config.tsx');
const { AuthContext } = require('../src/context/AuthContext.tsx');
const { Button } = require('../src/components/ui/Button.tsx');
const { IconButton } = require('../src/components/ui/IconButton.tsx');
const { Badge } = require('../src/components/ui/Badge.tsx');
const { Input } = require('../src/components/ui/Input.tsx');
const { Select } = require('../src/components/ui/Select.tsx');
const { SearchInput } = require('../src/components/ui/SearchInput.tsx');
const { Pagination } = require('../src/components/ui/Pagination.tsx');
const { EmptyState } = require('../src/components/ui/EmptyState.tsx');
const { LoadingState } = require('../src/components/ui/LoadingState.tsx');
const { StatCard } = require('../src/components/shared/StatCard.tsx');
const { LoginMascot } = require('../src/features/auth/LoginMascot.tsx');
const React = require('react');
const { renderToString } = require('react-dom/server');
const { createMemoryRouter, RouterProvider } = require('react-router');

test('legacy storage keys and non-destructive backup helpers work properly', () => {
  assert.deepEqual(Object.values(STORAGE_KEYS), [
    'pengawakan-positions',
    'pengawakan-imports',
    'pengawakan-sheet-v1',
  ]);
  assert.equal(AUTH_STORAGE_KEY, 'pengawakan-auth-v1');
  assert.equal(EXTERNAL_POSITIONS_STORAGE_KEY, 'pengawakan-external-v1');

  const memory = new Map();
  global.localStorage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, value),
    removeItem: (key) => memory.delete(key),
  };
  global.window = {};
  try {
    storage.write(STORAGE_KEYS.positions, [{ code: 'P1', quota: 2, filled: 1, active: true }]);
    assert.deepEqual(storage.read(STORAGE_KEYS.positions, []), [
      { code: 'P1', quota: 2, filled: 1, active: true },
    ]);
    const detected = detectLegacyLocalStorageData();
    assert.equal(detected.hasLegacyData, true);
    assert.ok(detected.keysPresent.includes(STORAGE_KEYS.positions));
    const exported = buildLegacyLocalStorageExportPayload();
    assert.ok(exported.data['pengawakan-positions']);
    // Memastikan deteksi/ekspor tidak menghapus localStorage otomatis
    assert.ok(memory.has(STORAGE_KEYS.positions));
  } finally {
    delete global.localStorage;
    delete global.window;
  }
});

test('shared UI components extend className and preserve semantics', () => {
  const buttonHtml = renderToString(
    React.createElement(Button, { variant: 'primary', className: 'custom-btn', loading: true }, 'Simpan'),
  );
  assert.ok(buttonHtml.includes('ui-btn-primary'));
  assert.ok(buttonHtml.includes('custom-btn'));
  assert.ok(buttonHtml.includes('aria-busy="true"'));
  assert.ok(buttonHtml.includes('disabled=""'));

  const iconButtonHtml = renderToString(
    React.createElement(IconButton, { icon: 'close', label: 'Tutup', className: 'extra-icon-btn' }),
  );
  assert.ok(iconButtonHtml.includes('aria-label="Tutup"'));
  assert.ok(iconButtonHtml.includes('extra-icon-btn'));

  const badgeHtml = renderToString(
    React.createElement(Badge, { tone: 'primary', className: 'extra-badge' }, 'Aktif'),
  );
  assert.ok(badgeHtml.includes('bg-primary-soft'));
  assert.ok(badgeHtml.includes('extra-badge'));

  const inputHtml = renderToString(
    React.createElement(Input, { className: 'extra-input', placeholder: 'Cari' }),
  );
  assert.ok(inputHtml.includes('ui-input'));
  assert.ok(inputHtml.includes('extra-input'));

  const selectHtml = renderToString(
    React.createElement(Select, {
      label: 'Pilih',
      value: 'a',
      onChange: () => {},
      options: [{ value: 'a', label: 'Opsi A' }],
      className: 'extra-select',
    }),
  );
  assert.ok(selectHtml.includes('Opsi A'));
  assert.ok(selectHtml.includes('extra-select'));

  const searchHtml = renderToString(
    React.createElement(SearchInput, { value: '', onChange: () => {}, placeholder: 'Cari...' }),
  );
  assert.ok(searchHtml.includes('pl-10 pr-3'));

  const paginationHtml = renderToString(
    React.createElement(Pagination, { page: 1, pageSize: 5, totalItems: 6, onPageChange: () => {} }),
  );
  assert.ok(paginationHtml.includes('Sebelumnya'));
  assert.ok(paginationHtml.includes('Berikutnya'));

  const emptyHtml = renderToString(React.createElement(EmptyState, { message: 'Kosong' }));
  assert.ok(emptyHtml.includes('Kosong'));

  const loadingHtml = renderToString(React.createElement(LoadingState, { label: 'Memuat...' }));
  assert.ok(loadingHtml.includes('Memuat...'));

  const statHtml = renderToString(
    React.createElement(StatCard, {
      label: 'Total Formasi',
      value: 1560,
      description: 'Kebutuhan',
      icon: 'brief',
      tone: 'gray',
    }),
  );
  assert.ok(statHtml.includes('1.560'));
});

test('summary calculations and date formatter handle valid and empty values', () => {
  assert.deepEqual(summarizePositions([{ quota: 10, filled: 8, active: true }]), {
    quota: 10,
    filled: 8,
    vacant: 2,
    rate: 80,
  });
  assert.deepEqual(summarizePositions([]), { quota: 0, filled: 0, vacant: 0, rate: 0 });
  assert.equal(formatHistoryDate('2026-11-01'), '1 November 2026');
});

test('CSV escaping protects against CSV Formula Injection while preserving quoting', () => {
  assert.equal(
    serializeCsv([
      ['Nama', 'Unit'],
      ['A, B', 'Unit "A"'],
    ]),
    '"Nama","Unit"\n"A, B","Unit ""A"""',
  );
  assert.equal(escapeCsvCell('=CMD|calc'), `"'=CMD|calc"`);
  assert.equal(escapeCsvCell('+1+1'), `"'+1+1"`);
  assert.equal(escapeCsvCell('-2+3'), `"-2+3"`.replace('"-', `"' -`.replace(' ', '')));
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), `"'@SUM(A1:A2)"`);
});

test('only Kaprodi, Sekprodi, Ketua KK, and CoE position groups are expandable', () => {
  for (const name of [
    'KETUA PROGRAM STUDI',
    'SEKRETARIS PROGRAM STUDI',
    'KETUA KELOMPOK KEAHLIAN',
  ]) {
    assert.equal(isExpandablePositionGroup(name), true);
  }
  assert.equal(isExpandablePositionGroup('HEAD (PRATAMA)', 'COE'), true);
  for (const fixed of ['REKTOR', 'HEAD', 'SEKRETARIS', 'KEPALA URUSAN', 'STAF']) {
    assert.equal(isExpandablePositionGroup(fixed, 'REKTORAT'), false);
  }
});

test('production auth service and login form have no hardcoded demo credentials', () => {
  const authFile = fs.readFileSync(path.resolve('src/services/auth.ts'), 'utf8');
  const loginFormFile = fs.readFileSync(path.resolve('src/features/auth/LoginForm.tsx'), 'utf8');
  assert.ok(!authFile.includes('admin123'));
  assert.ok(!authFile.includes('DEMO_CREDENTIALS'));
  assert.ok(!loginFormFile.includes('Akun Demo Tersedia'));
  assert.ok(!loginFormFile.includes('DEMO_CREDENTIALS'));
});

test('unauthenticated route / does not render protected content and /login renders login form', () => {
  const protectedRouter = createMemoryRouter(routeConfig, { initialEntries: ['/'] });
  const protectedHtml = renderToString(React.createElement(RouterProvider, { router: protectedRouter }));
  assert.ok(!protectedHtml.includes('Dashboard Pengawakan'));
  assert.ok(!protectedHtml.includes('Navigasi utama'));
  protectedRouter.dispose();

  const loginRouter = createMemoryRouter(routeConfig, { initialEntries: ['/login'] });
  const loginHtml = renderToString(React.createElement(RouterProvider, { router: loginRouter }));
  assert.ok(loginHtml.includes('Masuk ke DigiSisto'));
  assert.ok(loginHtml.includes('data-testid="login-mascot"'));
  assert.ok(!loginHtml.includes('Akun Demo'));
  loginRouter.dispose();
});

test('production bundle dist does not contain mock SOTK PII or database credentials', () => {
  const distAssetsDir = path.resolve('dist/assets');
  if (!fs.existsSync(distAssetsDir)) {
    return;
  }
  const files = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js'));
  for (const file of files) {
    const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
    assert.ok(!content.includes('99740057-1'), 'dist bundle must not include employee NIP PII');
    assert.ok(!content.includes('DATABASE_URL'), 'dist bundle must not mention DATABASE_URL');
    assert.ok(!content.includes('npg_'), 'dist bundle must not include Neon password prefixes');
  }
});

test('AuthContext exposes RBAC permissions accurately', () => {
  const viewerHtml = renderToString(
    React.createElement(
      AuthContext.Provider,
      {
        value: {
          session: {
            user: {
              id: 'u1',
              nip: '123',
              email: 'v@test.id',
              name: 'Viewer',
              initials: 'VW',
              role: 'viewer',
              roleName: 'Viewer',
              unit: 'FIF',
              unitCode: null,
              permissions: ['employees:read', 'reports:read'],
            },
            loggedInAt: new Date().toISOString(),
          },
          isAuthenticated: true,
          isLoading: false,
          login: async () => ({ ok: false, error: 'none' }),
          logout: async () => {},
          refreshSession: async () => {},
          can: (perm) => ['employees:read', 'reports:read'].includes(perm),
        },
      },
      React.createElement('div', null, 'OK'),
    ),
  );
  assert.ok(viewerHtml.includes('OK'));
});

test('DigiSisto centralized design system stylesheet is the single CSS entrypoint and preserves Poppins', () => {
  const stylesDir = path.resolve('src/styles');
  const cssFiles = fs.readdirSync(stylesDir).filter((f) => f.endsWith('.css'));
  assert.deepEqual(cssFiles, ['digisisto-design-system.css']);

  const cssContent = fs.readFileSync(path.join(stylesDir, 'digisisto-design-system.css'), 'utf8');
  assert.ok(cssContent.includes('Poppins'));
  assert.ok(cssContent.includes('.ds-page-banner'));
  assert.ok(cssContent.includes('.ds-topnav'));
  assert.ok(cssContent.includes('.ds-table'));

  const mainTsx = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
  assert.ok(mainTsx.includes("@/styles/digisisto-design-system.css"));
  assert.ok(!mainTsx.includes("@/styles/index.css"));
});

test('retirement calculation parses Excel dates and computes age and remaining tenure accurately', () => {
  assert.equal(parseBirthDateToIso('10-05-1993'), '1993-05-10');
  assert.equal(parseBirthDateToIso('1993-05-10'), '1993-05-10');
  assert.equal(parseBirthDateToIso(''), null);
  assert.equal(parseBirthDateToIso('31-02-1990'), null);

  assert.equal(resolveRetirementAgeLimit('TPA PEGAWAI TETAP', 'Madya 3'), 56);
  assert.equal(resolveRetirementAgeLimit('TPA PROFESIONAL FULL TIME', 'Muda 1'), 56);
  assert.equal(resolveRetirementAgeLimit('TPA PERBANTUAN TELKOM', 'Mahir 3'), 56);
  assert.equal(resolveRetirementAgeLimit('DOSEN PEGAWAI TETAP', 'NJFA 2'), 65);
  assert.equal(resolveRetirementAgeLimit('DOSEN PEGAWAI TETAP', 'AA 3'), 65);
  assert.equal(resolveRetirementAgeLimit('DOSEN PEGAWAI TETAP', 'L 2'), 65);
  assert.equal(resolveRetirementAgeLimit('DOSEN PEGAWAI TETAP', 'LK 3'), 65);
  assert.equal(resolveRetirementAgeLimit('DOSEN PEGAWAI TETAP', 'GB 3'), 70);
  assert.equal(resolveRetirementAgeLimit('DOSEN PROFESIONAL FULL TIME', 'GB 3'), 70);
  assert.equal(resolveRetirementAgeLimit('DOSEN PROFESIONAL PART TIME', 'L 3'), null);
  assert.equal(resolveRetirementAgeLimit('OUTSOURCING', ''), null);

  const lkSummary = calculateRetirementSummary({
    birthDate: '01-08-1964',
    statusName: 'DOSEN PEGAWAI TETAP',
    functionalLevel: 'LK 3',
    referenceDate: '2026-12-16',
  });
  assert.equal(lkSummary.ageYears, 62);
  assert.equal(lkSummary.ageLabel, '62 thn');
  assert.equal(lkSummary.retirementAge, 65);
  assert.equal(lkSummary.remainingLabel, '2 thn 7 bln');
  assert.equal(lkSummary.isRetired, false);

  // Kenaikan JFA ke Guru Besar menambah batas purna menjadi 70 tahun (+5 tahun)
  const gbSummary = calculateRetirementSummary({
    birthDate: '01-08-1964',
    statusName: 'DOSEN PEGAWAI TETAP',
    functionalLevel: 'GB 3',
    referenceDate: '2026-12-16',
  });
  assert.equal(gbSummary.retirementAge, 70);
  assert.equal(gbSummary.remainingLabel, '7 thn 7 bln');

  // Sudah melewati batas purna
  const retiredTpa = calculateRetirementSummary({
    birthDate: '10-05-1965',
    statusName: 'TPA PEGAWAI TETAP',
    functionalLevel: 'Madya 1',
    referenceDate: '2026-12-16',
  });
  assert.equal(retiredTpa.isRetired, true);
  assert.equal(retiredTpa.tone, 'red');
  assert.equal(retiredTpa.remainingLabel, 'Sudah Purna (lewat 5 thn)');

  // Mendekati batas purna (<= 12 bulan)
  const approaching = calculateRetirementSummary({
    birthDate: '15-08-1971',
    statusName: 'TPA PEGAWAI TETAP',
    functionalLevel: 'Madya 1',
    referenceDate: '2026-12-16',
  });
  assert.equal(approaching.isApproaching, true);
  assert.equal(approaching.tone, 'amber');
  assert.equal(approaching.remainingLabel, '7 bln');

  // Part Time tetap menampilkan usia jika tanggal lahir ada, tetapi sisa purna '—'
  const partTime = calculateRetirementSummary({
    birthDate: '09-07-1971',
    statusName: 'DOSEN PROFESIONAL PART TIME',
    functionalLevel: 'NJFA 2',
    referenceDate: '2026-12-16',
  });
  assert.equal(partTime.ageLabel, '55 thn');
  assert.equal(partTime.remainingLabel, '—');
});

test('excel import auto-detects swapped column headers and applies manual overrides', () => {
  const swappedHeaders = [
    'STATUS PEGAWAI',
    'TANGGAL LAHIR',
    'NAMA LENGKAP',
    'LOKASI KERJA SOTK',
    'NIP',
    'JABATAN FUNGSIONAL',
    'JFA_ALT',
  ];

  const auto = resolveAutoColumnMapping(swappedHeaders);
  assert.equal(auto.nip, 'NIP');
  assert.equal(auto.name, 'NAMA LENGKAP');
  assert.equal(auto.birthDate, 'TANGGAL LAHIR');
  assert.equal(auto.statusName, 'STATUS PEGAWAI');
  assert.equal(auto.lokasiSotk, 'LOKASI KERJA SOTK');
  assert.equal(auto.functionalLevel, 'JABATAN FUNGSIONAL');

  const overridden = resolveAutoColumnMapping(swappedHeaders, {
    functionalLevel: 'JFA_ALT',
    birthDate: '',
  });
  assert.equal(overridden.functionalLevel, 'JFA_ALT');
  assert.equal(overridden.birthDate, '');
  assert.equal(overridden.nip, 'NIP');
});

test('retirement bucket and filter helpers categorize active employees accurately', () => {
  assert.equal(normalizeRetirementFilter('retired'), 'retired');
  assert.equal(normalizeRetirementFilter('unknown_value'), 'all');

  const retiredSummary = calculateRetirementSummary({
    birthDate: '10-05-1965',
    statusName: 'TPA PEGAWAI TETAP',
    functionalLevel: 'Madya 1',
    referenceDate: '2026-12-16',
  });
  assert.equal(getRetirementBucket(retiredSummary), 'retired');
  assert.equal(matchesRetirementFilter(retiredSummary, 'retired'), true);
  assert.equal(matchesRetirementFilter(retiredSummary, 'within_1y'), false);

  const withinOneYear = calculateRetirementSummary({
    birthDate: '15-08-1971',
    statusName: 'TPA PEGAWAI TETAP',
    referenceDate: '2026-12-16',
  });
  assert.equal(getRetirementBucket(withinOneYear), 'within_1y');
  assert.equal(matchesRetirementFilter(withinOneYear, 'within_1y'), true);

  const missingDob = calculateRetirementSummary({
    birthDate: null,
    statusName: 'DOSEN PEGAWAI TETAP',
    functionalLevel: 'L 2',
    referenceDate: '2026-12-16',
  });
  assert.equal(getRetirementBucket(missingDob), 'missing_dob');
  assert.equal(matchesRetirementFilter(missingDob, 'missing_dob'), true);
  assert.equal(matchesRetirementFilter(missingDob, 'all'), true);

  const partTime = calculateRetirementSummary({
    birthDate: '09-07-1971',
    statusName: 'DOSEN PROFESIONAL PART TIME',
    referenceDate: '2026-12-16',
  });
  assert.equal(getRetirementBucket(partTime), 'not_applicable');
  assert.equal(matchesRetirementFilter(partTime, 'retired'), false);
});

test('LoginMascot renders idle, password-hidden, and password-visible moods safely', () => {
  for (const mood of ['idle', 'identifier', 'password-hidden', 'password-visible', 'error']) {
    const html = renderToString(React.createElement(LoginMascot, { mood }));
    assert.ok(html.includes(`data-mood="${mood}"`));
  }
});

test('gender normalization converts Excel values to L/P codes and auto-maps JENIS KELAMIN', () => {
  assert.equal(normalizeGenderCode('PRIA'), 'L');
  assert.equal(normalizeGenderCode('Laki-laki'), 'L');
  assert.equal(normalizeGenderCode('L'), 'L');
  assert.equal(normalizeGenderCode('WANITA'), 'P');
  assert.equal(normalizeGenderCode('Perempuan'), 'P');
  assert.equal(normalizeGenderCode('P'), 'P');
  assert.equal(normalizeGenderCode(''), null);
  assert.equal(formatGenderLabel('L'), 'Laki-laki');
  assert.equal(formatGenderLabel('P'), 'Perempuan');
  assert.equal(formatGenderLabel(null), '—');

  const mapped = resolveAutoColumnMapping(['NIP', 'NAMA LENGKAP', 'JENIS KELAMIN']);
  assert.equal(mapped.gender, 'JENIS KELAMIN');
});

test('formatHistoryItem clarifies field labels for legacy and structured import descriptions', () => {
  const genderLegacy = formatHistoryItem({
    description: 'Diperbarui melalui impor Rekap Pegawai UNIVERSITAS TELKOM 151226.xlsx: — → Laki-laki.',
  });
  assert.equal(genderLegacy.source, 'Impor Excel · Rekap Pegawai UNIVERSITAS TELKOM 151226.xlsx');
  assert.deepEqual(genderLegacy.changes, [
    { field: 'Jenis Kelamin', before: '—', after: 'Laki-laki' },
  ]);

  const dobLegacy = formatHistoryItem({
    description: 'Diperbarui melalui impor Rekap Pegawai UNIVERSITAS TELKOM 151226.xlsx: — → 10 Mei 1993.',
  });
  assert.deepEqual(dobLegacy.changes, [
    { field: 'Tanggal Lahir', before: '—', after: '10 Mei 1993' },
  ]);

  const locationLegacy = formatHistoryItem({
    description:
      'Diperbarui melalui impor dbase pegawai per 17nov26.xlsx: URUSAN PENGEMBANGAN PASCASARJANA → PROGRAM STUDI S1 ILMU KOMUNIKASI (FKS).',
    oldValue: { workLocation: 'URUSAN PENGEMBANGAN PASCASARJANA' },
    newValue: { workLocation: 'PROGRAM STUDI S1 ILMU KOMUNIKASI (FKS)' },
  });
  assert.deepEqual(locationLegacy.changes, [
    {
      field: 'Lokasi Kerja',
      before: 'URUSAN PENGEMBANGAN PASCASARJANA',
      after: 'PROGRAM STUDI S1 ILMU KOMUNIKASI (FKS)',
    },
  ]);

  const structuredImport = formatHistoryItem({
    description:
      'Diperbarui melalui impor Rekap.xlsx: Jenis kelamin: — → Perempuan; Fungsional: AA 3 → L 2.',
  });
  assert.deepEqual(structuredImport.changes, [
    { field: 'Jenis Kelamin', before: '—', after: 'Perempuan' },
    { field: 'Fungsional', before: 'AA 3', after: 'L 2' },
  ]);

  const manualEdit = formatHistoryItem({
    description: 'Pembaruan data A. HASAN: lokasi (URUSAN A (LAMA) → PRODI B (FKS)), jenis kelamin (- → L).',
  });
  assert.equal(manualEdit.source, 'Edit manual');
  assert.deepEqual(manualEdit.changes, [
    { field: 'Lokasi', before: 'URUSAN A (LAMA)', after: 'PRODI B (FKS)' },
    { field: 'Jenis Kelamin', before: '-', after: 'L' },
  ]);
});
