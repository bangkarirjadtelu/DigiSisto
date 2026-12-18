import { useState, type ReactNode } from 'react';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { RemainingRetirementCell } from '@/components/shared/RetirementCells';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { FormField } from '@/components/ui/FormField';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/context/AuthContext';
import {
  EmployeeSearch,
  type SelectableEmployee,
} from '@/features/employees/EmployeeSearch';
import {
  formatHistoryDate,
  type FormationListItem,
  type PositionHistoryRecord,
} from '@/features/formations/useFormationSheet';
import { getHistoryEventMeta } from '@/utils/historyLabels';
import { calculateRetirementSummary } from '@/utils/retirement';

function FormationFieldStat({
  icon,
  label,
  className = '',
  children,
}: {
  icon?: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  if (!icon) {
    return (
      <div className={`min-w-0 ${className}`.trim()}>
        <p className="text-[11px] text-text-secondary">{label}</p>
        <div className="mt-0.5 text-xs font-semibold leading-snug text-text-primary break-words">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className={`flex min-w-0 items-start gap-2.5 ${className}`.trim()}>
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-info-border/70 bg-surface-tint/65 text-primary">
        <Icon name={icon} className="h-3.5! w-3.5!" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] leading-tight text-text-secondary">{label}</p>
        <div className="mt-0.5 text-xs font-semibold leading-snug text-text-primary break-words">
          {children}
        </div>
      </div>
    </div>
  );
}

export function FormationDetailModal({
  selected,
  onClose,
  detailLoading,
  detailTab,
  setDetailTab,
  history,
  actionMode,
  setActionMode,
  selectedCandidate,
  setSelectedCandidate,
  periodLabel,
  setPeriodLabel,
  skNumber,
  setSkNumber,
  actionNote,
  setActionNote,
  keepExistingAssignments,
  setKeepExistingAssignments,
  submitting,
  onAssign,
  onVacate,
  onArchive,
}: {
  selected: FormationListItem | null;
  onClose: () => void;
  detailLoading: boolean;
  detailTab: 'summary' | 'history';
  setDetailTab: (tab: 'summary' | 'history') => void;
  history: PositionHistoryRecord[];
  actionMode: 'replace' | 'assign' | null;
  setActionMode: (mode: 'replace' | 'assign' | null) => void;
  selectedCandidate: SelectableEmployee | null;
  setSelectedCandidate: (emp: SelectableEmployee | null) => void;
  periodLabel: string;
  setPeriodLabel: (v: string) => void;
  skNumber: string;
  setSkNumber: (v: string) => void;
  actionNote: string;
  setActionNote: (v: string) => void;
  keepExistingAssignments: boolean;
  setKeepExistingAssignments: (v: boolean) => void;
  submitting: boolean;
  onAssign: () => Promise<void>;
  onVacate: () => Promise<void>;
  onArchive: () => Promise<void>;
}) {
  const { can } = useAuth();
  const [confirmMode, setConfirmMode] = useState<'vacate' | 'archive' | null>(null);

  if (!selected) return null;

  const canWrite = can('formations:write');
  const isZeroQuota = selected.quota === 0;
  const isFilled = Boolean(selected.employeeId);
  const isActionOpen = Boolean(actionMode && canWrite && !isZeroQuota && !selected.isArchived);
  const retirement = isFilled
    ? calculateRetirementSummary({
        birthDate: selected.employeeBirthDate,
        statusName: selected.employeeStatus,
        functionalLevel: selected.functionalLevel,
      })
    : null;

  const retirementNode = retirement ? (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <RemainingRetirementCell summary={retirement} />
      {retirement.detailLabel !== '—' && (
        <span className="text-[11px] font-normal text-text-secondary">
          ({retirement.detailLabel})
        </span>
      )}
    </div>
  ) : (
    '—'
  );

  const incumbentCard = (
    <div className="rounded-xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex items-center gap-2">
        <Icon name="users" className="h-4! w-4! text-primary" />
        <p className="text-[11px] font-semibold tracking-wide text-text-primary uppercase">
          PEGAWAI YANG MENJABAT SAAT INI
        </p>
      </div>

      {isFilled ? (
        isActionOpen ? (
          <div className="mt-4 space-y-3 text-xs">
            <FormationFieldStat label="Nama Lengkap">
              <span className="font-bold text-text-primary">{selected.employeeName}</span>
            </FormationFieldStat>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3">
              <FormationFieldStat label="NIP">
                <span className="tabular-nums">{selected.nip}</span>
              </FormationFieldStat>
              <FormationFieldStat label="Unit Asal">
                {selected.employeeUnit || selected.unitCode}
              </FormationFieldStat>
              <FormationFieldStat label="Fungsional">
                {selected.functionalLevel || '—'}
              </FormationFieldStat>
              <FormationFieldStat label="Status Pegawai">
                {selected.employeeStatus || '—'}
              </FormationFieldStat>
              <FormationFieldStat label="SK Penempatan">
                {selected.skNumber || '—'}
              </FormationFieldStat>
              <FormationFieldStat label="Usia">
                <span className="tabular-nums">{retirement?.ageLabel || '—'}</span>
              </FormationFieldStat>
            </div>
            <FormationFieldStat label="Sisa Masa Purna">{retirementNode}</FormationFieldStat>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-x-5 gap-y-4 text-xs sm:grid-cols-3">
            <FormationFieldStat icon="user" label="Nama Lengkap">
              <span className="font-bold text-text-primary">{selected.employeeName}</span>
            </FormationFieldStat>
            <FormationFieldStat icon="idCard" label="NIP">
              <span className="tabular-nums">{selected.nip}</span>
            </FormationFieldStat>
            <FormationFieldStat icon="layers" label="Unit Asal">
              {selected.employeeUnit || selected.unitCode}
            </FormationFieldStat>
            <FormationFieldStat icon="award" label="Fungsional">
              {selected.functionalLevel || '—'}
            </FormationFieldStat>
            <FormationFieldStat icon="users" label="Status Pegawai">
              {selected.employeeStatus || '—'}
            </FormationFieldStat>
            <FormationFieldStat icon="fileText" label="SK Penempatan">
              {selected.skNumber || '—'}
            </FormationFieldStat>
            <FormationFieldStat icon="calendar" label="Usia">
              <span className="tabular-nums">{retirement?.ageLabel || '—'}</span>
            </FormationFieldStat>
            <FormationFieldStat icon="hourglass" label="Sisa Masa Purna" className="sm:col-span-2">
              {retirementNode}
            </FormationFieldStat>
          </div>
        )
      ) : (
        <p className="mt-3 text-xs text-text-secondary">
          {isZeroQuota
            ? 'Formasi ini memiliki kuota 0 (FORMASI 0).'
            : 'Posisi saat ini kosong dan siap ditempati oleh pegawai aktif.'}
        </p>
      )}

      {confirmMode && (
        <div className="mt-4">
          <ConfirmationDialog
            title={
              confirmMode === 'vacate'
                ? 'Konfirmasi Pengosongan Formasi'
                : 'Konfirmasi Arsip Formasi Dinamis'
            }
            description={
              confirmMode === 'vacate'
                ? 'Pemangku saat ini akan dicatat keluar di riwayat posisi dan slot formasi menjadi kosong.'
                : 'Formasi dinamis ini akan diarsipkan dari daftar aktif dan dikosongkan.'
            }
            loading={submitting}
            onCancel={() => setConfirmMode(null)}
            onConfirm={async () => {
              if (confirmMode === 'vacate') await onVacate();
              else await onArchive();
              setConfirmMode(null);
            }}
          />
        </div>
      )}

      {canWrite && !selected.isArchived && !isZeroQuota && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={submitting}
              onClick={() => setActionMode(isFilled ? 'replace' : 'assign')}
            >
              {isFilled ? 'Ganti Pegawai' : 'Tempatkan Pegawai'}
            </Button>
            {isFilled && (
              <Button
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => setConfirmMode('vacate')}
              >
                Kosongkan Posisi
              </Button>
            )}
          </div>
          {selected.isExpandable && (
            <Button
              variant="ghost"
              size="sm"
              className="text-danger"
              disabled={submitting}
              onClick={() => setConfirmMode('archive')}
            >
              Arsipkan Formasi
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <Modal
      title={`Detail Formasi · ${selected.code}`}
      wide
      onClose={() => !submitting && onClose()}
    >
      <div className="rounded-xl border border-info-border bg-surface-tint px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-info-border bg-surface text-primary">
              <Icon name="brief" className="h-5! w-5!" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-primary">
                {selected.groupName} · Level {selected.level}
              </p>
              <h3 className="mt-0.5 text-base font-bold text-text-primary">
                {selected.sotkTitle}
              </h3>
              <p className="mt-0.5 text-xs text-text-muted">
                Unit: <strong className="text-text-primary">{selected.unitCode}</strong> · Lokasi
                0337: {selected.location0337}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {selected.isArchived ? (
              <StatusBadge tone="gray">Diarsipkan</StatusBadge>
            ) : isZeroQuota ? (
              <StatusBadge tone="gray">Formasi 0</StatusBadge>
            ) : isFilled ? (
              <StatusBadge tone="green">Sudah Terisi</StatusBadge>
            ) : (
              <StatusBadge tone="amber">Formasi Kosong</StatusBadge>
            )}
          </div>
        </div>
      </div>

      <div className="mt-3 flex gap-5 border-b border-border">
        {[
          { id: 'summary', label: 'Ringkasan Posisi' },
          { id: 'history', label: `Riwayat Pengisi (${history.length})` },
        ].map((tab) => (
          <Button
            key={tab.id}
            variant="unstyled"
            onClick={() => setDetailTab(tab.id as 'summary' | 'history')}
            className={`min-h-9 rounded-none border-b-2 text-xs font-medium ${
              detailTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-text-secondary hover:text-text-primary'
            }`}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      {detailLoading ? (
        <LoadingState label="Memuat detail formasi..." />
      ) : detailTab === 'history' ? (
        <div className="mt-4 max-h-72 overflow-y-auto pr-1">
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-text-secondary">
              Belum ada riwayat penempatan untuk posisi ini.
            </p>
          ) : (
            <ol className="ml-2.5 space-y-3 border-l border-timeline-border pl-4">
              {history.map((entry) => {
                const meta = getHistoryEventMeta(entry.action);
                return (
                  <li key={entry.id} className="relative text-xs">
                    <span className="absolute -left-[20.5px] top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-surface" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                        <span className="font-semibold text-text-primary">
                          {entry.employeeName || 'Formasi Kosong'}
                        </span>
                        {entry.employeeNip && (
                          <span className="text-text-secondary">({entry.employeeNip})</span>
                        )}
                      </div>
                      <span className="text-text-secondary">
                        {entry.periodLabel
                          ? /^\d{4}-\d{2}-\d{2}$/.test(entry.periodLabel)
                            ? formatHistoryDate(entry.periodLabel)
                            : entry.periodLabel
                          : formatHistoryDate(entry.createdAt)}
                      </span>
                    </div>
                    {entry.previousEmployeeName && (
                      <p className="mt-1 text-text-muted">
                        Sebelumnya / Referensi: {entry.previousEmployeeName}
                      </p>
                    )}
                    {entry.note && <p className="mt-1 text-text-secondary">{entry.note}</p>}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      ) : (
        <div
          className={`mt-4 ${
            isActionOpen
              ? 'grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start'
              : 'space-y-4'
          }`}
        >
          {incumbentCard}

          {isActionOpen && (
            <div className="overflow-hidden rounded-xl border border-border bg-surface">
              <div className="border-b border-border bg-surface-tint px-4 py-2.5">
                <p className="text-xs font-semibold text-primary">
                  {isFilled ? 'Ganti Pemangku Jabatan' : 'Tempatkan Pegawai ke Formasi'}
                </p>
              </div>
              <div className="space-y-3 p-4">
                <EmployeeSearch
                  selected={selectedCandidate}
                  onSelect={(emp) => {
                    setSelectedCandidate(emp);
                    setKeepExistingAssignments(false);
                  }}
                  disabled={submitting}
                />
                {selectedCandidate && (
                  <div className="ds-alert-info space-y-2">
                    <p>
                      {selectedCandidate.statusName?.toUpperCase().includes('TPA') ||
                      selectedCandidate.statusName?.toUpperCase().includes('OUTSOURCE')
                        ? 'Pegawai TPA / Outsource otomatis berpindah ke formasi & unit kerja baru (1 lokasi kerja); formasi lamanya otomatis dikosongkan dan riwayat tetap menempel di kedua formasi serta profil pegawai.'
                        : 'Penempatan baru secara default memindahkan posisi & unit kerja pegawai (mengosongkan formasi lama dengan riwayat tetap menempel).'}
                    </p>
                    {selectedCandidate.statusName &&
                      !selectedCandidate.statusName.toUpperCase().includes('TPA') &&
                      !selectedCandidate.statusName.toUpperCase().includes('OUTSOURCE') && (
                        <label className="flex items-center gap-2 font-medium text-text-primary">
                          <Input
                            type="checkbox"
                            disabled={submitting}
                            checked={keepExistingAssignments}
                            onChange={(e) => setKeepExistingAssignments(e.target.checked)}
                            className="min-h-0! h-3.5 w-3.5 shrink-0 p-0!"
                          />
                          Rangkap jabatan / PLT (pertahankan formasi Dosen yang masih aktif)
                        </label>
                      )}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Nomor SK (Opsional)" htmlFor="formation-sk">
                    <Input
                      id="formation-sk"
                      disabled={submitting}
                      value={skNumber}
                      onChange={(e) => setSkNumber(e.target.value)}
                      placeholder="Contoh: SK.042/SDM/I/2026"
                    />
                  </FormField>
                  <FormField label="Tanggal Mulai Tugas / TMT (Opsional)" htmlFor="formation-tmt">
                    <Input
                      id="formation-tmt"
                      type="date"
                      disabled={submitting}
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                    />
                  </FormField>
                </div>
                <FormField label="Catatan mutasi / pengangkatan (opsional)" htmlFor="formation-note">
                  <Input
                    id="formation-note"
                    disabled={submitting}
                    value={actionNote}
                    onChange={(e) => setActionNote(e.target.value)}
                    placeholder="Tambahkan catatan (opsional)..."
                  />
                </FormField>
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={submitting}
                    onClick={() => setActionMode(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!selectedCandidate}
                    loading={submitting}
                    onClick={() => void onAssign()}
                  >
                    Simpan Penempatan
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
