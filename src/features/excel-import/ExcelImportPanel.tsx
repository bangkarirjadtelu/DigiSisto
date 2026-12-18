import { useEffect, useState } from 'react';
import { SectionHeader as Section } from '@/components/shared/SectionHeader';
import { StatusBadge } from '@/components/ui/Badge';
import { Button, PrimaryButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { useWorkforce } from '@/context/WorkforceContext';

export function ExcelImportPanel() {
  const {
    file,
    clearFile,
    logs,
    fileRef,
    acceptFile,
    parsing,
    importError,
    requestPreview,
  } = useWorkforce();

  const [parseSeconds, setParseSeconds] = useState(0);

  useEffect(() => {
    if (!parsing) {
      setParseSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setParseSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [parsing]);

  return (
    <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
      <Card className="p-6">
        <Section
          title="Upload Data Pegawai Bulanan"
          subtitle="Unggah file Excel (.xlsx / .xls) untuk mendeteksi pegawai baru, mutasi jabatan, dan pengurangan sebelum disimpan"
        />

        {importError && (
          <div role="alert" className="ds-alert-error mt-4">
            {importError}
          </div>
        )}

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            acceptFile(e.dataTransfer.files[0]);
          }}
          className="mt-5 flex min-h-[240px] flex-col items-center justify-center rounded-xl border-2 border-dashed border-upload-border bg-surface-warm p-6 text-center"
        >
          <div className="mb-4 rounded-xl bg-primary-soft p-4 text-primary">
            <Icon name="upload" className="h-7! w-7!" />
          </div>
          <p className="font-medium">Tarik & letakkan file Excel di sini</p>
          <p className="mb-4 mt-2 text-sm text-text-secondary">
            atau pilih file dari perangkat Anda
          </p>
          <Button
            variant="outline"
            disabled={parsing}
            onClick={() => fileRef.current?.click()}
          >
            Pilih File Excel
          </Button>
          <Input
            ref={fileRef}
            type="file"
            aria-label="Upload file Excel"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => acceptFile(e.target.files?.[0])}
          />
          <p className="mt-4 text-xs text-text-secondary">
            Format didukung: .xlsx dan .xls · Maksimum 10 MB · Hingga 5.000 baris
          </p>
        </div>

        {file && (
          <div className="mt-4 flex items-center gap-3 rounded-lg border border-border p-4">
            <Icon name="report" className="text-success" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{file.name}</p>
              <p className="text-xs text-text-secondary">
                {(file.size / 1024).toFixed(1)} KB · Siap dibandingkan dengan database saat ini
              </p>
            </div>
            <IconButton
              icon="close"
              label="Hapus file"
              disabled={parsing}
              onClick={clearFile}
            />
          </div>
        )}

        {parsing && (
          <div role="status" aria-live="polite" className="ds-alert-info mt-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-primary">
                Membaca file Excel &amp; mencocokkan NIP dengan database...
              </span>
              <span className="tabular-nums text-text-secondary">
                Berjalan {parseSeconds} detik · Estimasi 2–5 detik
              </span>
            </div>
            <div className="ds-progress-track">
              <div className="ds-progress-indeterminate" />
            </div>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <PrimaryButton
            disabled={!file}
            loading={parsing}
            onClick={() => void requestPreview()}
          >
            {parsing ? 'Menganalisis Perubahan...' : 'Upload & Preview Perubahan'}{' '}
            {!parsing && <Icon name="arrow" />}
          </PrimaryButton>
        </div>
      </Card>

      <div className="space-y-6">
        <Card className="p-6">
          <h2 className="text-sm font-semibold text-text-primary">Deteksi Perubahan Otomatis</h2>
          <p className="mt-3 text-xs leading-6 text-text-secondary">
            Sistem membandingkan file Excel dengan database aktif berdasarkan <strong>NIP</strong>{' '}
            dan mengenali kolom: <strong>NIP</strong>, <strong>Nama Lengkap</strong>,{' '}
            <strong>Jenis Kelamin (L/P)</strong>, <strong>Tanggal Lahir</strong>,{' '}
            <strong>Jabatan Struktural</strong>, <strong>Jabatan Fungsional</strong>,{' '}
            <strong>Lokasi Kerja</strong>, <strong>Lokasi Kerja SOTK / Unit</strong>, serta{' '}
            <strong>Status Pegawai</strong>.
          </p>
          <div className="ds-alert-info mt-4">
            File yang sama tetap dapat diimpor ulang untuk menyinkronkan kolom baru atau perubahan
            mapping; baris yang sudah identik otomatis dilewati.
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="ds-card-header">
            <Section title="Riwayat Batch Impor" subtitle="Catatan batch impor di database" />
          </div>
          {!logs.length ? (
            <EmptyState message="Belum ada riwayat impor." />
          ) : (
            <div className="ds-table-scroll">
              <DataTable density="compact">
                <thead>
                  <tr>
                    {['Batch / File', 'Hasil', 'Status'].map((h) => (
                      <TableHeader key={h}>{h}</TableHeader>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l, i) => (
                    <tr key={l.id || i}>
                      <td>
                        <p className="font-semibold text-text-primary">{l.name}</p>
                        <p className="text-xs text-text-secondary">{l.date}</p>
                      </td>
                      <td className="text-xs text-text-secondary tabular-nums">
                        {l.insertedRows ?? 0} tambah · {l.updatedRows ?? 0} ubah ·{' '}
                        {l.failedRows ?? 0} galat
                      </td>
                      <td>
                        <StatusBadge tone={l.status === 'COMMITTED' ? 'green' : 'amber'}>
                          {l.status === 'COMMITTED'
                            ? 'Tersimpan'
                            : l.status === 'PREVIEW'
                              ? 'Pratinjau'
                              : l.status}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
