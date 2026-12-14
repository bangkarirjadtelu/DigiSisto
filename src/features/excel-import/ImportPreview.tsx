import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { useWorkforce } from '@/context/WorkforceContext';
import type { ImportDiffStatus } from '@/features/excel-import/useExcelImport';

const STATUS_BADGE_MAP: Record<ImportDiffStatus, { label: string; tone: BadgeTone }> = {
  NEW: { label: 'Pegawai Baru', tone: 'green' },
  POSITION_CHANGED: { label: 'Perubahan Jabatan / Unit', tone: 'amber' },
  DATA_UPDATED: { label: 'Pembaruan Data', tone: 'primary' },
  MISSING_IN_FILE: { label: 'Tidak Ada di File', tone: 'red' },
  UNCHANGED: { label: 'Tidak Berubah', tone: 'gray' },
  DUPLICATE: { label: 'NIP Duplikat', tone: 'red' },
  INVALID: { label: 'Data Invalid', tone: 'red' },
};

export function ImportPreview() {
  const {
    preview,
    setPreview,
    reviewed,
    setReviewed,
    changeType,
    setChangeType,
    updateExisting,
    setUpdateExisting,
    deactivateMissing,
    setDeactivateMissing,
    committing,
    importError,
    previewData,
    commitImport,
  } = useWorkforce();

  if (!preview || !previewData) return null;

  const { batch, previewRows } = previewData;

  const newCount = batch.newCount ?? batch.validRows;
  const posChangedCount = batch.positionChangedCount ?? 0;
  const dataUpdatedCount = batch.dataUpdatedCount ?? 0;
  const missingCount = batch.missingCount ?? 0;
  const unchangedCount = batch.unchangedCount ?? 0;
  const errorCount = (batch.invalidCount ?? batch.invalidRows) + (batch.duplicateCount ?? batch.duplicateRows);

  const filteredRows = previewRows.filter((row) => {
    if (changeType === 'ALL') return true;
    if (changeType === 'ERROR') {
      return row.validationStatus === 'INVALID' || row.validationStatus === 'DUPLICATE';
    }
    return row.validationStatus === changeType;
  });

  const hasChangesToApply =
    newCount > 0 ||
    (updateExisting && posChangedCount + dataUpdatedCount > 0) ||
    (deactivateMissing && missingCount > 0);

  const canCommit = reviewed && !committing && hasChangesToApply;

  const filterCards = [
    { key: 'NEW', label: 'Pegawai Baru', count: newCount, cls: 'text-success' },
    { key: 'POSITION_CHANGED', label: 'Perubahan Jabatan / Unit', count: posChangedCount, cls: 'text-warning-text' },
    { key: 'DATA_UPDATED', label: 'Perubahan Lokasi / Status', count: dataUpdatedCount, cls: 'text-primary' },
    { key: 'MISSING_IN_FILE', label: 'Berkurang (Tidak di File)', count: missingCount, cls: 'text-danger' },
    { key: 'UNCHANGED', label: 'Tidak Berubah', count: unchangedCount, cls: 'text-text-secondary' },
    { key: 'ERROR', label: 'Invalid / Duplikat', count: errorCount, cls: 'text-danger' },
  ];

  return (
    <Modal
      title={`Preview Sinkronisasi Excel · ${batch.batchCode}`}
      wide
      onClose={() => !committing && setPreview(false)}
    >
      <p className="mb-4 text-sm text-text-secondary">
        File: <strong>{batch.filename}</strong> · Total <strong>{batch.totalRows}</strong> baris
        dibandingkan dengan data pegawai aktif di database. Perubahan belum disimpan sebelum Anda
        mengonfirmasi di bawah.
      </p>

      {importError && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-toast-border bg-danger-soft px-4 py-3 text-xs text-danger"
        >
          {importError}
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
        {filterCards.map((box) => {
          const selected = changeType === box.key;
          return (
            <Button
              key={box.key}
              variant="unstyled"
              aria-pressed={selected}
              onClick={() => setChangeType(selected ? 'ALL' : box.key)}
              className={`flex-col items-start rounded-lg border p-3 text-left transition ${
                selected ? 'border-primary bg-primary-soft' : 'border-border hover:bg-surface-warm'
              }`}
            >
              <p className="mb-1 text-[11px] text-text-muted">{box.label}</p>
              <p className={`text-xl font-semibold ${box.cls}`}>
                {box.count.toLocaleString('id-ID')}
              </p>
            </Button>
          );
        })}
      </div>

      <div className="mb-4 grid gap-2.5 sm:grid-cols-2">
        <label className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-warm px-3.5 py-2.5 text-xs">
          <Input
            type="checkbox"
            disabled={committing}
            checked={updateExisting}
            onChange={(e) => setUpdateExisting(e.target.checked)}
            className="min-h-0! h-4 w-4 shrink-0 border-border accent-primary p-0!"
          />
          <span>
            Terapkan pembaruan jabatan, unit, lokasi & status untuk{' '}
            <strong>{posChangedCount + dataUpdatedCount}</strong> pegawai yang berubah
          </span>
        </label>

        <label className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-warm px-3.5 py-2.5 text-xs">
          <Input
            type="checkbox"
            disabled={committing || missingCount === 0}
            checked={deactivateMissing}
            onChange={(e) => setDeactivateMissing(e.target.checked)}
            className="min-h-0! h-4 w-4 shrink-0 border-border accent-primary p-0!"
          />
          <span>
            Nonaktifkan <strong>{missingCount}</strong> pegawai yang tidak tercantum di file ini
            (centang hanya jika upload seluruh database bulanan)
          </span>
        </label>
      </div>

      <div className="max-h-[320px] overflow-auto rounded-lg border border-border">
        <DataTable density="compact">
          <thead className="sticky top-0 bg-table-header text-xs text-text-secondary">
            <tr>
              {[
                'Baris',
                'NIP',
                'Nama Pegawai',
                'Kategori Deteksi',
                'Data Sebelumnya',
                'Data Baru',
              ].map((h) => (
                <TableHeader key={h}>{h}</TableHeader>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredRows.map((row, idx) => {
              const badgeMeta = STATUS_BADGE_MAP[row.validationStatus] || {
                label: row.validationStatus,
                tone: 'gray' as const,
              };
              return (
                <tr key={`${row.validationStatus}-${row.nip}-${idx}`} className="border-t border-border">
                  <td className="text-xs text-text-secondary">
                    {row.rowNumber > 0 ? row.rowNumber : 'DB'}
                  </td>
                  <td className="text-xs tabular-nums">{row.nip || '—'}</td>
                  <td className="font-medium">{row.name || '—'}</td>
                  <td>
                    <Badge tone={badgeMeta.tone}>{badgeMeta.label}</Badge>
                  </td>
                  <td className="text-xs text-text-muted">
                    {row.previousSummary || row.errorMessage || '—'}
                  </td>
                  <td className="text-xs text-text-primary">
                    {row.newSummary || `${row.structuralPosition || '—'} · ${row.unitCode || '—'}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
      </div>

      <label className="mt-4 flex items-center gap-3 rounded-lg bg-surface-tint px-4 py-3 text-sm">
        <Input
          type="checkbox"
          disabled={committing}
          checked={reviewed}
          onChange={(e) => setReviewed(e.target.checked)}
          className="min-h-0! h-4 w-4 shrink-0 border-border accent-primary p-0!"
        />
        Saya telah meninjau hasil deteksi perubahan dan menyetujui penyimpanan ke database.
      </label>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <span className="text-xs text-text-secondary">
          Menampilkan maks. 300 baris prioritas (perubahan, baru, berkurang, dan galat terlebih dahulu).
        </span>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" disabled={committing} onClick={() => setPreview(false)}>
            Batalkan
          </Button>
          <Button
            variant="primary"
            disabled={!canCommit}
            loading={committing}
            onClick={() => void commitImport()}
          >
            {committing ? 'Menyimpan Transaksi...' : 'Konfirmasi & Terapkan Perubahan'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
