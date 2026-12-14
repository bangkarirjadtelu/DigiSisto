import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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

  return (
    <Modal
      title={`Detail Formasi · ${selected.code}`}
      wide
      onClose={() => !submitting && onClose()}
    >
      <div className="rounded-xl bg-surface-tint p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-primary">
              {selected.groupName} · Level {selected.level}
            </p>
            <h3 className="mt-1 text-base font-semibold">{selected.sotkTitle}</h3>
            <p className="mt-1 text-xs text-text-muted">
              Unit: <strong>{selected.unitCode}</strong> · Lokasi 0337: {selected.location0337}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {selected.isArchived ? (
              <Badge tone="gray">Diarsipkan</Badge>
            ) : isZeroQuota ? (
              <Badge tone="gray">Formasi 0</Badge>
            ) : isFilled ? (
              <Badge tone="green">Sudah Terisi</Badge>
            ) : (
              <Badge tone="amber">Formasi Kosong</Badge>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-5 border-b border-border">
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
        <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
          {history.length === 0 ? (
            <p className="py-6 text-center text-xs text-text-secondary">
              Belum ada riwayat penempatan untuk posisi ini.
            </p>
          ) : (
            <ol className="space-y-3 border-l border-border pl-4">
              {history.map((entry) => {
                const meta = getHistoryEventMeta(entry.action);
                return (
                  <li key={entry.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-primary" />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <span className="font-semibold text-text-primary">
                          {entry.employeeName || 'Formasi Kosong'}
                        </span>
                        {entry.employeeNip && (
                          <span className="text-text-secondary">({entry.employeeNip})</span>
                        )}
                      </div>
                      <span className="text-text-secondary">
                        {entry.periodLabel || formatHistoryDate(entry.createdAt)}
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
        <div className="mt-4 space-y-4">
          <div className="rounded-xl border border-border p-4">
            <p className="mb-3 text-[11px] font-semibold text-text-secondary">
              PEGAWAI YANG MENJABAT SAAT INI
            </p>
            {isFilled ? (
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-text-secondary">Nama Lengkap</p>
                  <p className="mt-0.5 font-semibold">{selected.employeeName}</p>
                </div>
                <div>
                  <p className="text-text-secondary">NIP</p>
                  <p className="mt-0.5 font-medium">{selected.nip}</p>
                </div>
                <div>
                  <p className="text-text-secondary">Unit Asal</p>
                  <p className="mt-0.5 font-medium">{selected.employeeUnit || selected.unitCode}</p>
                </div>
                <div>
                  <p className="text-text-secondary">Fungsional</p>
                  <p className="mt-0.5 font-medium">{selected.functionalLevel || '—'}</p>
                </div>
                <div>
                  <p className="text-text-secondary">Status Pegawai</p>
                  <p className="mt-0.5 font-medium">{selected.employeeStatus || '—'}</p>
                </div>
                <div>
                  <p className="text-text-secondary">SK Penempatan</p>
                  <p className="mt-0.5 font-medium">{selected.skNumber || '—'}</p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-text-secondary">
                {isZeroQuota
                  ? 'Formasi ini memiliki kuota 0 (FORMASI 0).'
                  : 'Posisi saat ini kosong dan siap ditempati oleh pegawai aktif.'}
              </p>
            )}
          </div>

          {actionMode && canWrite && !isZeroQuota && !selected.isArchived && (
            <div className="space-y-3 rounded-xl border border-border bg-surface-warm/60 p-4">
              <p className="text-xs font-semibold text-primary">
                {isFilled ? 'Ganti Pemangku Jabatan' : 'Tempatkan Pegawai ke Formasi'}
              </p>
              <EmployeeSearch
                selected={selectedCandidate}
                onSelect={setSelectedCandidate}
                disabled={submitting}
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  disabled={submitting}
                  value={skNumber}
                  onChange={(e) => setSkNumber(e.target.value)}
                  placeholder="Nomor SK (opsional)"
                />
                <Input
                  disabled={submitting}
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  placeholder="Periode / TMT (mis. Jan 2026)"
                />
              </div>
              <Input
                disabled={submitting}
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="Catatan mutasi / pengangkatan (opsional)"
              />
              <div className="flex justify-end gap-2">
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
          )}

          {confirmMode && (
            <div className="rounded-xl border border-toast-border bg-danger-soft p-4 text-xs">
              <p className="font-semibold text-danger">
                {confirmMode === 'vacate'
                  ? 'Konfirmasi Pengosongan Formasi'
                  : 'Konfirmasi Arsip Formasi Dinamis'}
              </p>
              <p className="mt-1 text-text-muted">
                {confirmMode === 'vacate'
                  ? 'Pemangku saat ini akan dicatat keluar di riwayat posisi dan slot formasi menjadi kosong.'
                  : 'Formasi dinamis ini akan diarsipkan dari daftar aktif dan dikosongkan.'}
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => setConfirmMode(null)}
                >
                  Batal
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  loading={submitting}
                  onClick={async () => {
                    if (confirmMode === 'vacate') await onVacate();
                    else await onArchive();
                    setConfirmMode(null);
                  }}
                >
                  Ya, Lanjutkan
                </Button>
              </div>
            </div>
          )}

          {canWrite && !selected.isArchived && !isZeroQuota && (
            <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3">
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
      )}
    </Modal>
  );
}
