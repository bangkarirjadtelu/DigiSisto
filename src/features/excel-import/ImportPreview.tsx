import { useEffect, useState } from 'react';
import { StatusBadge, type BadgeTone } from '@/components/ui/Badge';
import { Button, PrimaryButton, SecondaryButton } from '@/components/ui/Button';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { useWorkforce } from '@/context/WorkforceContext';
import type { ImportDiffStatus } from '@/features/excel-import/useExcelImport';
import { IMPORT_FIELD_SPECS, type ImportMappingFieldKey } from '@/utils/importMapping';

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
    parsing,
    importError,
    previewData,
    requestPreview,
    commitImport,
  } = useWorkforce();
  const [searchRow, setSearchRow] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [mappingOpen, setMappingOpen] = useState(false);
  const [draftMapping, setDraftMapping] = useState<Partial<Record<ImportMappingFieldKey, string>>>(
    {},
  );

  useEffect(() => {
    if (!previewData?.columnMapping) return;
    setDraftMapping(previewData.columnMapping);
    const keyFields: ImportMappingFieldKey[] = [
      'nip',
      'name',
      'birthDate',
      'statusName',
      'functionalLevel',
    ];
    const hasMissingKeyField = keyFields.some((k) => !previewData.columnMapping[k]);
    if (hasMissingKeyField) {
      setMappingOpen(true);
    }
  }, [previewData]);

  useEffect(() => {
    if (!committing) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [committing]);

  if (!preview || !previewData) return null;

  const {
    batch,
    previewRows,
    excelHeaders = [],
    columnMapping = {} as Record<ImportMappingFieldKey, string>,
    autoDetectedMapping = {} as Record<ImportMappingFieldKey, string>,
  } = previewData;

  const newCount = batch.newCount ?? batch.validRows;
  const posChangedCount = batch.positionChangedCount ?? 0;
  const dataUpdatedCount = batch.dataUpdatedCount ?? 0;
  const missingCount = batch.missingCount ?? 0;
  const unchangedCount = batch.unchangedCount ?? 0;
  const errorCount = (batch.invalidCount ?? batch.invalidRows) + (batch.duplicateCount ?? batch.duplicateRows);

  const mappedCount = IMPORT_FIELD_SPECS.filter((s) => Boolean(columnMapping[s.key])).length;
  const missingKeyFields = IMPORT_FIELD_SPECS.filter(
    (s) =>
      (s.required || ['birthDate', 'statusName', 'functionalLevel'].includes(s.key)) &&
      !columnMapping[s.key],
  );
  const hasUnappliedMappingChanges = IMPORT_FIELD_SPECS.some(
    (s) => (draftMapping[s.key] ?? '') !== (columnMapping[s.key] ?? ''),
  );
  const differsFromAuto = IMPORT_FIELD_SPECS.some(
    (s) => (draftMapping[s.key] ?? '') !== (autoDetectedMapping[s.key] ?? ''),
  );
  const hasDuplicateRequired =
    Boolean(draftMapping.nip) && draftMapping.nip === draftMapping.name;

  const headerOptions = [
    { value: '', label: '— Tidak dipetakan —' },
    ...excelHeaders.map((h) => ({
      value: h.name,
      label: h.sample ? `${h.name} (cth: ${h.sample})` : h.name,
    })),
  ];

  const normalizedQuery = searchRow.trim().toLowerCase();
  const filteredRows = previewRows.filter((row) => {
    if (changeType === 'ERROR') {
      if (row.validationStatus !== 'INVALID' && row.validationStatus !== 'DUPLICATE') return false;
    } else if (changeType !== 'ALL' && row.validationStatus !== changeType) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      row.nip.toLowerCase().includes(normalizedQuery) ||
      row.name.toLowerCase().includes(normalizedQuery) ||
      (row.structuralPosition || '').toLowerCase().includes(normalizedQuery) ||
      (row.unitCode || '').toLowerCase().includes(normalizedQuery)
    );
  });

  const hasChangesToApply =
    newCount > 0 ||
    (updateExisting && posChangedCount + dataUpdatedCount > 0) ||
    (deactivateMissing && missingCount > 0);

  const canCommit = reviewed && !committing && !parsing && !hasUnappliedMappingChanges && hasChangesToApply;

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
      onClose={() => !committing && !parsing && setPreview(false)}
    >
      <p className="mb-3 text-sm text-text-secondary">
        File: <strong>{batch.filename}</strong> · Total <strong>{batch.totalRows}</strong> baris
        dibandingkan dengan data pegawai aktif di database. Perubahan belum disimpan sebelum Anda
        mengonfirmasi di bawah.
      </p>

      {batch.previousBatchCode && (
        <div className="ds-alert-info mb-3">
          File identik pernah dikomit pada batch <strong>{batch.previousBatchCode}</strong>. Sistem
          tetap memeriksa selisih kolom terbaru (seperti jenis kelamin L/P, tanggal lahir, atau
          perubahan mapping) dan otomatis melewati baris yang tidak berubah.
        </div>
      )}

      {excelHeaders.length > 0 && (
        <div className="mb-4 rounded-xl border border-border bg-surface-warm/60">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-text-primary">Validasi Mapping Kolom Excel</span>
              <StatusBadge tone={missingKeyFields.length > 0 ? 'amber' : 'green'}>
                {mappedCount}/{IMPORT_FIELD_SPECS.length} kolom terpetakan
              </StatusBadge>
              {hasUnappliedMappingChanges && (
                <StatusBadge tone="amber">Ada perubahan mapping belum diterapkan</StatusBadge>
              )}
              {missingKeyFields.length > 0 && (
                <span className="text-warning-text">
                  Belum cocok: {missingKeyFields.map((f) => f.label).join(', ')}
                </span>
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={committing || parsing}
              onClick={() => setMappingOpen((prev) => !prev)}
            >
              {mappingOpen ? 'Sembunyikan Mapping' : 'Cek / Ubah Mapping'}
            </Button>
          </div>

          {mappingOpen && (
            <div className="space-y-3 border-t border-border p-4">
              <p className="text-xs text-text-secondary">
                Sistem sudah memetakan kolom otomatis berdasarkan nama header. Jika ada nama kolom
                Excel yang berbeda atau urutannya tertukar, sesuaikan pasangannya lalu klik{' '}
                <strong>Terapkan Mapping &amp; Proses Ulang</strong>.
              </p>

              {hasDuplicateRequired && (
                <div role="alert" className="ds-alert-error">
                  Kolom <strong>NIP</strong> dan <strong>Nama Lengkap</strong> tidak boleh menunjuk
                  ke kolom Excel yang sama.
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {IMPORT_FIELD_SPECS.map((spec) => {
                  const currentVal = draftMapping[spec.key] ?? '';
                  const autoVal = autoDetectedMapping[spec.key] ?? '';
                  const isManual = currentVal !== autoVal;
                  return (
                    <div
                      key={spec.key}
                      className="rounded-lg border border-border bg-surface p-2.5 text-xs"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-1.5">
                        <label
                          htmlFor={`map-${spec.key}`}
                          className="font-semibold text-text-primary"
                        >
                          {spec.label}
                          {spec.required && <span className="ml-0.5 text-danger">*</span>}
                        </label>
                        {!currentVal ? (
                          <StatusBadge tone={spec.required ? 'red' : 'gray'}>Kosong</StatusBadge>
                        ) : isManual ? (
                          <StatusBadge tone="amber">Manual</StatusBadge>
                        ) : (
                          <StatusBadge tone="green">Otomatis</StatusBadge>
                        )}
                      </div>
                      <Select
                        id={`map-${spec.key}`}
                        label={`Mapping kolom ${spec.label}`}
                        disabled={committing || parsing}
                        value={currentVal}
                        onChange={(nextVal) =>
                          setDraftMapping((prev) => ({ ...prev, [spec.key]: nextVal }))
                        }
                        options={headerOptions}
                        className="w-full"
                        selectClassName="w-full truncate text-xs"
                      />
                      <p className="mt-1 text-[11px] text-text-secondary">{spec.hint}</p>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {differsFromAuto && (
                  <SecondaryButton
                    size="sm"
                    disabled={committing || parsing}
                    onClick={() => setDraftMapping(autoDetectedMapping)}
                  >
                    <Icon name="refresh" className="h-3.5! w-3.5!" />
                    Reset ke Otomatis
                  </SecondaryButton>
                )}
                <PrimaryButton
                  size="sm"
                  disabled={!hasUnappliedMappingChanges || hasDuplicateRequired || committing}
                  loading={parsing}
                  onClick={() => void requestPreview(draftMapping)}
                >
                  {parsing ? 'Memproses Ulang...' : 'Terapkan Mapping & Proses Ulang'}
                </PrimaryButton>
              </div>
            </div>
          )}
        </div>
      )}

      {importError && (
        <div role="alert" className="ds-alert-error mb-4">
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

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <SearchInput
          value={searchRow}
          onChange={(e) => setSearchRow(e.target.value)}
          placeholder="Cari NIP, nama, unit, atau jabatan di hasil deteksi..."
          wrapperClassName="w-full sm:max-w-sm"
        />
        <span className="text-xs text-text-secondary">
          Menampilkan <strong>{filteredRows.length.toLocaleString('id-ID')}</strong> baris{' '}
          {changeType === 'ALL' ? 'sampel gabungan' : 'pada kategori ini'}
        </span>
      </div>

      <div className="ds-table-scroll max-h-[320px] overflow-y-auto rounded-lg border border-border">
        <DataTable density="compact">
          <thead className="sticky top-0 z-10">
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
                <tr key={`${row.validationStatus}-${row.nip}-${idx}`}>
                  <td className="tabular-nums text-text-secondary">
                    {row.rowNumber > 0 ? row.rowNumber : 'DB'}
                  </td>
                  <td className="tabular-nums text-text-secondary whitespace-nowrap">
                    {row.nip || '—'}
                  </td>
                  <td className="font-semibold text-text-primary">{row.name || '—'}</td>
                  <td>
                    <StatusBadge tone={badgeMeta.tone}>{badgeMeta.label}</StatusBadge>
                  </td>
                  <td className="text-text-secondary">
                    {row.previousSummary || row.errorMessage || '—'}
                  </td>
                  <td className="text-text-primary">
                    {row.newSummary || `${row.structuralPosition || '—'} · ${row.unitCode || '—'}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataTable>
        {filteredRows.length === 0 && (
          <EmptyState message="Tidak ada data yang cocok pada filter pratinjau ini." />
        )}
      </div>

      <label className="ds-alert-info mt-4 flex items-center gap-3">
        <Input
          type="checkbox"
          disabled={committing}
          checked={reviewed}
          onChange={(e) => setReviewed(e.target.checked)}
          className="min-h-0! h-4 w-4 shrink-0 border-border accent-primary p-0!"
        />
        Saya telah meninjau hasil deteksi perubahan dan menyetujui penyimpanan ke database.
      </label>

      {committing && (
        <div
          role="status"
          aria-live="polite"
          className="ds-alert-info mt-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-primary">
              Menyimpan transaksi batch ke Neon PostgreSQL secara massal...
            </span>
            <span className="tabular-nums text-text-secondary">
              Berjalan {elapsedSeconds} detik · Estimasi 2–6 detik
            </span>
          </div>
          <div className="ds-progress-track">
            <div className="ds-progress-indeterminate" />
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-col-reverse gap-3 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <span className="text-xs text-text-secondary">
          {hasUnappliedMappingChanges ? (
            <span className="font-medium text-warning-text">
              Terapkan perubahan mapping kolom terlebih dahulu sebelum menyimpan.
            </span>
          ) : (
            <>
              Seluruh {batch.totalRows.toLocaleString('id-ID')} baris file &amp;{' '}
              {missingCount.toLocaleString('id-ID')} status berkurang diproses saat konfirmasi.
            </>
          )}
        </span>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:gap-3">
          <SecondaryButton
            disabled={committing || parsing}
            onClick={() => setPreview(false)}
            className="w-full sm:w-auto"
          >
            Batalkan
          </SecondaryButton>
          <PrimaryButton
            disabled={!canCommit}
            loading={committing}
            onClick={() => void commitImport()}
            className="w-full sm:w-auto"
          >
            {committing ? 'Menyimpan Transaksi...' : 'Konfirmasi & Terapkan Perubahan'}
          </PrimaryButton>
        </div>
      </div>
    </Modal>
  );
}
