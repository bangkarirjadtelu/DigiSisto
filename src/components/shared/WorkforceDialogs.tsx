import { useEffect, useState, type FormEvent } from 'react';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { RemainingRetirementCell } from '@/components/shared/RetirementCells';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { SOTK_UNITS } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';
import { AddEmployeeModal } from '@/features/employees/AddEmployeeModal';
import type { EmployeeDetailPayload } from '@/features/employees/useEmployeeData';
import { PositionGroupDetails } from '@/features/formations/PositionGroupDetails';
import type { Employee } from '@/types/workforce';
import {
  formatCompactTimestamp,
  getHistoryEventMeta,
} from '@/utils/historyLabels';
import { formatGenderLabel, type GenderCode } from '@/utils/gender';
import { calculateRetirementSummary, formatBirthDateId } from '@/utils/retirement';

const STATUS_OPTIONS = [
  'DOSEN PEGAWAI TETAP',
  'TPA PEGAWAI TETAP',
  'TPA PROFESIONAL FULL TIME',
  'DOSEN PROFESIONAL FULL TIME',
  'DOSEN PEGAWAI KONTRAK',
  'TPA PEGAWAI KONTRAK',
  'OUTSOURCE',
];

function EmployeeDetailModalContent({
  employee,
  onClose,
}: {
  employee: Employee;
  onClose: () => void;
}) {
  const { can, session } = useAuth();
  const { fetchEmployeeDetail, updateEmployee, deactivateEmployee } = useWorkforce();

  const [detailData, setDetailData] = useState<EmployeeDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [name, setName] = useState(employee.name);
  const [gender, setGender] = useState<string>(employee.gender || '');
  const [birthDate, setBirthDate] = useState(
    employee.birthDate ? employee.birthDate.slice(0, 10) : '',
  );
  const [unitCode, setUnitCode] = useState(employee.unit);
  const [structuralPosition, setStructuralPosition] = useState(employee.job);
  const [functionalLevel, setFunctionalLevel] = useState(
    employee.functional === '—' ? '' : employee.functional || '',
  );
  const [workLocation, setWorkLocation] = useState(employee.location);
  const [statusName, setStatusName] = useState(employee.status);

  const scopedUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchEmployeeDetail(employee.id || employee.nip)
      .then((res) => {
        if (!active) return;
        setDetailData(res);
        setName(res.employee.name);
        setGender(res.employee.gender || '');
        setBirthDate(res.employee.birthDate ? res.employee.birthDate.slice(0, 10) : '');
        setUnitCode(res.employee.unit);
        setStructuralPosition(res.employee.job);
        setFunctionalLevel(
          res.employee.functional === '—' ? '' : res.employee.functional || '',
        );
        setWorkLocation(res.employee.location);
        setStatusName(res.employee.status);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat detail pegawai.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [employee.id, employee.nip, fetchEmployeeDetail]);

  const activeEmployee = detailData?.employee || employee;
  const employeeId = activeEmployee.id;
  const retirementSummary = calculateRetirementSummary({
    birthDate: activeEmployee.birthDate,
    statusName: activeEmployee.status,
    functionalLevel: activeEmployee.functional,
  });

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!employeeId || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await updateEmployee(employeeId, {
        name,
        gender: (gender as GenderCode) || null,
        birthDate: birthDate || null,
        unitCode: scopedUnit || unitCode,
        structuralPosition,
        functionalLevel,
        workLocation,
        statusName,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setIsEditing(false);
      const refreshed = await fetchEmployeeDetail(employeeId);
      setDetailData(refreshed);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!employeeId || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await deactivateEmployee(employeeId, activeEmployee.name);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Detail & Riwayat Pegawai" onClose={() => !submitting && onClose()}>
      <div className="rounded-xl bg-surface-tint p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="mb-1 text-xs font-medium text-primary">IDENTITAS PEGAWAI</p>
            <h3 className="text-sm font-semibold">{activeEmployee.name}</h3>
            <p className="mt-1 text-sm text-text-muted">{activeEmployee.nip}</p>
          </div>
          <StatusBadge tone={activeEmployee.isActive === false ? 'red' : 'green'}>
            {activeEmployee.status}
          </StatusBadge>
        </div>
      </div>

      {error && (
        <div role="alert" className="ds-alert-error mt-4">
          {error}
        </div>
      )}

      {isEditing ? (
        <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Nama Lengkap" htmlFor="edit-emp-name">
              <Input
                id="edit-emp-name"
                required
                disabled={submitting}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </FormField>
            <FormField label="Unit Kerja" htmlFor="edit-emp-unit">
              <Select
                id="edit-emp-unit"
                label="Unit Kerja"
                disabled={submitting || Boolean(scopedUnit)}
                value={scopedUnit || unitCode}
                onChange={setUnitCode}
                options={scopedUnit ? [scopedUnit] : [...SOTK_UNITS]}
              />
            </FormField>
            <FormField label="Jabatan Struktural" htmlFor="edit-emp-job">
              <Input
                id="edit-emp-job"
                required
                disabled={submitting}
                value={structuralPosition}
                onChange={(e) => setStructuralPosition(e.target.value)}
              />
            </FormField>
            <FormField label="Fungsional" htmlFor="edit-emp-func">
              <Input
                id="edit-emp-func"
                disabled={submitting}
                value={functionalLevel}
                onChange={(e) => setFunctionalLevel(e.target.value)}
              />
            </FormField>
            <FormField label="Lokasi Kerja" htmlFor="edit-emp-loc">
              <Input
                id="edit-emp-loc"
                required
                disabled={submitting}
                value={workLocation}
                onChange={(e) => setWorkLocation(e.target.value)}
              />
            </FormField>
            <FormField label="Status Kepegawaian" htmlFor="edit-emp-status">
              <Select
                id="edit-emp-status"
                label="Status Kepegawaian"
                disabled={submitting}
                value={statusName}
                onChange={setStatusName}
                options={
                  STATUS_OPTIONS.includes(statusName)
                    ? STATUS_OPTIONS
                    : [statusName, ...STATUS_OPTIONS]
                }
              />
            </FormField>
            <FormField label="Tanggal Lahir" htmlFor="edit-emp-birth-date">
              <Input
                id="edit-emp-birth-date"
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                disabled={submitting}
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
              />
            </FormField>
            <FormField label="Jenis Kelamin (L/P)" htmlFor="edit-emp-gender">
              <Select
                id="edit-emp-gender"
                label="Jenis kelamin"
                disabled={submitting}
                value={gender}
                onChange={setGender}
                options={[
                  { value: '', label: '— Belum diisi —' },
                  { value: 'L', label: 'L · Laki-laki' },
                  { value: 'P', label: 'P · Perempuan' },
                ]}
              />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => setIsEditing(false)}
            >
              Batal
            </Button>
            <Button variant="primary" type="submit" loading={submitting}>
              Simpan Perubahan
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-4">
            {[
              ['Jabatan struktural', activeEmployee.job],
              ['Unit kerja', activeEmployee.unit],
              ['Fungsional', activeEmployee.functional || '—'],
              ['Lokasi kerja', activeEmployee.location],
              ['Jenis kelamin', formatGenderLabel(activeEmployee.gender)],
              ['Tanggal lahir', formatBirthDateId(activeEmployee.birthDate)],
              ['Usia', retirementSummary.ageLabel],
            ].map(([k, v]) => (
              <div key={k}>
                <p className="mb-0.5 text-xs text-text-secondary">{k}</p>
                <p className="text-sm font-medium">{v}</p>
              </div>
            ))}
            <div className="col-span-2">
              <p className="mb-1 text-xs text-text-secondary">Sisa masa purna</p>
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <RemainingRetirementCell summary={retirementSummary} />
                {retirementSummary.detailLabel !== '—' && (
                  <span className="text-xs font-normal text-text-secondary">
                    ({retirementSummary.detailLabel})
                  </span>
                )}
              </div>
            </div>
          </div>

          {confirmDeactivate && (
            <ConfirmationDialog
              title="Konfirmasi Penonaktifan Pegawai"
              description="Pegawai ini akan berstatus nonaktif dan otomatis dikosongkan dari formasi SOTK aktif yang sedang diduduki (riwayat tetap tersimpan)."
              confirmLabel="Ya, Nonaktifkan Pegawai"
              loading={submitting}
              onCancel={() => setConfirmDeactivate(false)}
              onConfirm={() => void handleConfirmDeactivate()}
            />
          )}

          <div className="mt-5 flex flex-wrap gap-2 border-t border-border pt-4">
            {can('employees:write') && employeeId && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(true)}
              >
                Edit Data Pegawai
              </Button>
            )}
            {can('employees:delete') &&
              employeeId &&
              activeEmployee.isActive !== false &&
              !confirmDeactivate && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-danger"
                  onClick={() => setConfirmDeactivate(true)}
                >
                  Nonaktifkan Pegawai
                </Button>
              )}
          </div>
        </>
      )}

      <div className="mt-6 border-t border-border pt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Riwayat Perubahan Pegawai</h3>
          {detailData && detailData.history.length > 0 && (
            <span className="text-xs text-text-secondary">
              {detailData.history.length} catatan
            </span>
          )}
        </div>
        {loading ? (
          <LoadingState label="Memuat riwayat..." />
        ) : detailData && detailData.history.length > 0 ? (
          <ol className="mt-3 max-h-56 space-y-3 overflow-y-auto border-l border-border pl-4 pr-1">
            {detailData.history.map((item) => {
              const meta = getHistoryEventMeta(item.changeType);
              return (
                <li key={item.id} className="relative text-xs">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-primary" />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                    <span className="text-[11px] tabular-nums text-text-secondary">
                      {formatCompactTimestamp(item.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-5 text-text-primary">{item.description}</p>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-2 text-xs text-text-secondary">
            Belum ada riwayat perubahan tercatat untuk pegawai ini.
          </p>
        )}
      </div>
    </Modal>
  );
}

export function WorkforceDialogs() {
  const { detail, setDetail, navigate } = useWorkforce();

  return (
    <>
      {detail && 'nip' in detail && (
        <EmployeeDetailModalContent
          employee={detail}
          onClose={() => setDetail(null)}
        />
      )}

      {detail && !('nip' in detail) && (
        <Modal title="Rekap Unit Kerja" onClose={() => setDetail(null)}>
          <div className="rounded-xl bg-surface-tint p-5">
            <p className="mb-2 text-xs font-medium text-primary">UNIT ORGANISASI</p>
            <h3 className="text-sm font-semibold">{detail.name}</h3>
            <p className="mt-1 text-sm text-text-muted">
              {detail.level} · {detail.code}
            </p>
          </div>
          <PositionGroupDetails position={detail} />
          <div className="mt-6 flex flex-wrap gap-3">
            <Button
              variant="primary"
              onClick={() => {
                setDetail(null);
                navigate('Master Formasi');
              }}
            >
              Kelola di Master Formasi
            </Button>
          </div>
        </Modal>
      )}

      <AddEmployeeModal />
    </>
  );
}
