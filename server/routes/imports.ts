import crypto from 'node:crypto';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { getDb, schema } from '../../db/index.js';
import {
  assertCsrfValid,
  assertPermission,
  assertRecordUnitAllowed,
  authenticateRequest,
  resolveUnitScope,
  writeAuditLog,
} from '../lib/auth.js';
import { HttpError, getClientIp, readJsonBody, sendJson } from '../lib/http.js';
import { ensureEmployeeStatus, ensureOrganizationalUnit } from '../lib/lookups.js';
import { resolveUnitCodeFromExcelFields } from '../lib/sotkUnitMapper.js';
import { formatGenderLabel, normalizeGenderCode } from '../../src/utils/gender.js';
import { formatBirthDateId, parseBirthDateToIso } from '../../src/utils/retirement.js';
import {
  IMPORT_FIELD_SPECS,
  normalizeImportHeader,
  resolveAutoColumnMapping,
  type DetectedExcelHeader,
  type ImportColumnMapping,
} from '../../src/utils/importMapping.js';

const MAX_EXCEL_BYTES = 10 * 1024 * 1024; // 10 MB

const columnMappingSchema = z
  .object({
    nip: z.string().max(120).optional(),
    name: z.string().max(120).optional(),
    gender: z.string().max(120).optional(),
    birthDate: z.string().max(120).optional(),
    structuralPosition: z.string().max(120).optional(),
    functionalLevel: z.string().max(120).optional(),
    statusName: z.string().max(120).optional(),
    explicitUnit: z.string().max(120).optional(),
    lokasiSotk: z.string().max(120).optional(),
    workLocation: z.string().max(120).optional(),
    level1: z.string().max(120).optional(),
    level2: z.string().max(120).optional(),
    level3: z.string().max(120).optional(),
  })
  .strict()
  .optional();

const previewUploadSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(3)
      .max(255)
      .regex(/\.(xlsx|xls)$/i, 'Hanya file Excel (.xlsx atau .xls) yang diperbolehkan.'),
    contentBase64: z.string().min(16, 'Konten file kosong atau tidak valid.'),
    columnMapping: columnMappingSchema,
  })
  .strict();

const commitImportSchema = z
  .object({
    batchId: z.string().uuid('ID batch impor tidak valid.'),
    updateExisting: z.boolean().default(true),
    deactivateMissing: z.boolean().default(false),
  })
  .strict();

type DiffStatus =
  | 'NEW'
  | 'POSITION_CHANGED'
  | 'DATA_UPDATED'
  | 'UNCHANGED'
  | 'MISSING_IN_FILE'
  | 'DUPLICATE'
  | 'INVALID';

interface ParsedExcelRow {
  rowNumber: number;
  nip: string;
  name: string;
  gender: string | null;
  birthDate: string | null;
  unitCode: string;
  structuralPosition: string;
  functionalLevel: string;
  workLocation: string;
  statusName: string;
  level1: string;
  level2: string;
  level3: string;
}

const rowValidationSchema = z.object({
  nip: z.string().trim().min(3, 'NIP minimal 3 karakter').max(64),
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(200),
  unitCode: z.string().trim().min(1, 'Unit kerja tidak dapat dikenali').max(64),
});

function hasValidSpreadsheetSignature(filename: string, buffer: Buffer): boolean {
  if (buffer.length < 8) return false;
  const lower = filename.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  }
  if (lower.endsWith('.xls')) {
    return buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  }
  return false;
}

function pickMappedCell(record: Record<string, unknown>, mappedHeader: string): string {
  if (!mappedHeader) return '';
  if (Object.prototype.hasOwnProperty.call(record, mappedHeader)) {
    const direct = record[mappedHeader];
    return direct === null || direct === undefined ? '' : String(direct).trim();
  }
  const normTarget = normalizeImportHeader(mappedHeader);
  for (const key of Object.keys(record)) {
    if (normalizeImportHeader(key) === normTarget) {
      const value = record[key];
      return value === null || value === undefined ? '' : String(value).trim();
    }
  }
  return '';
}

function normCompare(val: string | null | undefined): string {
  return (val || '')
    .trim()
    .replace(/,\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

const NIP_ALIASES = IMPORT_FIELD_SPECS.find((s) => s.key === 'nip')?.aliases ?? ['NIP'];
const NAME_ALIASES = IMPORT_FIELD_SPECS.find((s) => s.key === 'name')?.aliases ?? ['NAMA'];

function extractHeadersAndRows(
  worksheet: XLSX.WorkSheet,
  overrides?: ImportColumnMapping,
): {
  headerRowNumber: number;
  excelHeaders: DetectedExcelHeader[];
  rawObjects: Record<string, unknown>[];
} {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  const nipNorms = new Set([
    ...NIP_ALIASES.map(normalizeImportHeader),
    ...(overrides?.nip ? [normalizeImportHeader(overrides.nip)] : []),
  ]);
  const nameNorms = new Set([
    ...NAME_ALIASES.map(normalizeImportHeader),
    ...(overrides?.name ? [normalizeImportHeader(overrides.name)] : []),
  ]);

  let headerRowIndex = -1;
  for (let i = 0; i < Math.min(15, matrix.length); i += 1) {
    const cells = (matrix[i] || []).map((c) => normalizeImportHeader(String(c ?? '')));
    const hasNip = cells.some((h) => Boolean(h) && nipNorms.has(h));
    const hasName = cells.some((h) => Boolean(h) && nameNorms.has(h));
    if (hasNip && hasName) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex < 0) {
    headerRowIndex = 0;
    for (let i = 0; i < Math.min(15, matrix.length); i += 1) {
      const nonEmptyCount = (matrix[i] || []).filter((c) => String(c ?? '').trim().length > 0).length;
      if (nonEmptyCount >= 3) {
        headerRowIndex = i;
        break;
      }
    }
  }

  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    range: headerRowIndex,
    defval: '',
    raw: false,
  });

  const headerKeys = Object.keys(rawObjects[0] || {}).filter(
    (key) => key.trim() !== '' && !key.startsWith('__EMPTY'),
  );

  const excelHeaders: DetectedExcelHeader[] = headerKeys.map((name) => {
    let sample = '';
    for (let i = 0; i < Math.min(15, rawObjects.length); i += 1) {
      const rawVal = rawObjects[i]?.[name];
      const strVal = rawVal === null || rawVal === undefined ? '' : String(rawVal).trim();
      if (strVal) {
        sample = strVal.length > 48 ? `${strVal.slice(0, 45)}...` : strVal;
        break;
      }
    }
    return { name, sample };
  });

  return {
    headerRowNumber: headerRowIndex + 1,
    excelHeaders,
    rawObjects,
  };
}

export async function handleImportsRoute(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
): Promise<void> {
  const session = await authenticateRequest(req);
  const method = (req.method || 'GET').toUpperCase();
  const db = getDb();

  if (segments[0] === 'batches' && segments.length === 1 && method === 'GET') {
    assertPermission(session, 'employees:read');
    const batches = await db
      .select({
        id: schema.importBatches.id,
        batchCode: schema.importBatches.batchCode,
        filename: schema.importBatches.filename,
        fileSizeBytes: schema.importBatches.fileSizeBytes,
        totalRows: schema.importBatches.totalRows,
        validRows: schema.importBatches.validRows,
        insertedRows: schema.importBatches.insertedRows,
        updatedRows: schema.importBatches.updatedRows,
        failedRows: schema.importBatches.failedRows,
        status: schema.importBatches.status,
        committedAt: schema.importBatches.committedAt,
        createdAt: schema.importBatches.createdAt,
      })
      .from(schema.importBatches)
      .orderBy(desc(schema.importBatches.createdAt))
      .limit(30);

    sendJson(res, 200, { ok: true, items: batches });
    return;
  }

  if (segments[0] === 'preview' && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'import:execute');
    const payload = await readJsonBody(req, previewUploadSchema, 15 * 1024 * 1024);

    const cleanBase64 = payload.contentBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0 || buffer.length > MAX_EXCEL_BYTES) {
      throw new HttpError(
        400,
        'Ukuran file Excel tidak boleh melebihi 10 MB atau kosong.',
        'INVALID_FILE_SIZE',
      );
    }

    if (!hasValidSpreadsheetSignature(payload.filename, buffer)) {
      throw new HttpError(
        400,
        'Signature file tidak valid. Pastikan file merupakan dokumen .xlsx atau .xls asli.',
        'INVALID_FILE_SIGNATURE',
      );
    }

    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

    const alreadyCommitted = await db
      .select({ id: schema.importBatches.id, batchCode: schema.importBatches.batchCode })
      .from(schema.importBatches)
      .where(
        and(
          eq(schema.importBatches.fileHash, fileHash),
          eq(schema.importBatches.status, 'COMMITTED'),
        ),
      )
      .orderBy(desc(schema.importBatches.committedAt))
      .limit(1);

    const previousBatchCode = alreadyCommitted[0]?.batchCode ?? null;

    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: 'buffer', cellDates: false });
    } catch {
      throw new HttpError(400, 'File Excel gagal dibaca atau rusak.', 'CORRUPT_WORKBOOK');
    }

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new HttpError(400, 'Workbook Excel tidak memiliki worksheet.', 'EMPTY_WORKBOOK');
    }

    const worksheet = workbook.Sheets[firstSheetName]!;
    const { headerRowNumber, excelHeaders, rawObjects } = extractHeadersAndRows(
      worksheet,
      payload.columnMapping,
    );

    if (rawObjects.length === 0) {
      throw new HttpError(400, 'Worksheet Excel kosong (tidak ada baris data).', 'EMPTY_SHEET');
    }

    if (rawObjects.length > 5000) {
      throw new HttpError(
        400,
        'Maksimum 5.000 baris per impor file untuk menjaga integritas transaksi.',
        'TOO_MANY_ROWS',
      );
    }

    const headerNames = excelHeaders.map((h) => h.name);
    const autoDetectedMapping = resolveAutoColumnMapping(headerNames);
    const effectiveMapping = resolveAutoColumnMapping(headerNames, payload.columnMapping);

    const parsedRows: ParsedExcelRow[] = rawObjects.map((raw, idx) => {
      const explicitUnit = pickMappedCell(raw, effectiveMapping.explicitUnit);
      const lokasiSotk = pickMappedCell(raw, effectiveMapping.lokasiSotk);
      const workLocation =
        pickMappedCell(raw, effectiveMapping.workLocation) || lokasiSotk || 'Kampus Utama';
      const level1 = pickMappedCell(raw, effectiveMapping.level1) || 'Rektorat';
      const level2 = pickMappedCell(raw, effectiveMapping.level2);
      const level3 = pickMappedCell(raw, effectiveMapping.level3) || '—';

      const unitCode = resolveUnitCodeFromExcelFields({
        explicitUnit,
        lokasiSotk,
        workLocation,
        level1,
        level2,
        level3,
        fallbackUnit: session.user.unitCode || 'REKTORAT',
      });

      const rawStructuralPosition = pickMappedCell(raw, effectiveMapping.structuralPosition);
      const structuralPosition =
        rawStructuralPosition && rawStructuralPosition !== '-' && rawStructuralPosition !== '—'
          ? rawStructuralPosition
          : '';

      const birthDate = parseBirthDateToIso(pickMappedCell(raw, effectiveMapping.birthDate));
      const gender = normalizeGenderCode(pickMappedCell(raw, effectiveMapping.gender));

      return {
        rowNumber: headerRowNumber + idx + 1,
        nip: pickMappedCell(raw, effectiveMapping.nip),
        name: pickMappedCell(raw, effectiveMapping.name),
        gender,
        birthDate,
        unitCode,
        structuralPosition,
        functionalLevel: pickMappedCell(raw, effectiveMapping.functionalLevel),
        workLocation,
        statusName: pickMappedCell(raw, effectiveMapping.statusName) || 'TPA PEGAWAI TETAP',
        level1,
        level2: level2 || unitCode,
        level3,
      };
    });

    const unitScope = resolveUnitScope(session, null);
    const activeDbEmployees = await db
      .select({
        id: schema.employees.id,
        nip: schema.employees.nip,
        name: schema.employees.name,
        gender: schema.employees.gender,
        birthDate: schema.employees.birthDate,
        unitCode: schema.employees.unitCode,
        structuralPosition: schema.employees.structuralPosition,
        functionalLevel: schema.employees.functionalLevel,
        workLocation: schema.employees.workLocation,
        statusName: schema.employees.statusName,
        isActive: schema.employees.isActive,
      })
      .from(schema.employees)
      .where(unitScope ? eq(schema.employees.unitCode, unitScope) : undefined);

    const dbByNip = new Map(activeDbEmployees.map((e) => [e.nip.trim(), e]));
    const seenNipInFile = new Set<string>();

    const evaluatedRows = parsedRows.map((row) => {
      const check = rowValidationSchema.safeParse(row);
      if (!check.success) {
        return {
          ...row,
          validationStatus: 'INVALID' as DiffStatus,
          errorMessage: check.error.issues[0]?.message || 'Baris tidak valid.',
          previousSummary: null as string | null,
          newSummary: null as string | null,
          changes: [] as string[],
        };
      }

      if (session.user.role === 'operator' && session.user.unitCode) {
        if (row.unitCode !== session.user.unitCode) {
          return {
            ...row,
            validationStatus: 'INVALID' as DiffStatus,
            errorMessage: `Unit ${row.unitCode} berada di luar kewenangan Operator (${session.user.unitCode}).`,
            previousSummary: null,
            newSummary: null,
            changes: [],
          };
        }
      }

      if (seenNipInFile.has(row.nip)) {
        return {
          ...row,
          validationStatus: 'DUPLICATE' as DiffStatus,
          errorMessage: 'NIP duplikat di dalam file Excel ini.',
          previousSummary: null,
          newSummary: null,
          changes: [],
        };
      }
      seenNipInFile.add(row.nip);

      const existing = dbByNip.get(row.nip);
      if (!existing) {
        const normalizedNew = {
          ...row,
          structuralPosition: row.structuralPosition || '—',
        };
        return {
          ...normalizedNew,
          validationStatus: 'NEW' as DiffStatus,
          errorMessage: null,
          previousSummary: 'Belum terdaftar di database',
          newSummary: `${normalizedNew.structuralPosition} · ${normalizedNew.unitCode}`,
          changes: ['Pegawai baru'],
        };
      }

      // Jangan timpa jabatan struktural / fungsional / tanggal lahir / gender yang sudah ada jika sel di Excel kosong
      const effectiveRow: ParsedExcelRow = {
        ...row,
        gender: row.gender || existing.gender || null,
        birthDate: row.birthDate || existing.birthDate || null,
        structuralPosition: row.structuralPosition || existing.structuralPosition || '—',
        functionalLevel: row.functionalLevel || existing.functionalLevel || '',
      };

      // Bandingkan field utama untuk mendeteksi perubahan jabatan/unit/lokasi/status/tanggal lahir/gender
      const posChanged =
        normCompare(existing.structuralPosition) !== normCompare(effectiveRow.structuralPosition) ||
        normCompare(existing.unitCode) !== normCompare(effectiveRow.unitCode) ||
        normCompare(existing.functionalLevel) !== normCompare(effectiveRow.functionalLevel);

      const birthDateChanged = (effectiveRow.birthDate || null) !== (existing.birthDate || null);
      const genderChanged = (effectiveRow.gender || null) !== (existing.gender || null);

      const dataChanged =
        normCompare(existing.name) !== normCompare(effectiveRow.name) ||
        normCompare(existing.workLocation) !== normCompare(effectiveRow.workLocation) ||
        normCompare(existing.statusName) !== normCompare(effectiveRow.statusName) ||
        birthDateChanged ||
        genderChanged ||
        !existing.isActive;

      const diffParts: string[] = [];
      const prevParts: string[] = [];
      const nextParts: string[] = [];

      if (normCompare(existing.structuralPosition) !== normCompare(effectiveRow.structuralPosition)) {
        diffParts.push('Jabatan struktural');
        prevParts.push(existing.structuralPosition || '—');
        nextParts.push(effectiveRow.structuralPosition || '—');
      }
      if (normCompare(existing.unitCode) !== normCompare(effectiveRow.unitCode)) {
        diffParts.push('Unit kerja');
        prevParts.push(existing.unitCode);
        nextParts.push(effectiveRow.unitCode);
      }
      if (normCompare(existing.functionalLevel) !== normCompare(effectiveRow.functionalLevel)) {
        diffParts.push('Fungsional');
        prevParts.push(existing.functionalLevel || '—');
        nextParts.push(effectiveRow.functionalLevel || '—');
      }
      if (normCompare(existing.workLocation) !== normCompare(effectiveRow.workLocation)) {
        diffParts.push('Lokasi kerja');
        prevParts.push(existing.workLocation || '—');
        nextParts.push(effectiveRow.workLocation || '—');
      }
      if (normCompare(existing.statusName) !== normCompare(effectiveRow.statusName)) {
        diffParts.push('Status pegawai');
        prevParts.push(existing.statusName);
        nextParts.push(effectiveRow.statusName);
      }
      if (birthDateChanged) {
        diffParts.push('Tanggal lahir');
        prevParts.push(formatBirthDateId(existing.birthDate));
        nextParts.push(formatBirthDateId(effectiveRow.birthDate));
      }
      if (genderChanged) {
        diffParts.push('Jenis kelamin');
        prevParts.push(formatGenderLabel(existing.gender));
        nextParts.push(formatGenderLabel(effectiveRow.gender));
      }
      if (!existing.isActive) {
        diffParts.push('Aktif kembali');
        prevParts.push('Nonaktif');
        nextParts.push('Aktif');
      }

      if (posChanged) {
        return {
          ...effectiveRow,
          validationStatus: 'POSITION_CHANGED' as DiffStatus,
          errorMessage: `Berubah: ${diffParts.join(', ')}`,
          previousSummary: prevParts.join(' | '),
          newSummary: nextParts.join(' | '),
          changes: diffParts,
        };
      }

      if (dataChanged) {
        return {
          ...effectiveRow,
          validationStatus: 'DATA_UPDATED' as DiffStatus,
          errorMessage: `Diperbarui: ${diffParts.join(', ')}`,
          previousSummary: prevParts.join(' | '),
          newSummary: nextParts.join(' | '),
          changes: diffParts,
        };
      }

      return {
        ...effectiveRow,
        validationStatus: 'UNCHANGED' as DiffStatus,
        errorMessage: null,
        previousSummary: `${existing.structuralPosition} · ${existing.unitCode}`,
        newSummary: 'Tidak ada perubahan',
        changes: [],
      };
    });

    // Deteksi pegawai aktif di DB yang tidak tercantum di file Excel ini (berkurang / keluar)
    const missingFromFile = activeDbEmployees
      .filter((emp) => emp.isActive && !seenNipInFile.has(emp.nip.trim()))
      .map((emp) => ({
        rowNumber: 0,
        nip: emp.nip,
        name: emp.name,
        gender: emp.gender || null,
        birthDate: emp.birthDate || null,
        unitCode: emp.unitCode,
        structuralPosition: emp.structuralPosition,
        functionalLevel: emp.functionalLevel,
        workLocation: emp.workLocation,
        statusName: emp.statusName,
        level1: 'Rektorat',
        level2: emp.unitCode,
        level3: '—',
        validationStatus: 'MISSING_IN_FILE' as DiffStatus,
        errorMessage: 'Pegawai aktif di database ini tidak ditemukan pada file Excel yang diunggah.',
        previousSummary: `${emp.structuralPosition} · ${emp.unitCode}`,
        newSummary: 'Tidak tercantum di file baru',
        changes: ['Tidak ditemukan di file'],
      }));

    const allEvaluated = [...evaluatedRows, ...missingFromFile];

    const summaryCounts = {
      totalFileRows: parsedRows.length,
      newCount: evaluatedRows.filter((r) => r.validationStatus === 'NEW').length,
      positionChangedCount: evaluatedRows.filter((r) => r.validationStatus === 'POSITION_CHANGED').length,
      dataUpdatedCount: evaluatedRows.filter((r) => r.validationStatus === 'DATA_UPDATED').length,
      unchangedCount: evaluatedRows.filter((r) => r.validationStatus === 'UNCHANGED').length,
      missingCount: missingFromFile.length,
      duplicateCount: evaluatedRows.filter((r) => r.validationStatus === 'DUPLICATE').length,
      invalidCount: evaluatedRows.filter((r) => r.validationStatus === 'INVALID').length,
    };

    const batchCode = `IMP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString(36).toUpperCase()}`;

    const batch = await db.transaction(async (tx) => {
      const insertedBatch = await tx
        .insert(schema.importBatches)
        .values({
          batchCode,
          filename: payload.filename,
          fileHash,
          fileSizeBytes: buffer.length,
          totalRows: summaryCounts.totalFileRows,
          validRows:
            summaryCounts.newCount +
            summaryCounts.positionChangedCount +
            summaryCounts.dataUpdatedCount,
          failedRows: summaryCounts.invalidCount + summaryCounts.duplicateCount,
          status: 'PREVIEW',
          uploadedByUserId: session.user.id,
        })
        .returning();

      const createdBatch = insertedBatch[0]!;
      // Insert records in chunks of 500 to keep parameter count comfortable in Postgres
      for (let i = 0; i < allEvaluated.length; i += 500) {
        const chunk = allEvaluated.slice(i, i + 500);
        await tx.insert(schema.importRecords).values(
          chunk.map((item) => ({
            batchId: createdBatch.id,
            rowNumber: item.rowNumber,
            nip: item.nip || null,
            rawPayload: {
              nip: item.nip,
              name: item.name,
              gender: item.gender || null,
              birthDate: item.birthDate || null,
              unitCode: item.unitCode,
              structuralPosition: item.structuralPosition,
              functionalLevel: item.functionalLevel,
              workLocation: item.workLocation,
              statusName: item.statusName,
              level1: item.level1,
              level2: item.level2,
              level3: item.level3,
              previousSummary: item.previousSummary,
              newSummary: item.newSummary,
              changes: item.changes,
            },
            validationStatus: item.validationStatus,
            errorMessage: item.errorMessage,
          })),
        );
      }

      return createdBatch;
    });

    // Sertakan sampel lengkap per kategori agar setiap tab filter di Preview selalu terisi
    const missingRows = allEvaluated.filter((r) => r.validationStatus === 'MISSING_IN_FILE');
    const errorRows = allEvaluated.filter(
      (r) => r.validationStatus === 'INVALID' || r.validationStatus === 'DUPLICATE',
    );
    const posChangedRows = allEvaluated
      .filter((r) => r.validationStatus === 'POSITION_CHANGED')
      .slice(0, 600);
    const dataUpdatedRows = allEvaluated
      .filter((r) => r.validationStatus === 'DATA_UPDATED')
      .slice(0, 500);
    const newRows = allEvaluated.filter((r) => r.validationStatus === 'NEW').slice(0, 500);
    const unchangedRows = allEvaluated
      .filter((r) => r.validationStatus === 'UNCHANGED')
      .slice(0, 300);

    const balancedPreviewRows = [
      ...missingRows,
      ...errorRows,
      ...posChangedRows,
      ...dataUpdatedRows,
      ...newRows,
      ...unchangedRows,
    ];

    sendJson(res, 200, {
      ok: true,
      batch: {
        id: batch.id,
        batchCode: batch.batchCode,
        filename: batch.filename,
        totalRows: summaryCounts.totalFileRows,
        validRows: summaryCounts.newCount,
        duplicateRows: summaryCounts.duplicateCount,
        invalidRows: summaryCounts.invalidCount,
        previousBatchCode,
        ...summaryCounts,
      },
      previewRows: balancedPreviewRows,
      errors: errorRows.slice(0, 200),
      excelHeaders,
      columnMapping: effectiveMapping,
      autoDetectedMapping,
    });
    return;
  }

  if (segments[0] === 'commit' && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'import:execute');
    const payload = await readJsonBody(req, commitImportSchema);

    const result = await db.transaction(async (tx) => {
      const batchRows = await tx
        .select()
        .from(schema.importBatches)
        .where(eq(schema.importBatches.id, payload.batchId))
        .limit(1);

      const batch = batchRows[0];
      if (!batch) {
        throw new HttpError(404, 'Batch impor tidak ditemukan.', 'BATCH_NOT_FOUND');
      }
      if (batch.status !== 'PREVIEW') {
        throw new HttpError(
          409,
          'Batch impor ini sudah diproses sebelumnya dan tidak dapat dijalankan ulang.',
          'BATCH_ALREADY_PROCESSED',
        );
      }

      const records = await tx
        .select()
        .from(schema.importRecords)
        .where(eq(schema.importRecords.batchId, batch.id))
        .orderBy(schema.importRecords.id);

      const candidateNips = Array.from(
        new Set(records.map((r) => r.nip?.trim()).filter((n): n is string => Boolean(n))),
      );

      const existingRows =
        candidateNips.length > 0
          ? await tx
              .select()
              .from(schema.employees)
              .where(inArray(schema.employees.nip, candidateNips))
          : [];
      const existingByNip = new Map(existingRows.map((e) => [e.nip, e]));

      const unitCache = new Map<string, number>();
      const statusCache = new Map<string, number>();

      const uniqueUnits = new Set<string>();
      const uniqueStatuses = new Set<string>();
      for (const rec of records) {
        const st = rec.validationStatus as DiffStatus;
        if (st === 'INVALID' || st === 'DUPLICATE' || st === 'UNCHANGED') continue;
        const d = rec.rawPayload as Record<string, unknown>;
        const u = String(d.unitCode || '').trim().toUpperCase();
        const s = String(d.statusName || 'TPA PEGAWAI TETAP').trim();
        if (u) uniqueUnits.add(u);
        if (s) uniqueStatuses.add(s);
      }
      if (payload.deactivateMissing) {
        uniqueStatuses.add('Nonaktif');
      }

      for (const uCode of uniqueUnits) {
        const unit = await ensureOrganizationalUnit(tx, uCode);
        unitCache.set(uCode, unit.id);
      }
      for (const sName of uniqueStatuses) {
        const status = await ensureEmployeeStatus(tx, sName);
        statusCache.set(sName, status.id);
      }

      let insertedCount = 0;
      let updatedCount = 0;
      let deactivatedCount = 0;
      let skippedCount = 0;

      interface PendingUpdateRow {
        id: string;
        name: string;
        gender: string | null;
        birthDate: string | null;
        unitId: number;
        unitCode: string;
        structuralPosition: string;
        functionalLevel: string;
        workLocation: string;
        statusId: number;
        statusName: string;
        level1: string;
        level2: string;
        level3: string;
        isActive: boolean;
      }

      const pendingUpdates: PendingUpdateRow[] = [];
      const pendingNewEmployees: Array<typeof schema.employees.$inferInsert> = [];
      const pendingMissingEmps: Array<typeof existingRows[number]> = [];
      const historyPayloads: Array<typeof schema.employeeHistory.$inferInsert> = [];

      for (const rec of records) {
        const statusType = rec.validationStatus as DiffStatus;
        const data = rec.rawPayload as Record<string, unknown>;
        const nip = String(data.nip || '').trim();
        const unitCode = String(data.unitCode || '').trim().toUpperCase();

        if (statusType === 'INVALID' || statusType === 'DUPLICATE' || statusType === 'UNCHANGED') {
          skippedCount += 1;
          continue;
        }

        if (statusType === 'MISSING_IN_FILE') {
          if (!payload.deactivateMissing) {
            skippedCount += 1;
            continue;
          }
          const emp = existingByNip.get(nip);
          if (!emp || !emp.isActive) {
            skippedCount += 1;
            continue;
          }
          assertRecordUnitAllowed(session, emp.unitCode);
          pendingMissingEmps.push(emp);
          continue;
        }

        if (statusType === 'POSITION_CHANGED' || statusType === 'DATA_UPDATED') {
          if (!payload.updateExisting) {
            skippedCount += 1;
            continue;
          }
          const emp = existingByNip.get(nip);
          if (!emp) {
            skippedCount += 1;
            continue;
          }
          assertRecordUnitAllowed(session, unitCode);
          const statusName = String(data.statusName || 'TPA PEGAWAI TETAP').trim();
          const unitId = unitCache.get(unitCode)!;
          const statusId = statusCache.get(statusName)!;
          const nextStructuralPosition = String(
            data.structuralPosition || emp.structuralPosition || '—',
          ).trim();
          const nextWorkLocation = String(data.workLocation || unitCode).trim();
          const nextBirthDate = parseBirthDateToIso(data.birthDate as string | null | undefined) ?? emp.birthDate ?? null;
          const nextGender =
            normalizeGenderCode(data.gender as string | null | undefined) ?? emp.gender ?? null;

          pendingUpdates.push({
            id: emp.id,
            name: String(data.name || emp.name).trim(),
            gender: nextGender,
            birthDate: nextBirthDate,
            unitId,
            unitCode,
            structuralPosition: nextStructuralPosition,
            functionalLevel: String(data.functionalLevel || '').trim(),
            workLocation: nextWorkLocation,
            statusId,
            statusName,
            level1: String(data.level1 || emp.level1).trim(),
            level2: String(data.level2 || unitCode).trim(),
            level3: String(data.level3 || emp.level3).trim(),
            isActive: statusName.toUpperCase() !== 'NONAKTIF',
          });

          const prevSummary = String(data.previousSummary || '');
          const nextSummary = String(data.newSummary || '');
          const fieldLabels = Array.isArray(data.changes)
            ? data.changes.map((c) => String(c || '').trim()).filter(Boolean)
            : [];
          const prevItems = prevSummary.split(/\s*\|\s*/);
          const nextItems = nextSummary.split(/\s*\|\s*/);
          const detailedChanges =
            fieldLabels.length > 0 && fieldLabels.length === prevItems.length && fieldLabels.length === nextItems.length
              ? fieldLabels.map((label, idx) => `${label}: ${prevItems[idx] || '—'} → ${nextItems[idx] || '—'}`).join('; ')
              : `${prevSummary} → ${nextSummary}`;

          const changeType =
            statusType === 'POSITION_CHANGED'
              ? normCompare(emp.unitCode) !== normCompare(unitCode)
                ? 'UNIT_CHANGED'
                : 'POSITION_CHANGED'
              : normCompare(emp.statusName) !== normCompare(statusName)
                ? 'STATUS_CHANGED'
                : 'UPDATED';

          historyPayloads.push({
            employeeId: emp.id,
            changeType,
            oldValue: {
              structuralPosition: emp.structuralPosition,
              unitCode: emp.unitCode,
              functionalLevel: emp.functionalLevel,
              workLocation: emp.workLocation,
              statusName: emp.statusName,
              gender: emp.gender,
              birthDate: emp.birthDate,
            },
            newValue: {
              structuralPosition: nextStructuralPosition,
              unitCode,
              functionalLevel: String(data.functionalLevel || '').trim(),
              workLocation: nextWorkLocation,
              statusName,
              gender: nextGender,
              birthDate: nextBirthDate,
            },
            description: `Diperbarui melalui impor ${batch.filename}: ${detailedChanges}.`,
            actorUserId: session.user.id,
            actorEmail: session.user.email,
          });
          updatedCount += 1;
          continue;
        }

        if (statusType === 'NEW') {
          assertRecordUnitAllowed(session, unitCode);
          const statusName = String(data.statusName || 'TPA PEGAWAI TETAP').trim();
          const unitId = unitCache.get(unitCode)!;
          const statusId = statusCache.get(statusName)!;

          pendingNewEmployees.push({
            nip,
            name: String(data.name || '').trim(),
            gender: normalizeGenderCode(data.gender as string | null | undefined),
            birthDate: parseBirthDateToIso(data.birthDate as string | null | undefined),
            unitId,
            unitCode,
            structuralPosition: String(data.structuralPosition || '—').trim(),
            functionalLevel: String(data.functionalLevel || '').trim(),
            workLocation: String(data.workLocation || unitCode).trim(),
            statusId,
            statusName,
            level1: String(data.level1 || 'Rektorat').trim(),
            level2: String(data.level2 || unitCode).trim(),
            level3: String(data.level3 || '—').trim(),
            isActive: statusName.toUpperCase() !== 'NONAKTIF',
          });
        }
      }

      // 1. Proses pegawai yang dinonaktifkan (MISSING_IN_FILE) secara bulk
      if (pendingMissingEmps.length > 0) {
        const now = new Date();
        const inactiveStatusId = statusCache.get('Nonaktif')!;
        const missingIds = pendingMissingEmps.map((e) => e.id);

        const activeAssignments = await tx
          .select({
            formationId: schema.formationAssignments.formationId,
            employeeId: schema.formationAssignments.employeeId,
          })
          .from(schema.formationAssignments)
          .where(inArray(schema.formationAssignments.employeeId, missingIds));

        if (activeAssignments.length > 0) {
          const empLookup = new Map(pendingMissingEmps.map((e) => [e.id, e]));
          const formationIds = activeAssignments.map((a) => a.formationId);
          await tx
            .update(schema.formationAssignments)
            .set({ employeeId: null, updatedAt: now })
            .where(inArray(schema.formationAssignments.formationId, formationIds));

          await tx.insert(schema.positionHistory).values(
            activeAssignments.map((a) => {
              const owner = a.employeeId ? empLookup.get(a.employeeId) : undefined;
              return {
                formationId: a.formationId,
                employeeId: owner?.id ?? null,
                employeeNip: owner?.nip ?? null,
                employeeName: owner?.name ?? null,
                action: 'VACATE',
                previousEmployeeName: owner?.name ?? null,
                note: `Dikosongkan otomatis karena pegawai tidak tercantum pada sinkronisasi ${batch.batchCode}.`,
                actorUserId: session.user.id,
              };
            }),
          );
        }

        await tx
          .update(schema.employees)
          .set({
            isActive: false,
            deletedAt: now,
            statusId: inactiveStatusId,
            statusName: 'Nonaktif',
            updatedAt: now,
          })
          .where(inArray(schema.employees.id, missingIds));

        for (const emp of pendingMissingEmps) {
          historyPayloads.push({
            employeeId: emp.id,
            changeType: 'DEACTIVATED',
            oldValue: { isActive: true, statusName: emp.statusName },
            newValue: { isActive: false, statusName: 'Nonaktif' },
            description: `Dinonaktifkan melalui sinkronisasi Excel (${batch.filename}) karena sudah tidak tercantum di data terbaru.`,
            actorUserId: session.user.id,
            actorEmail: session.user.email,
          });
        }
        deactivatedCount = pendingMissingEmps.length;
      }

      // 2. Bulk UPDATE pegawai yang berubah dalam chunk 150 baris per kueri SQL
      for (let i = 0; i < pendingUpdates.length; i += 150) {
        const chunk = pendingUpdates.slice(i, i + 150);
        const valueTuples = chunk.map(
          (u) =>
            sql`(${u.id}::uuid, ${u.name}::text, ${u.gender}::text, ${u.birthDate}::date, ${u.unitId}::int, ${u.unitCode}::text, ${u.structuralPosition}::text, ${u.functionalLevel}::text, ${u.workLocation}::text, ${u.statusId}::int, ${u.statusName}::text, ${u.level1}::text, ${u.level2}::text, ${u.level3}::text, ${u.isActive}::boolean)`,
        );
        await tx.execute(sql`
          UPDATE employees AS e
          SET
            name = v.name,
            gender = v.gender,
            birth_date = v.birth_date,
            unit_id = v.unit_id,
            unit_code = v.unit_code,
            structural_position = v.structural_position,
            functional_level = v.functional_level,
            work_location = v.work_location,
            status_id = v.status_id,
            status_name = v.status_name,
            level_1 = v.level_1,
            level_2 = v.level_2,
            level_3 = v.level_3,
            is_active = v.is_active,
            deleted_at = NULL,
            updated_at = NOW()
          FROM (VALUES ${sql.join(valueTuples, sql`, `)}) AS v(
            id, name, gender, birth_date, unit_id, unit_code, structural_position, functional_level, work_location,
            status_id, status_name, level_1, level_2, level_3, is_active
          )
          WHERE e.id = v.id
        `);
      }

      // 3. Bulk INSERT pegawai baru dalam chunk 300 baris per kueri SQL
      for (let i = 0; i < pendingNewEmployees.length; i += 300) {
        const chunk = pendingNewEmployees.slice(i, i + 300);
        const insertedChunk = await tx
          .insert(schema.employees)
          .values(chunk)
          .returning({
            id: schema.employees.id,
            nip: schema.employees.nip,
            name: schema.employees.name,
            unitCode: schema.employees.unitCode,
            structuralPosition: schema.employees.structuralPosition,
          });

        for (const emp of insertedChunk) {
          historyPayloads.push({
            employeeId: emp.id,
            changeType: 'IMPORTED',
            oldValue: null,
            newValue: {
              nip: emp.nip,
              name: emp.name,
              unitCode: emp.unitCode,
              structuralPosition: emp.structuralPosition,
            },
            description: `Pegawai baru ditambahkan melalui impor ${batch.filename}.`,
            actorUserId: session.user.id,
            actorEmail: session.user.email,
          });
        }
        insertedCount += insertedChunk.length;
      }

      // 4. Bulk INSERT seluruh riwayat perubahan dalam chunk 400 baris
      for (let i = 0; i < historyPayloads.length; i += 400) {
        const chunk = historyPayloads.slice(i, i + 400);
        await tx.insert(schema.employeeHistory).values(chunk);
      }

      const now = new Date();
      await tx
        .update(schema.importBatches)
        .set({
          insertedRows: insertedCount,
          updatedRows: updatedCount + deactivatedCount,
          failedRows: batch.failedRows,
          status: 'COMMITTED',
          committedAt: now,
        })
        .where(eq(schema.importBatches.id, batch.id));

      return {
        batchId: batch.id,
        batchCode: batch.batchCode,
        insertedRows: insertedCount,
        updatedRows: updatedCount,
        deactivatedRows: deactivatedCount,
        skippedRows: skippedCount,
      };
    });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'EXCEL_IMPORT_COMMITTED',
      resourceType: 'import_batch',
      resourceId: result.batchId,
      ipAddress: getClientIp(req),
      metadata: result,
    });

    sendJson(res, 200, { ok: true, ...result });
    return;
  }

  throw new HttpError(404, 'Endpoint impor Excel tidak ditemukan.', 'NOT_FOUND');
}
