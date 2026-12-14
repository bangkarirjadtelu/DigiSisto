import { SectionHeader as Section } from '@/components/shared/SectionHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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

  return (
    <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
      <Card className="p-6">
        <Section
          title="Upload Data Pegawai Bulanan"
          subtitle="Unggah file Excel (.xlsx / .xls) untuk mendeteksi pegawai baru, mutasi jabatan, dan pengurangan sebelum disimpan"
        />

        {importError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-toast-border bg-danger-soft px-4 py-3 text-xs text-danger"
          >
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

        <div className="mt-5 flex justify-end">
          <Button
            variant="primary"
            disabled={!file}
            loading={parsing}
            onClick={() => void requestPreview()}
          >
            {parsing ? 'Menganalisis Perubahan...' : 'Upload & Preview Perubahan'}{' '}
            {!parsing && <Icon name="arrow" />}
          </Button>
        </div>
      </Card>

      <div className="space-y-6">
        <Card className="p-6">
          <h2 className="text-sm font-semibold">Deteksi Perubahan Otomatis</h2>
          <p className="mt-3 text-xs leading-6 text-text-secondary">
            Sistem membandingkan file Excel dengan database aktif berdasarkan <strong>NIP</strong>{' '}
            dan mengenali kolom: <strong>NIP</strong>, <strong>Nama Lengkap</strong>,{' '}
            <strong>Jabatan Struktural</strong>, <strong>Jabatan Fungsional</strong>,{' '}
            <strong>Lokasi Kerja</strong>, <strong>Lokasi Kerja SOTK / Unit</strong>, serta{' '}
            <strong>Status Pegawai</strong>.
          </p>
          <div className="mt-4 rounded-xl border border-info-border bg-surface-tint p-4 text-xs text-primary">
            File yang identik (SHA-256 sama) tidak dapat dikomit dua kali untuk mencegah duplikasi.
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-border p-6">
            <Section title="Riwayat Batch Impor" subtitle="Catatan batch impor di database" />
          </div>
          {!logs.length ? (
            <EmptyState message="Belum ada riwayat impor." />
          ) : (
            <DataTable>
              <thead className="bg-table-header text-xs text-text-secondary">
                <tr>
                  {['Batch / File', 'Hasil', 'Status'].map((h) => (
                    <TableHeader key={h}>{h}</TableHeader>
                  ))}
                </tr>
              </thead>
              <tbody>
                {logs.map((l, i) => (
                  <tr key={l.id || i} className="border-t border-border">
                    <td>
                      <p className="font-medium">{l.name}</p>
                      <p className="text-xs text-text-secondary">{l.date}</p>
                    </td>
                    <td className="text-xs text-text-muted">
                      {l.insertedRows ?? 0} tambah · {l.updatedRows ?? 0} ubah ·{' '}
                      {l.failedRows ?? 0} galat
                    </td>
                    <td>
                      <Badge tone={l.status === 'COMMITTED' ? 'green' : 'amber'}>
                        {l.status === 'COMMITTED'
                          ? 'Tersimpan'
                          : l.status === 'PREVIEW'
                            ? 'Pratinjau'
                            : l.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </Card>
      </div>
    </div>
  );
}
