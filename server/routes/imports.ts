import crypto from 'node:crypto';
import { and, desc, eq, inArray } from 'drizzle-orm';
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

const MAX_EXCEL_BYTES = 10 * 1024 * 1024; // 10 MB

const previewUploadSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(3)
      .max(255)
      .regex(/\.(xlsx|xls)$/i, 'Hanya file Excel (.xlsx atau .xls) yang diperbolehkan.'),
    contentBase64: z.string().min(16, 'Konten file kosong atau tidak valid.'),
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

function normalizeHeader(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function pickCell(record: Record<string, unknown>, candidates: string[]): string {
  for (const key of Object.keys(record)) {
    const norm = normalizeHeader(key);
    if (candidates.includes(norm)) {
      const value = record[key];
      return value === null || value === undefined ? '' : String(value).trim();
    }
  }
  return '';
}

function normCompare(val: string | null | undefined): string {
  return (val || '').trim().replace(/\s+/g, ' ').toUpperCase();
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
      .limit(1);

    if (alreadyCommitted[0]) {
      throw new HttpError(
        409,
        `File Excel ini sudah pernah dikomit pada batch ${alreadyCommitted[0].batchCode}. Impor ganda diblokir.`,
        'DUPLICATE_IMPORT_FILE',
      );
    }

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
    const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
      defval: '',
      raw: false,
    });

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

    const parsedRows: ParsedExcelRow[] = rawObjects.map((raw, idx) => {
      const explicitUnit = pickCell(raw, ['UNIT', 'UNIT KERJA', 'UNIT POSISI', 'UNIT PEGAWAI', 'FAKULTAS', 'DIREKTORAT']);
      const lokasiSotk = pickCell(raw, ['LOKASI KERJA SOTK', 'LOKASI 0337']);
      const workLocation = pickCell(raw, ['LOKASI', 'LOKASI KERJA', 'LOKASI 0337']) || lokasiSotk || 'Kampus Utama';
      const level1 = pickCell(raw, ['LEVEL 1', 'LEVEL1']) || 'Rektorat';
      const level2 = pickCell(raw, ['LEVEL 2', 'LEVEL2']);
      const level3 = pickCell(raw, ['LEVEL 3', 'LEVEL3']) || '—';

      const unitCode = resolveUnitCodeFromExcelFields({
        explicitUnit,
        lokasiSotk,
        workLocation,
        level1,
        level2,
        level3,
        fallbackUnit: session.user.unitCode || 'REKTORAT',
      });

      const structuralPosition =
        pickCell(raw, ['JABATAN', 'JABATAN STRUKTURAL', 'SOTK', 'NAMA POSISI']) ||
        '—';

      return {
        rowNumber: idx + 2,
        nip: pickCell(raw, ['NIP', 'NO PEGAWAI', 'NOMOR INDUK PEGAWAI']),
        name: pickCell(raw, ['NAMA', 'NAMA LENGKAP', 'NAMA PEGAWAI']),
        unitCode,
        structuralPosition,
        functionalLevel: pickCell(raw, ['FUNGSIONAL', 'JABATAN FUNGSIONAL', 'KELP FUNGSIONAL']),
        workLocation,
        statusName:
          pickCell(raw, ['STATUS', 'STATUS PEGAWAI', 'STATUS KEPEGAWAIAN']) ||
          'TPA PEGAWAI TETAP',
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
        return {
          ...row,
          validationStatus: 'NEW' as DiffStatus,
          errorMessage: null,
          previousSummary: 'Belum terdaftar di database',
          newSummary: `${row.structuralPosition} · ${row.unitCode}`,
          changes: ['Pegawai baru'],
        };
      }

      // Bandingkan field utama untuk mendeteksi perubahan jabatan/unit/lokasi/status
      const posChanged =
        normCompare(existing.structuralPosition) !== normCompare(row.structuralPosition) ||
        normCompare(existing.unitCode) !== normCompare(row.unitCode) ||
        normCompare(existing.functionalLevel) !== normCompare(row.functionalLevel);

      const dataChanged =
        normCompare(existing.name) !== normCompare(row.name) ||
        normCompare(existing.workLocation) !== normCompare(row.workLocation) ||
        normCompare(existing.statusName) !== normCompare(row.statusName) ||
        !existing.isActive;

      const diffParts: string[] = [];
      const prevParts: string[] = [];
      const nextParts: string[] = [];

      if (normCompare(existing.structuralPosition) !== normCompare(row.structuralPosition)) {
        diffParts.push('Jabatan struktural');
        prevParts.push(existing.structuralPosition || '—');
        nextParts.push(row.structuralPosition || '—');
      }
      if (normCompare(existing.unitCode) !== normCompare(row.unitCode)) {
        diffParts.push('Unit kerja');
        prevParts.push(existing.unitCode);
        nextParts.push(row.unitCode);
      }
      if (normCompare(existing.functionalLevel) !== normCompare(row.functionalLevel)) {
        diffParts.push('Fungsional');
        prevParts.push(existing.functionalLevel || '—');
        nextParts.push(row.functionalLevel || '—');
      }
      if (normCompare(existing.workLocation) !== normCompare(row.workLocation)) {
        diffParts.push('Lokasi kerja');
        prevParts.push(existing.workLocation || '—');
        nextParts.push(row.workLocation || '—');
      }
      if (normCompare(existing.statusName) !== normCompare(row.statusName)) {
        diffParts.push('Status pegawai');
        prevParts.push(existing.statusName);
        nextParts.push(row.statusName);
      }
      if (!existing.isActive) {
        diffParts.push('Aktif kembali');
        prevParts.push('Nonaktif');
        nextParts.push('Aktif');
      }

      if (posChanged) {
        return {
          ...row,
          validationStatus: 'POSITION_CHANGED' as DiffStatus,
          errorMessage: `Berubah: ${diffParts.join(', ')}`,
          previousSummary: prevParts.join(' | '),
          newSummary: nextParts.join(' | '),
          changes: diffParts,
        };
      }

      if (dataChanged) {
        return {
          ...row,
          validationStatus: 'DATA_UPDATED' as DiffStatus,
          errorMessage: `Diperbarui: ${diffParts.join(', ')}`,
          previousSummary: prevParts.join(' | '),
          newSummary: nextParts.join(' | '),
          changes: diffParts,
        };
      }

      return {
        ...row,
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

    // Prioritaskan menampilkan baris yang berubah / baru / hilang / error di preview
    const priorityRows = [
      ...allEvaluated.filter((r) => r.validationStatus === 'NEW'),
      ...allEvaluated.filter((r) => r.validationStatus === 'POSITION_CHANGED'),
      ...allEvaluated.filter((r) => r.validationStatus === 'DATA_UPDATED'),
      ...allEvaluated.filter((r) => r.validationStatus === 'MISSING_IN_FILE'),
      ...allEvaluated.filter((r) => r.validationStatus === 'INVALID' || r.validationStatus === 'DUPLICATE'),
      ...allEvaluated.filter((r) => r.validationStatus === 'UNCHANGED'),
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
        ...summaryCounts,
      },
      previewRows: priorityRows.slice(0, 300),
      errors: allEvaluated
        .filter((r) => r.validationStatus === 'INVALID' || r.validationStatus === 'DUPLICATE')
        .slice(0, 200),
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

      const dupHash = await tx
        .select({ id: schema.importBatches.id })
        .from(schema.importBatches)
        .where(
          and(
            eq(schema.importBatches.fileHash, batch.fileHash),
            eq(schema.importBatches.status, 'COMMITTED'),
          ),
        )
        .limit(1);

      if (dupHash[0]) {
        throw new HttpError(409, 'File identik sudah pernah dikomit sebelumnya.', 'DUPLICATE_IMPORT_FILE');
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

      const getUnitId = async (code: string) => {
        if (unitCache.has(code)) return unitCache.get(code)!;
        const unit = await ensureOrganizationalUnit(tx, code);
        unitCache.set(code, unit.id);
        return unit.id;
      };

      const getStatusId = async (name: string) => {
        if (statusCache.has(name)) return statusCache.get(name)!;
        const status = await ensureEmployeeStatus(tx, name);
        statusCache.set(name, status.id);
        return status.id;
      };

      let insertedCount = 0;
      let updatedCount = 0;
      let deactivatedCount = 0;
      let skippedCount = 0;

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
          const now = new Date();
          const inactiveStatusId = await getStatusId('Nonaktif');

          const activeAssignments = await tx
            .select({
              formationId: schema.formationAssignments.formationId,
              formationCode: schema.formations.code,
              sotkTitle: schema.formations.sotkTitle,
            })
            .from(schema.formationAssignments)
            .innerJoin(
              schema.formations,
              eq(schema.formationAssignments.formationId, schema.formations.id),
            )
            .where(eq(schema.formationAssignments.employeeId, emp.id));

          for (const fa of activeAssignments) {
            await tx
              .update(schema.formationAssignments)
              .set({ employeeId: null, updatedAt: now })
              .where(eq(schema.formationAssignments.formationId, fa.formationId));

            await tx.insert(schema.positionHistory).values({
              formationId: fa.formationId,
              employeeId: emp.id,
              employeeNip: emp.nip,
              employeeName: emp.name,
              action: 'VACATE',
              previousEmployeeName: emp.name,
              note: `Dikosongkan otomatis karena pegawai tidak tercantum pada sinkronisasi ${batch.batchCode}.`,
              actorUserId: session.user.id,
            });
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
            .where(eq(schema.employees.id, emp.id));

          await tx.insert(schema.employeeHistory).values({
            employeeId: emp.id,
            changeType: 'DEACTIVATED',
            oldValue: { isActive: true, statusName: emp.statusName },
            newValue: { isActive: false, statusName: 'Nonaktif' },
            description: `Dinonaktifkan melalui sinkronisasi Excel (${batch.filename}) karena sudah tidak tercantum di data terbaru.`,
            actorUserId: session.user.id,
            actorEmail: session.user.email,
          });
          deactivatedCount += 1;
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
          const [unitId, statusId] = await Promise.all([
            getUnitId(unitCode),
            getStatusId(statusName),
          ]);
          const now = new Date();

          await tx
            .update(schema.employees)
            .set({
              name: String(data.name || emp.name).trim(),
              unitId,
              unitCode,
              structuralPosition: String(data.structuralPosition || '—').trim(),
              functionalLevel: String(data.functionalLevel || '').trim(),
              workLocation: String(data.workLocation || unitCode).trim(),
              statusId,
              statusName,
              level1: String(data.level1 || emp.level1).trim(),
              level2: String(data.level2 || unitCode).trim(),
              level3: String(data.level3 || emp.level3).trim(),
              isActive: statusName.toUpperCase() !== 'NONAKTIF',
              deletedAt: null,
              updatedAt: now,
            })
            .where(eq(schema.employees.id, emp.id));

          const prevSummary = String(data.previousSummary || '');
          const nextSummary = String(data.newSummary || '');
          const changeType =
            statusType === 'POSITION_CHANGED'
              ? normCompare(emp.unitCode) !== normCompare(unitCode)
                ? 'UNIT_CHANGED'
                : 'POSITION_CHANGED'
              : normCompare(emp.statusName) !== normCompare(statusName)
                ? 'STATUS_CHANGED'
                : 'UPDATED';

          await tx.insert(schema.employeeHistory).values({
            employeeId: emp.id,
            changeType,
            oldValue: {
              structuralPosition: emp.structuralPosition,
              unitCode: emp.unitCode,
              workLocation: emp.workLocation,
              statusName: emp.statusName,
            },
            newValue: {
              structuralPosition: String(data.structuralPosition || '—').trim(),
              unitCode,
              workLocation: String(data.workLocation || unitCode).trim(),
              statusName,
            },
            description: `Diperbarui melalui impor ${batch.filename}: ${prevSummary} → ${nextSummary}.`,
            actorUserId: session.user.id,
            actorEmail: session.user.email,
          });
          updatedCount += 1;
          continue;
        }

        if (statusType === 'NEW') {
          assertRecordUnitAllowed(session, unitCode);
          const statusName = String(data.statusName || 'TPA PEGAWAI TETAP').trim();
          const [unitId, statusId] = await Promise.all([
            getUnitId(unitCode),
            getStatusId(statusName),
          ]);

          const inserted = await tx
            .insert(schema.employees)
            .values({
              nip,
              name: String(data.name || '').trim(),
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
            })
            .returning();

          await tx.insert(schema.employeeHistory).values({
            employeeId: inserted[0]!.id,
            changeType: 'IMPORTED',
            oldValue: null,
            newValue: {
              nip,
              name: inserted[0]!.name,
              unitCode,
              structuralPosition: inserted[0]!.structuralPosition,
            },
            description: `Pegawai baru ditambahkan melalui impor ${batch.filename}.`,
            actorUserId: session.user.id,
            actorEmail: session.user.email,
          });
          insertedCount += 1;
        }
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
