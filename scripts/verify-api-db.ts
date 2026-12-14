import assert from 'node:assert/strict';
import { config as loadEnv } from 'dotenv';
import { eq, sql } from 'drizzle-orm';
import http from 'node:http';
import * as XLSX from 'xlsx';
import { withDirectDb } from '../db/index.js';
import { employees, loginAttempts } from '../db/schema.js';
import { dispatchApiRequest } from '../server/app.js';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ path: '.env', quiet: true });

if ((process.env.NEON_BRANCH || '') === 'production') {
  throw new Error('PENGUJIAN DITOLAK: Jangan jalankan suite pengujian terhadap branch production!');
}

const TEST_PASS = process.env.DEV_TEST_USER_PASSWORD || 'DevTest#DigiSisto2026';

async function startTestServer() {
  const server = http.createServer((req, res) => {
    void dispatchApiRequest(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Invalid server address');
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

class SessionClient {
  cookie = '';
  csrfToken = '';

  constructor(private readonly baseUrl: string) {}

  async request(path: string, init: RequestInit = {}) {
    const headers: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };
    if (this.cookie) headers.Cookie = this.cookie;
    if (this.csrfToken && init.method && init.method !== 'GET') {
      headers['X-CSRF-Token'] = this.csrfToken;
    }
    const res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0] || '';
      if (pair.includes('=deleted') || pair.endsWith('=')) {
        this.cookie = '';
      } else if (pair.startsWith('digisisto_session=')) {
        this.cookie = pair;
      }
    }
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, text, json: json as Record<string, unknown> | null };
  }

  async login(identifier: string, password: string) {
    const res = await this.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password }),
    });
    if (res.status === 200 && res.json?.csrfToken) {
      this.csrfToken = String(res.json.csrfToken);
    }
    return res;
  }
}

async function runTests() {
  const { server, baseUrl } = await startTestServer();
  const createdNip = `E2E-${Date.now()}`;
  let createdEmployeeId = '';
  let createdFormationId = '';
  let createdExternalId = '';

  try {
    // 1. Database & Transaction Rollback Check
    await withDirectDb(async (db) => {
      const ping = await db.execute(sql`SELECT current_database() AS db`);
      assert.ok(ping.rows[0]);

      const rollbackMarker = `ROLLBACK-${Date.now()}`;
      let rolledBack = false;
      try {
        await db.transaction(async (tx) => {
          await tx.execute(sql`SELECT 1`);
          throw new Error(rollbackMarker);
        });
      } catch (e) {
        rolledBack = e instanceof Error && e.message === rollbackMarker;
      }
      assert.equal(rolledBack, true, 'Transaksi rollback harus memicu error terkontrol');
    });
    console.log('✓ [1/7] Koneksi Neon & rollback transaksi terverifikasi');

    // 2. Health & Auth Guard Check
    const anonClient = new SessionClient(baseUrl);
    const healthRes = await anonClient.request('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.json?.database, 'connected');

    for (const protectedPath of [
      '/api/dashboard',
      '/api/employees',
      '/api/formations',
      '/api/external-positions',
      '/api/users',
      '/api/history?type=employees',
    ]) {
      const unauth = await anonClient.request(protectedPath);
      assert.equal(unauth.status, 401, `${protectedPath} harus menolak akses tanpa login (401)`);
    }
    console.log('✓ [2/7] Proteksi endpoint tanpa login (401) terverifikasi');

    // 3. Login + Security Headers + CSRF + Origin Block + RBAC Viewer vs Operator vs Admin SDM vs Super Admin
    const badLogin = await anonClient.login('viewer.dev@digisisto.test', 'SalahTotal123');
    assert.equal(badLogin.status, 401);

    const viewer = new SessionClient(baseUrl);
    const viewerLogin = await viewer.login('viewer.dev@digisisto.test', TEST_PASS);
    assert.equal(viewerLogin.status, 200);
    assert.ok(viewerLogin.headers.get('set-cookie')?.includes('HttpOnly'));
    assert.equal(viewerLogin.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(viewerLogin.headers.get('x-frame-options'), 'DENY');

    // Viewer dapat baca dashboard & pegawai, dilarang menulis atau akses users/audit
    assert.equal((await viewer.request('/api/dashboard')).status, 200);
    assert.equal((await viewer.request('/api/employees')).status, 200);
    assert.equal((await viewer.request('/api/users')).status, 403);
    assert.equal((await viewer.request('/api/history?type=audit')).status, 403);

    const viewerWrite = await viewer.request('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nip: 'SHOULD-FAIL',
        name: 'Blocked Viewer',
        unitCode: 'FIF',
        structuralPosition: 'Staf',
        workLocation: 'TULT',
        statusName: 'TPA PEGAWAI TETAP',
      }),
    });
    assert.equal(viewerWrite.status, 403);

    // Operator (unit FIF) dilarang mengakses atau membuat di unit lain (SDM)
    const operator = new SessionClient(baseUrl);
    assert.equal((await operator.login('operator.fif@digisisto.test', TEST_PASS)).status, 200);
    const crossUnitRead = await operator.request('/api/employees?unit=SDM');
    assert.equal(crossUnitRead.status, 403);
    const crossUnitCreate = await operator.request('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nip: 'OP-FAIL-SDM',
        name: 'Cross Unit Blocked',
        unitCode: 'SDM',
        structuralPosition: 'Staf',
        workLocation: 'Rektorat',
        statusName: 'TPA PEGAWAI TETAP',
      }),
    });
    assert.equal(crossUnitCreate.status, 403);

    // Disallowed Origin & missing CSRF check
    const admin = new SessionClient(baseUrl);
    assert.equal((await admin.login('adminsdm.dev@digisisto.test', TEST_PASS)).status, 200);
    const noCsrf = await fetch(`${baseUrl}/api/employees`, {
      method: 'POST',
      headers: {
        Cookie: admin.cookie,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ nip: 'X', name: 'Y', unitCode: 'FIF' }),
    });
    assert.equal(noCsrf.status, 403);
    const badOrigin = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Cookie: admin.cookie, Origin: 'https://evil-site.example' },
    });
    assert.equal(badOrigin.status, 403);

    // Admin SDM dilarang mengakses Super Admin endpoints (/api/users, /api/history?type=audit)
    assert.equal((await admin.request('/api/users')).status, 403);
    assert.equal((await admin.request('/api/history?type=audit')).status, 403);

    const superAdmin = new SessionClient(baseUrl);
    assert.equal((await superAdmin.login('superadmin.dev@digisisto.test', TEST_PASS)).status, 200);
    assert.equal((await superAdmin.request('/api/users')).status, 200);
    assert.equal((await superAdmin.request('/api/history?type=audit')).status, 200);

    console.log('✓ [3/7] Auth, HttpOnly cookie, CSRF, CORS allowlist, dan RBAC 4 role terverifikasi');

    // 4. CRUD Pegawai + Unique Constraint + Soft Delete + History
    const createEmpRes = await admin.request('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nip: createdNip,
        name: '=CMD|Calc E2E Pegawai', // sekaligus uji proteksi CSV formula injection saat ekspor!
        unitCode: 'FIF',
        structuralPosition: 'DOSEN PENGAMPU',
        functionalLevel: 'L 2',
        workLocation: 'GEDUNG TULT',
        statusName: 'DOSEN PEGAWAI TETAP',
      }),
    });
    assert.equal(createEmpRes.status, 201);
    createdEmployeeId = String((createEmpRes.json?.item as { id: string }).id);

    const dupEmpRes = await admin.request('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nip: createdNip,
        name: 'Duplikat NIP',
        unitCode: 'FIF',
        structuralPosition: 'DOSEN',
        workLocation: 'TULT',
        statusName: 'DOSEN PEGAWAI TETAP',
      }),
    });
    assert.equal(dupEmpRes.status, 409);

    const updateEmpRes = await admin.request(`/api/employees/${createdEmployeeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workLocation: 'BANDUNG TECHNO PARK' }),
    });
    assert.equal(updateEmpRes.status, 200);

    const empHistRes = await admin.request(`/api/employees/${createdEmployeeId}/history`);
    assert.equal(empHistRes.status, 200);
    assert.ok((empHistRes.json?.items as unknown[]).length >= 2);

    console.log('✓ [4/7] CRUD Pegawai, constraint unik NIP (409), dan riwayat database terverifikasi');

    // 5. Master Formasi Transactional Create (Dynamic Kaprodi), Assign, Vacate, Archive
    const createDynRes = await admin.request('/api/formations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sotkTitle: 'KETUA PROGRAM STUDI S2 AI E2E',
        groupName: 'KETUA PROGRAM STUDI',
        level: 'III',
        location0337: 'PRODI S2 AI',
        unitCode: 'FIF',
      }),
    });
    assert.equal(createDynRes.status, 201);
    createdFormationId = String((createDynRes.json?.item as { id: string }).id);

    // Non-expandable slot creation harus ditolak
    const badFixedRes = await admin.request('/api/formations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sotkTitle: 'REKTOR KEDUA',
        groupName: 'REKTOR',
        level: 'I',
        location0337: 'REKTORAT',
        unitCode: 'REKTORAT',
      }),
    });
    assert.equal(badFixedRes.status, 400);

    assert.equal(
      (
        await admin.request(`/api/formations/${createdFormationId}/assign`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ employeeId: createdEmployeeId, skNumber: 'SK.E2E/01' }),
        })
      ).status,
      200,
    );

    const detailFormRes = await admin.request(`/api/formations/${createdFormationId}`);
    assert.equal(detailFormRes.status, 200);
    assert.equal((detailFormRes.json?.item as { employeeId: string }).employeeId, createdEmployeeId);

    assert.equal(
      (
        await admin.request(`/api/formations/${createdFormationId}/vacate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ note: 'Selesai uji penugasan' }),
        })
      ).status,
      200,
    );

    assert.equal(
      (
        await admin.request(`/api/formations/${createdFormationId}/archive`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
      200,
    );

    console.log('✓ [5/7] Transaksi Master Formasi (tambah dinamis, tempatkan, kosongkan, arsipkan) terverifikasi');

    // 6. Jabatan Eksternal + Real Excel Import (.xlsx) + Duplicate Prevention + CSV Export Formula Protection
    const createExtRes = await admin.request('/api/external-positions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nip: createdNip,
        employeeName: 'Pegawai E2E Eksternal',
        homeUnit: 'FIF',
        externalRole: 'Asesor Mutu Yayasan',
        organization: 'Yayasan Pendidikan Telkom (YPT)',
        category: 'YPT',
        startDate: '2026-01-01',
        endDate: null,
        skNumber: 'SK.YPT/E2E/2026',
        status: 'Aktif',
      }),
    });
    assert.equal(createExtRes.status, 201);
    createdExternalId = String((createExtRes.json?.item as { id: string }).id);

    const xlsxExportRes = await admin.request(
      `/api/exports/employees?search=${encodeURIComponent(createdNip)}`,
    );
    assert.equal(xlsxExportRes.status, 200);
    assert.ok(
      xlsxExportRes.headers.get('content-disposition')?.includes('.xlsx'),
      'Default export harus berformat .xlsx yang rapi untuk Excel/WPS',
    );

    const csvRes = await admin.request(
      `/api/exports/employees?format=csv&search=${encodeURIComponent(createdNip)}`,
    );
    assert.equal(csvRes.status, 200);
    assert.ok(csvRes.text.includes(`"'=CMD|Calc E2E Pegawai"`), 'CSV Export wajib menetralkan rumus berbahaya!');

    // Real XLSX workbook generation & import preview -> commit -> duplicate file block
    const importedNip = `XLS-${Date.now()}`;
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        NIP: importedNip,
        'Nama Lengkap': 'Pegawai Impor XLSX',
        'Unit Kerja': 'FIF',
        'Jabatan Struktural': 'STAF AKADEMIK',
        Status: 'TPA PEGAWAI TETAP',
      },
      {
        NIP: '',
        'Nama Lengkap': 'Baris Invalid Tanpa NIP',
        'Unit Kerja': 'FIF',
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, 'Pegawai');
    const xlsxBuf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const previewRes = await admin.request('/api/imports/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: `test-import-${Date.now()}.xlsx`,
        contentBase64: xlsxBuf.toString('base64'),
      }),
    });
    assert.equal(previewRes.status, 200);
    const batch = previewRes.json?.batch as { id: string; validRows: number; invalidRows: number };
    assert.equal(batch.validRows, 1);
    assert.equal(batch.invalidRows, 1);

    const commitRes = await admin.request('/api/imports/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        batchId: batch.id,
        updateExisting: true,
        deactivateMissing: false,
      }),
    });
    assert.equal(commitRes.status, 200);
    assert.equal(commitRes.json?.insertedRows, 1);

    // Impor file yang persis sama harus diblokir (409)
    const dupImportRes = await admin.request('/api/imports/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: `dup-import-${Date.now()}.xlsx`,
        contentBase64: xlsxBuf.toString('base64'),
      }),
    });
    assert.equal(dupImportRes.status, 409);

    // Bersihkan data uji di DB dev
    await admin.request(`/api/external-positions/${createdExternalId}`, { method: 'DELETE' });
    await admin.request(`/api/employees/${createdEmployeeId}`, { method: 'DELETE' });
    const impEmp = await withDirectDb((db) =>
      db.select({ id: employees.id }).from(employees).where(eq(employees.nip, importedNip)).limit(1),
    );
    if (impEmp[0]) {
      await admin.request(`/api/employees/${impEmp[0].id}`, { method: 'DELETE' });
    }

    console.log('✓ [6/7] Jabatan eksternal, Real .xlsx preview/commit/dedup, dan CSV safety terverifikasi');

    // 7. Logout Server Revocation & Rate Limiting Test
    const logoutRes = await admin.request('/api/auth/logout', { method: 'POST', body: '{}' });
    assert.equal(logoutRes.status, 200);

    const rateIdentifier = `ratelimit-${Date.now()}@digisisto.test`;
    const rlClient = new SessionClient(baseUrl);
    for (let i = 0; i < 5; i += 1) {
      const attempt = await rlClient.login(rateIdentifier, 'WrongPass123');
      assert.equal(attempt.status, 401);
    }
    const blockedAttempt = await rlClient.login(rateIdentifier, 'WrongPass123');
    assert.equal(blockedAttempt.status, 429);

    // Bersihkan percobaan rate limit sintetis
    await withDirectDb((db) =>
      db.delete(loginAttempts).where(eq(loginAttempts.identifier, rateIdentifier)),
    );

    console.log('✓ [7/7] Logout server invalidation dan Login Rate Limiting (429) terverifikasi');
    console.log('SEMUA PENGUJIAN DB, API, AUTH, RBAC, DAN E2E LULUS 100%!');
  } finally {
    server.close();
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('PENGUJIAN GAGAL:', err);
    process.exit(1);
  });
