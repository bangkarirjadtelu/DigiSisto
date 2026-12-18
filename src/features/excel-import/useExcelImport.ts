import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiRequest } from '@/services/api';
import type { ImportLog } from '@/types/workforce';
import type {
  DetectedExcelHeader,
  ImportColumnMapping,
  ImportMappingFieldKey,
} from '@/utils/importMapping';

export type ImportDiffStatus =
  | 'NEW'
  | 'POSITION_CHANGED'
  | 'DATA_UPDATED'
  | 'UNCHANGED'
  | 'MISSING_IN_FILE'
  | 'DUPLICATE'
  | 'INVALID';

export interface ImportPreviewRow {
  rowNumber: number;
  nip: string;
  name: string;
  unitCode: string;
  structuralPosition: string;
  functionalLevel: string;
  workLocation: string;
  statusName: string;
  validationStatus: ImportDiffStatus;
  errorMessage: string | null;
  previousSummary?: string | null;
  newSummary?: string | null;
  changes?: string[];
}

export interface ImportPreviewState {
  batch: {
    id: string;
    batchCode: string;
    filename: string;
    totalRows: number;
    validRows: number;
    duplicateRows: number;
    invalidRows: number;
    previousBatchCode?: string | null;
    totalFileRows?: number;
    newCount?: number;
    positionChangedCount?: number;
    dataUpdatedCount?: number;
    unchangedCount?: number;
    missingCount?: number;
    duplicateCount?: number;
    invalidCount?: number;
  };
  previewRows: ImportPreviewRow[];
  errors: ImportPreviewRow[];
  excelHeaders: DetectedExcelHeader[];
  columnMapping: Record<ImportMappingFieldKey, string>;
  autoDetectedMapping: Record<ImportMappingFieldKey, string>;
}

interface BatchListResponse {
  ok: boolean;
  items: Array<{
    id: string;
    batchCode: string;
    filename: string;
    totalRows: number;
    insertedRows: number;
    updatedRows: number;
    failedRows: number;
    status: string;
    committedAt: string | null;
    createdAt: string;
  }>;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () =>
      reject(
        new Error(
          'Gagal membaca file Excel dari perangkat (pastikan file tidak sedang dibuka/terkunci di Excel, lalu pilih ulang file).',
        ),
      );
    reader.readAsDataURL(file);
  });
}

export function useExcelImport(
  notify: (message: string) => void,
  onCommitted?: () => void,
  enabled = true,
) {
  const [preview, setPreview] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [changeType, setChangeType] = useState('ALL');
  const [updateExisting, setUpdateExisting] = useState(true);
  const [deactivateMissing, setDeactivateMissing] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [importError, setImportError] = useState('');
  const [previewData, setPreviewData] = useState<ImportPreviewState | null>(null);
  const [logs, setLogs] = useState<ImportLog[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadBatches = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await apiRequest<BatchListResponse>('/api/imports/batches');
      setLogs(
        res.items.map((item) => ({
          id: item.id,
          batchCode: item.batchCode,
          name: item.filename,
          date: new Date(item.committedAt || item.createdAt).toLocaleString('id-ID'),
          status: item.status,
          totalRows: item.totalRows,
          insertedRows: item.insertedRows,
          updatedRows: item.updatedRows,
          failedRows: item.failedRows,
        })),
      );
    } catch {
      // Abaikan jika sesi belum tersedia
    }
  }, [enabled]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const clearFile = () => {
    setFile(null);
    setImportError('');
    setPreviewData(null);
    if (fileRef.current) {
      fileRef.current.value = '';
    }
  };

  const acceptFile = (f?: File) => {
    if (!f) return;
    setImportError('');
    if (!/\.xlsx?$/i.test(f.name)) {
      const msg = 'Pilih file Excel berformat .xlsx atau .xls.';
      setImportError(msg);
      notify(msg);
      if (fileRef.current) {
        fileRef.current.value = '';
      }
      return;
    }
    if (f.size > 10 * 1024 * 1024) {
      const msg = 'Ukuran file melebihi batas maksimum 10 MB.';
      setImportError(msg);
      notify(msg);
      return;
    }
    setFile(f);
  };

  const requestPreview = async (columnMapping?: ImportColumnMapping) => {
    if (!file || parsing) return;
    setParsing(true);
    setImportError('');
    try {
      const contentBase64 = await fileToBase64(file);
      const res = await apiRequest<{ ok: boolean } & ImportPreviewState>('/api/imports/preview', {
        method: 'POST',
        body: {
          filename: file.name,
          contentBase64,
          ...(columnMapping ? { columnMapping } : {}),
        },
      });
      setPreviewData({
        batch: res.batch,
        previewRows: res.previewRows,
        errors: res.errors,
        excelHeaders: res.excelHeaders || [],
        columnMapping: res.columnMapping,
        autoDetectedMapping: res.autoDetectedMapping,
      });
      setReviewed(false);
      setUpdateExisting(true);
      setDeactivateMissing(false);
      setChangeType('ALL');
      setPreview(true);
      void loadBatches();
    } catch (err) {
      let msg = 'Gagal memproses pratinjau file Excel.';
      if (err instanceof ApiError) {
        msg = err.message;
      } else if (err instanceof Error) {
        if (/failed to fetch|networkerror|load failed/i.test(err.message)) {
          msg =
            'Koneksi ke server terputus saat mengunggah file. Pastikan dev server berjalan lalu muat ulang halaman dan coba lagi.';
        } else if (err.message) {
          msg = err.message;
        }
      }
      setImportError(msg);
      notify(msg);
    } finally {
      setParsing(false);
    }
  };

  const commitImport = async () => {
    if (!previewData || committing) return;
    setCommitting(true);
    setImportError('');
    try {
      const res = await apiRequest<{
        ok: boolean;
        batchCode: string;
        insertedRows: number;
        updatedRows: number;
        deactivatedRows: number;
        skippedRows: number;
      }>('/api/imports/commit', {
        method: 'POST',
        body: {
          batchId: previewData.batch.id,
          updateExisting,
          deactivateMissing,
        },
      });
      setPreview(false);
      clearFile();
      void loadBatches();
      onCommitted?.();
      notify(
        `Sinkronisasi ${res.batchCode} selesai: ${res.insertedRows} baru, ${res.updatedRows} diperbarui, ${res.deactivatedRows} dinonaktifkan.`,
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Gagal menyimpan hasil impor ke database.';
      setImportError(msg);
      notify(msg);
    } finally {
      setCommitting(false);
    }
  };

  return {
    preview,
    setPreview,
    file,
    setFile,
    reviewed,
    setReviewed,
    changeType,
    setChangeType,
    updateExisting,
    setUpdateExisting,
    deactivateMissing,
    setDeactivateMissing,
    parsing,
    committing,
    importError,
    previewData,
    logs,
    fileRef,
    acceptFile,
    clearFile,
    requestPreview,
    commitImport,
    loadBatches,
  };
}
