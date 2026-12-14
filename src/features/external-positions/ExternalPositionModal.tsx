import { useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { SOTK_UNITS } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import {
  EmployeeSearch,
  type SelectableEmployee,
} from '@/features/employees/EmployeeSearch';
import { formatExternalDate } from '@/features/external-positions/useExternalPositions';
import type {
  ExternalAssignment,
  ExternalCategory,
  ExternalPositionStatus,
} from '@/types/workforce';

const YPT_ORG_NAME = 'Yayasan Pendidikan Telkom (YPT)';

export function ExternalPositionFormModal({
  initial,
  onClose,
  onSave,
  submitting,
}: {
  initial: ExternalAssignment | null;
  onClose: () => void;
  onSave: (
    payload: Omit<ExternalAssignment, 'id'>,
    existingId?: string,
  ) => Promise<{ ok: true } | { ok: false; error: string }>;
  submitting: boolean;
}) {
  const { session } = useAuth();
  const scopedUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const [pickedEmployee, setPickedEmployee] = useState<SelectableEmployee | null>(null);
  const [nip, setNip] = useState(initial?.nip ?? '');
  const [employeeName, setEmployeeName] = useState(initial?.employeeName ?? '');
  const [homeUnit, setHomeUnit] = useState(
    scopedUnit || initial?.homeUnit || SOTK_UNITS[0],
  );
  const [category, setCategory] = useState<ExternalCategory>(initial?.category ?? 'YPT');
  const [organization, setOrganization] = useState(
    initial?.organization ?? YPT_ORG_NAME,
  );
  const [externalRole, setExternalRole] = useState(initial?.externalRole ?? '');
  const [skNumber, setSkNumber] = useState(initial?.skNumber ?? '');
  const [startDate, setStartDate] = useState(
    initial?.startDate ?? new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(initial?.endDate ?? '');
  const [status, setStatus] = useState<ExternalPositionStatus>(
    initial?.status ?? 'Aktif',
  );
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState('');

  const handleSelectEmployee = (emp: SelectableEmployee | null) => {
    setPickedEmployee(emp);
    if (emp) {
      setNip(emp.nip);
      setEmployeeName(emp.name);
      if (!scopedUnit) setHomeUnit(emp.unitCode);
    }
  };

  const handleCategoryChange = (nextCategory: string) => {
    const typed = nextCategory as ExternalCategory;
    setCategory(typed);
    if (typed === 'YPT') {
      setOrganization(YPT_ORG_NAME);
    } else if (organization === YPT_ORG_NAME) {
      setOrganization('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    const result = await onSave(
      {
        nip: nip.trim(),
        employeeName: employeeName.trim(),
        homeUnit: scopedUnit || homeUnit,
        externalRole: externalRole.trim(),
        organization: organization.trim(),
        category,
        startDate,
        endDate: status === 'Selesai' ? endDate || startDate : endDate || null,
        skNumber: skNumber.trim(),
        status,
        note: note.trim() || undefined,
      },
      initial?.id,
    );
    if (!result.ok) {
      setError(result.error);
    }
  };

  return (
    <Modal
      title={initial ? 'Edit Jabatan Eksternal' : 'Tambah Jabatan Eksternal'}
      onClose={() => !submitting && onClose()}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-toast-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger"
          >
            {error}
          </div>
        )}

        {!initial && (
          <EmployeeSearch
            label="Ambil dari Data Pegawai (Opsional)"
            selected={pickedEmployee}
            onSelect={handleSelectEmployee}
            disabled={submitting}
          />
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-nip">
              NIP
            </label>
            <Input
              id="ext-nip"
              required
              disabled={submitting}
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              placeholder="19870211-1"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-name">
              Nama Dosen / Pegawai
            </label>
            <Input
              id="ext-name"
              required
              disabled={submitting}
              value={employeeName}
              onChange={(e) => setEmployeeName(e.target.value)}
              placeholder="DR. ARIF BIJAKSANA"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-unit">
              Unit Asal Tel-U
            </label>
            <Select
              id="ext-unit"
              label="Unit asal pegawai"
              disabled={submitting || Boolean(scopedUnit)}
              value={scopedUnit || homeUnit}
              onChange={setHomeUnit}
              options={scopedUnit ? [scopedUnit] : [...SOTK_UNITS]}
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-category">
              Kategori Lembaga
            </label>
            <Select
              id="ext-category"
              label="Kategori lembaga"
              disabled={submitting}
              value={category}
              onChange={handleCategoryChange}
              options={['YPT', 'Instansi Lain']}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-org">
              Nama Instansi / Lembaga
            </label>
            <Input
              id="ext-org"
              required
              disabled={submitting}
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Contoh: Yayasan Pendidikan Telkom (YPT)"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-role">
              Jabatan Eksternal
            </label>
            <Input
              id="ext-role"
              required
              disabled={submitting}
              value={externalRole}
              onChange={(e) => setExternalRole(e.target.value)}
              placeholder="Contoh: Kepala Divisi / Anggota Pengawas"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-sk">
              Nomor SK / Surat Tugas
            </label>
            <Input
              id="ext-sk"
              required
              disabled={submitting}
              value={skNumber}
              onChange={(e) => setSkNumber(e.target.value)}
              placeholder="Contoh: SK.042/SDM-YPT/II/2025"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-start">
              Tanggal Mulai
            </label>
            <Input
              id="ext-start"
              type="date"
              required
              disabled={submitting}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-end">
              Tanggal Selesai
            </label>
            <Input
              id="ext-end"
              type="date"
              disabled={submitting}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-status">
              Status Penugasan
            </label>
            <Select
              id="ext-status"
              label="Status penugasan"
              disabled={submitting}
              value={status}
              onChange={(v) => setStatus(v as ExternalPositionStatus)}
              options={['Aktif', 'Selesai']}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-text-secondary" htmlFor="ext-note">
            Catatan (Opsional)
          </label>
          <Input
            id="ext-note"
            disabled={submitting}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Keterangan penugasan atau status dosen di unit asal..."
          />
        </div>

        <div className="flex justify-end gap-3 border-t border-border pt-3.5">
          <Button variant="outline" disabled={submitting} onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" type="submit" loading={submitting}>
            {submitting
              ? 'Menyimpan...'
              : initial
                ? 'Simpan Perubahan'
                : 'Simpan Jabatan Eksternal'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ExternalPositionDetailModal({
  item,
  onClose,
  onEdit,
  onFinish,
  onDelete,
  canWrite,
  submitting,
}: {
  item: ExternalAssignment;
  onClose: () => void;
  onEdit: () => void;
  onFinish: () => Promise<void>;
  onDelete: () => Promise<void>;
  canWrite: boolean;
  submitting: boolean;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <Modal title="Detail Jabatan Eksternal" onClose={() => !submitting && onClose()}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info-border bg-surface-tint px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-primary">
            {item.category} · {item.organization}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-text-primary">
            {item.externalRole}
          </p>
        </div>
        <Badge tone={item.status === 'Aktif' ? 'green' : 'gray'}>
          {item.status}
        </Badge>
      </div>

      <section className="rounded-xl border border-border bg-surface p-4">
        <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-3">
          {[
            ['Nama Dosen / Pegawai', item.employeeName],
            ['NIP', item.nip],
            ['Unit Asal Tel-U', item.homeUnit],
            [
              'Periode Menjabat',
              `${formatExternalDate(item.startDate)} – ${formatExternalDate(item.endDate)}`,
            ],
            ['No. SK / Penugasan', item.skNumber || '—'],
            ['Catatan', item.note || '—'],
          ].map(([label, val]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-text-secondary">{label}</dt>
              <dd className="mt-0.5 text-sm font-medium text-text-primary">{val}</dd>
            </div>
          ))}
        </dl>
      </section>

      {confirmDelete && (
        <div className="mt-4 rounded-xl border border-toast-border bg-danger-soft p-4 text-xs">
          <p className="font-semibold text-danger">Hapus Catatan Penugasan Eksternal?</p>
          <p className="mt-1 text-text-muted">
            Tindakan ini akan menghapus entri penugasan eksternal ini dari database (tercatat pada audit log).
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={submitting}
              onClick={() => setConfirmDelete(false)}
            >
              Batal
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={submitting}
              onClick={() => void onDelete()}
            >
              Ya, Hapus
            </Button>
          </div>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5">
        {canWrite ? (
          <Button
            variant="outline"
            className="text-danger"
            disabled={submitting}
            onClick={() => setConfirmDelete(true)}
          >
            Hapus
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={submitting} onClick={onClose}>
            Tutup
          </Button>
          {canWrite && item.status === 'Aktif' && (
            <Button
              variant="outline"
              loading={submitting}
              onClick={() => void onFinish()}
            >
              Akhiri Penugasan
            </Button>
          )}
          {canWrite && (
            <Button variant="primary" disabled={submitting} onClick={onEdit}>
              Edit
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
