import { and, asc, eq, gt, ilike, isNotNull, isNull, or } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getDb, schema } from '../../db/index.js';
import {
  assertPermission,
  authenticateRequest,
  resolveUnitScope,
  writeAuditLog,
} from '../lib/auth.js';
import { buildCsvDocument } from '../lib/csv.js';
import { buildXlsxBuffer } from '../lib/exportWorkbook.js';
import {
  HttpError,
  getClientIp,
  sendBinaryDownload,
  sendTextDownload,
} from '../lib/http.js';
import {
  calculateRetirementSummary,
  matchesRetirementFilter,
  normalizeRetirementFilter,
} from '../../src/utils/retirement.js';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function sendFormattedExport(
  res: ServerResponse,
  format: string,
  baseName: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<unknown>>,
) {
  if (format === 'csv') {
    const csv = buildCsvDocument(headers, rows);
    sendTextDownload(res, `${baseName}.csv`, 'text/csv; charset=utf-8', csv);
    return;
  }

  const xlsxBuffer = buildXlsxBuffer(sheetName, headers, rows);
  sendBinaryDownload(res, `${baseName}.xlsx`, XLSX_MIME, xlsxBuffer);
}

export async function handleExportsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
  url: URL,
): Promise<void> {
  const session = await authenticateRequest(req);
  assertPermission(session, 'reports:export');

  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    throw new HttpError(405, 'Metode ekspor hanya mendukung GET.', 'METHOD_NOT_ALLOWED');
  }

  const target = segments[0] || 'employees';
  const format = (url.searchParams.get('format') || 'xlsx').trim().toLowerCase();
  const unitScope = resolveUnitScope(session, url.searchParams.get('unit'));
  const statusFilter = (url.searchParams.get('status') || '').trim();
  const categoryFilter = (url.searchParams.get('category') || '').trim();
  const search = (url.searchParams.get('search') || '').trim();
  const retirementFilter = normalizeRetirementFilter(url.searchParams.get('retirement'));
  const db = getDb();

  const dateStamp = new Date().toISOString().slice(0, 10);

  if (target === 'employees') {
    const conditions = [eq(schema.employees.isActive, true)];
    if (unitScope) conditions.push(eq(schema.employees.unitCode, unitScope));
    if (statusFilter && statusFilter !== 'all') {
      conditions.push(eq(schema.employees.statusName, statusFilter));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(ilike(schema.employees.nip, pattern), ilike(schema.employees.name, pattern))!,
      );
    }

    const rawRows = await db
      .select()
      .from(schema.employees)
      .where(and(...conditions))
      .orderBy(asc(schema.employees.name));

    const rows =
      retirementFilter === 'all'
        ? rawRows
        : rawRows.filter((r) =>
            matchesRetirementFilter(
              calculateRetirementSummary({
                birthDate: r.birthDate,
                statusName: r.statusName,
                functionalLevel: r.functionalLevel,
              }),
              retirementFilter,
            ),
          );

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: format === 'csv' ? 'EXPORT_EMPLOYEES_CSV' : 'EXPORT_EMPLOYEES_XLSX',
      resourceType: 'export',
      ipAddress: getClientIp(req),
      metadata: { rowCount: rows.length, unitScope: unitScope || 'all' },
    });

    sendFormattedExport(
      res,
      format,
      `digisisto-pegawai-${dateStamp}`,
      'Data Pegawai',
      [
        'No',
        'NIP',
        'Nama Lengkap',
        'L/P',
        'Jabatan Struktural',
        'Unit Kerja',
        'Fungsional',
        'Lokasi Kerja',
        'Status Pegawai',
        'Usia',
        'Sisa Masa Purna',
      ],
      rows.map((r, index) => {
        const retirement = calculateRetirementSummary({
          birthDate: r.birthDate,
          statusName: r.statusName,
          functionalLevel: r.functionalLevel,
        });
        return [
          index + 1,
          r.nip,
          r.name,
          r.gender || '—',
          r.structuralPosition,
          r.unitCode,
          r.functionalLevel || '—',
          r.workLocation,
          r.statusName,
          retirement.ageLabel,
          retirement.remainingLabel,
        ];
      }),
    );
    return;
  }

  if (target === 'formations') {
    const occupancy = (url.searchParams.get('occupancy') || 'all').trim();
    const levelFilter = (url.searchParams.get('level') || '').trim();
    const groupFilter = (url.searchParams.get('group') || '').trim();

    const conditions = [eq(schema.formations.isArchived, false)];
    if (unitScope) conditions.push(eq(schema.formations.unitCode, unitScope));
    if (levelFilter && levelFilter !== 'all') conditions.push(eq(schema.formations.level, levelFilter));
    if (groupFilter && groupFilter !== 'all') conditions.push(eq(schema.formations.groupName, groupFilter));
    if (statusFilter && statusFilter !== 'all') conditions.push(eq(schema.employees.statusName, statusFilter));
    if (occupancy === 'filled') conditions.push(isNotNull(schema.formationAssignments.employeeId));
    if (occupancy === 'vacant') {
      conditions.push(isNull(schema.formationAssignments.employeeId), gt(schema.formations.quota, 0));
    }

    const rawRows = await db
      .select({
        code: schema.formations.code,
        sotkTitle: schema.formations.sotkTitle,
        groupName: schema.formations.groupName,
        level: schema.formations.level,
        location0337: schema.formations.location0337,
        unitCode: schema.formations.unitCode,
        quota: schema.formations.quota,
        nip: schema.employees.nip,
        employeeName: schema.employees.name,
        employeeBirthDate: schema.employees.birthDate,
        functionalLevel: schema.employees.functionalLevel,
        statusName: schema.employees.statusName,
      })
      .from(schema.formations)
      .leftJoin(
        schema.formationAssignments,
        eq(schema.formations.id, schema.formationAssignments.formationId),
      )
      .leftJoin(schema.employees, eq(schema.formationAssignments.employeeId, schema.employees.id))
      .where(and(...conditions))
      .orderBy(asc(schema.formations.code));

    const rows =
      retirementFilter === 'all'
        ? rawRows
        : rawRows.filter(
            (r) =>
              Boolean(r.employeeName) &&
              matchesRetirementFilter(
                calculateRetirementSummary({
                  birthDate: r.employeeBirthDate,
                  statusName: r.statusName,
                  functionalLevel: r.functionalLevel,
                }),
                retirementFilter,
              ),
          );

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: format === 'csv' ? 'EXPORT_FORMATIONS_CSV' : 'EXPORT_FORMATIONS_XLSX',
      resourceType: 'export',
      ipAddress: getClientIp(req),
      metadata: { rowCount: rows.length, unitScope: unitScope || 'all' },
    });

    sendFormattedExport(
      res,
      format,
      `digisisto-formasi-${dateStamp}`,
      'Master Formasi',
      [
        'No',
        'Kode SOTK',
        'Posisi SOTK',
        'Kelompok',
        'Level',
        'Lokasi 0337',
        'Unit Posisi',
        'Kuota',
        'NIP Pemangku',
        'Nama Pemangku',
        'Fungsional',
        'Status',
        'Usia',
        'Sisa Masa Purna',
      ],
      rows.map((r, index) => {
        const retirement = r.employeeName
          ? calculateRetirementSummary({
              birthDate: r.employeeBirthDate,
              statusName: r.statusName,
              functionalLevel: r.functionalLevel,
            })
          : null;
        return [
          index + 1,
          r.code,
          r.sotkTitle,
          r.groupName,
          r.level,
          r.location0337,
          r.unitCode,
          r.quota,
          r.nip || '—',
          r.employeeName || 'KOSONG',
          r.functionalLevel || '—',
          r.statusName || (r.quota === 0 ? 'FORMASI 0' : 'KOSONG'),
          retirement ? retirement.ageLabel : '—',
          retirement ? retirement.remainingLabel : '—',
        ];
      }),
    );
    return;
  }

  if (target === 'external-positions') {
    const conditions = [];
    if (unitScope) conditions.push(eq(schema.externalAssignments.homeUnit, unitScope));
    if (categoryFilter && categoryFilter !== 'all') {
      conditions.push(eq(schema.externalAssignments.category, categoryFilter));
    }
    if (statusFilter && statusFilter !== 'all') {
      conditions.push(eq(schema.externalAssignments.status, statusFilter));
    }

    const rows = await db
      .select()
      .from(schema.externalAssignments)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(schema.externalAssignments.employeeName));

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: format === 'csv' ? 'EXPORT_EXTERNAL_CSV' : 'EXPORT_EXTERNAL_XLSX',
      resourceType: 'export',
      ipAddress: getClientIp(req),
      metadata: { rowCount: rows.length },
    });

    sendFormattedExport(
      res,
      format,
      `digisisto-jabatan-eksternal-${dateStamp}`,
      'Jabatan Eksternal',
      [
        'No',
        'Kode',
        'NIP',
        'Nama Pegawai',
        'Unit Asal',
        'Jabatan Eksternal',
        'Instansi',
        'Kategori',
        'Mulai',
        'Selesai',
        'Nomor SK',
        'Status',
      ],
      rows.map((r, index) => [
        index + 1,
        r.code,
        r.employeeNip,
        r.employeeName,
        r.homeUnit,
        r.externalRole,
        r.organization,
        r.category,
        r.startDate,
        r.endDate || 'Aktif Berjalan',
        r.skNumber,
        r.status,
      ]),
    );
    return;
  }

  if (target === 'summary') {
    const conditions = [eq(schema.formations.isArchived, false), gt(schema.formations.quota, 0)];
    if (unitScope) conditions.push(eq(schema.formations.unitCode, unitScope));

    const rows = await db
      .select({
        unitCode: schema.formations.unitCode,
        employeeId: schema.formationAssignments.employeeId,
      })
      .from(schema.formations)
      .leftJoin(
        schema.formationAssignments,
        eq(schema.formations.id, schema.formationAssignments.formationId),
      )
      .where(and(...conditions));

    const map = new Map<string, { unit: string; total: number; filled: number; vacant: number }>();
    for (const r of rows) {
      const cur = map.get(r.unitCode) || { unit: r.unitCode, total: 0, filled: 0, vacant: 0 };
      cur.total += 1;
      if (r.employeeId) cur.filled += 1;
      else cur.vacant += 1;
      map.set(r.unitCode, cur);
    }

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: format === 'csv' ? 'EXPORT_SUMMARY_CSV' : 'EXPORT_SUMMARY_XLSX',
      resourceType: 'export',
      ipAddress: getClientIp(req),
      metadata: { unitCount: map.size },
    });

    sendFormattedExport(
      res,
      format,
      `digisisto-laporan-${dateStamp}`,
      'Laporan Unit Kerja',
      [
        'No',
        'Unit Kerja',
        'Total Formasi Aktif',
        'Formasi Terisi',
        'Formasi Kosong',
        'Keterisian (%)',
      ],
      Array.from(map.values())
        .sort((a, b) => a.unit.localeCompare(b.unit))
        .map((row, index) => [
          index + 1,
          row.unit,
          row.total,
          row.filled,
          row.vacant,
          row.total > 0 ? `${Math.round((row.filled / row.total) * 100)}%` : '0%',
        ]),
    );
    return;
  }

  throw new HttpError(404, 'Target ekspor laporan tidak ditemukan.', 'NOT_FOUND');
}
