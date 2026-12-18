import { EmployeeAgeCell, RemainingRetirementCell } from '@/components/shared/RetirementCells';
import { TabStrip } from '@/components/shared/TabStrip';
import { StatusBadge } from '@/components/ui/Badge';
import { Button, PrimaryButton, SecondaryButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';
import { FormationAddModal } from '@/features/formations/FormationAddModal';
import { FormationDetailModal } from '@/features/formations/FormationDetailModal';
import { useFormationSheet } from '@/features/formations/useFormationSheet';
import type { Position } from '@/types/workforce';
import { getHistoryEventMeta } from '@/utils/historyLabels';
import {
  RETIREMENT_FILTER_OPTIONS,
  calculateRetirementSummary,
  type RetirementFilterKey,
} from '@/utils/retirement';

const SHEET_COLUMN_LABELS = [
  'Kelp Posisi',
  'Level',
  'Lokasi 0337',
  'Unit Posisi',
  'NIP',
  'Nama',
  'Unit Pegawai',
  'Fungsional',
  'Status',
  'Usia',
  'Sisa Masa Purna',
  'Aksi',
];

const FORMATION_TABS = [
  { id: 'all', label: 'Semua Formasi', icon: 'grid' },
  { id: 'kosong', label: 'Kosong per Level', icon: 'users' },
  { id: 'rekap', label: 'Rekap Kelompok', icon: 'brief' },
  { id: 'riwayat', label: 'Riwayat Aksi', icon: 'history' },
];

export function FormationSheet({
  positions: _positions,
  onDetail: _onDetail,
}: {
  positions?: Position[];
  onDetail?: (p: Position) => void;
}) {
  const { can, session } = useAuth();
  const { notify, triggerRefresh } = useWorkforce();
  const sheet = useFormationSheet(notify, triggerRefresh);

  const scopedOperatorUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const canCreate = can('formations:write');
  const canExport = can('reports:export');

  return (
    <>
      <div
        className={
          sheet.expanded
            ? 'fixed inset-0 z-50 overflow-y-auto bg-background p-3 sm:p-4 md:p-6'
            : 'space-y-3'
        }
      >
        <TabStrip
          ariaLabel="Submenu master formasi"
          tabs={FORMATION_TABS}
          activeId={sheet.view}
          onChange={(tabId) => sheet.setView(tabId as typeof sheet.view)}
          actions={
            <>
              <SecondaryButton onClick={() => sheet.setExpanded(!sheet.expanded)}>
                {sheet.expanded ? 'Tutup Layar Penuh' : 'Layar Penuh'}
              </SecondaryButton>
              {canExport && (
                <SecondaryButton onClick={() => void sheet.exportSheet()}>
                  <Icon name="download" className="h-3.5! w-3.5!" />
                  Ekspor Laporan
                </SecondaryButton>
              )}
              {canCreate && (
                <PrimaryButton onClick={sheet.openAddModal}>
                  <Icon name="plus" className="h-3.5! w-3.5!" />
                  Tambah Formasi
                </PrimaryButton>
              )}
            </>
          }
        />

        <Card className="overflow-hidden">
          <div className="ds-card-header">
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Pengawakan SOTK 0337</h2>
              <p className="text-xs text-text-secondary">
                {sheet.summary.activeFormations.toLocaleString('id-ID')} formasi aktif ·{' '}
                {sheet.summary.filledFormations.toLocaleString('id-ID')} terisi ·{' '}
                {sheet.summary.vacantFormations.toLocaleString('id-ID')} kosong
                {sheet.summary.zeroQuotaFormations > 0
                  ? ` · ${sheet.summary.zeroQuotaFormations} formasi kuota 0`
                  : ''}
              </p>
            </div>
            {sheet.view === 'all' && (
              <div className="flex flex-wrap items-center gap-3">
                {sheet.hasActiveFilters && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={sheet.resetFilters}
                    className="min-h-7! px-2.5 text-xs"
                  >
                    <Icon name="refresh" className="h-3.5! w-3.5!" />
                    Reset Filter
                  </Button>
                )}
                <label
                  className={`flex items-center gap-1.5 text-xs ${
                    (sheet.summary.archivedFormations ?? 0) === 0 && !sheet.includeArchived
                      ? 'cursor-not-allowed text-text-secondary opacity-70'
                      : 'text-text-muted'
                  }`}
                  title={
                    (sheet.summary.archivedFormations ?? 0) === 0
                      ? 'Belum ada formasi dinamis yang diarsipkan'
                      : 'Sertakan formasi yang diarsipkan dalam daftar'
                  }
                >
                  <Input
                    type="checkbox"
                    disabled={(sheet.summary.archivedFormations ?? 0) === 0 && !sheet.includeArchived}
                    checked={sheet.includeArchived}
                    onChange={(e) => {
                      sheet.setIncludeArchived(e.target.checked);
                      sheet.setPage(1);
                    }}
                    className="min-h-0! h-3.5 w-3.5 p-0!"
                  />
                  Tampilkan arsip ({(sheet.summary.archivedFormations ?? 0).toLocaleString('id-ID')})
                </label>
              </div>
            )}
          </div>

          {sheet.view === 'kosong' && (
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {sheet.summary.vacantByLevel.map((item) => (
                  <Card key={item.level} className="p-4">
                    <p className="text-xs text-text-secondary">Level {item.level}</p>
                    <p className="mt-1 text-2xl font-semibold text-primary">
                      {item.count.toLocaleString('id-ID')}
                    </p>
                    <p className="mt-1 text-[11px] text-text-muted">Formasi belum terisi</p>
                  </Card>
                ))}
              </div>
              <div className="flex justify-end">
                <SecondaryButton
                  size="sm"
                  onClick={() => {
                    sheet.setOccupancyFilter('vacant');
                    sheet.setView('all');
                  }}
                >
                  Tampilkan Semua Formasi Kosong di Tabel
                </SecondaryButton>
              </div>
            </div>
          )}

          {sheet.view === 'rekap' && (
            <div className="ds-table-scroll">
              <DataTable density="compact">
                <thead>
                  <tr>
                    {['Kelompok Posisi', 'Total', 'Terisi', 'Kosong', 'Sifat Kelompok'].map(
                      (h) => (
                        <TableHeader key={h}>{h}</TableHeader>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {sheet.summary.groupRecap.map((grp) => (
                    <tr key={grp.groupName}>
                      <td className="font-semibold text-text-primary">{grp.groupName}</td>
                      <td className="tabular-nums">{grp.total}</td>
                      <td className="tabular-nums text-success-text">{grp.filled}</td>
                      <td className="font-semibold tabular-nums text-primary">{grp.vacant}</td>
                      <td>
                        <StatusBadge tone={grp.expandable ? 'green' : 'gray'}>
                          {grp.expandable ? 'Dinamis (Dapat Ditambah)' : 'Tetap SOTK'}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </div>
          )}

          {sheet.view === 'riwayat' && (
            <div className="space-y-2.5 p-4">
              {sheet.events.length === 0 ? (
                <EmptyState message="Belum ada aktivitas perubahan formasi tercatat." />
              ) : (
                sheet.events.map((ev) => {
                  const evMeta = getHistoryEventMeta(ev.eventType);
                  return (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-warm/60 px-4 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={evMeta.tone}>{evMeta.label}</StatusBadge>
                        <span className="font-semibold text-primary">
                          {ev.formationCode || 'SOTK'}
                        </span>
                        <span className="text-text-primary">· {ev.text}</span>
                      </div>
                      <span className="text-text-secondary tabular-nums">{ev.date}</span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {sheet.view === 'all' && (
            <>
              <div className="ds-filter-toolbar">
                <SearchInput
                  value={sheet.search}
                  onChange={(e) => sheet.setSearch(e.target.value)}
                  placeholder="Cari nama, NIP, kelompok, atau lokasi..."
                  wrapperClassName="w-full md:min-w-[165px]! md:flex-[1.2]!"
                />
                <Select
                  label="Kelompok posisi"
                  value={sheet.group}
                  onChange={sheet.setGroup}
                  options={[
                    { value: 'all', label: 'Semua kelompok' },
                    ...sheet.options.groups.map((g) => ({ value: g, label: g })),
                  ]}
                  className="w-full sm:w-[145px]"
                  selectClassName="w-full truncate"
                />
                <Select
                  label="Level"
                  value={sheet.levelFilter}
                  onChange={sheet.setLevelFilter}
                  options={[
                    { value: 'all', label: 'Semua level' },
                    ...sheet.options.levels.map((l) => ({ value: l, label: `Level ${l}` })),
                  ]}
                  className="w-full sm:w-[115px]"
                  selectClassName="w-full"
                />
                <Select
                  label="Unit posisi"
                  disabled={Boolean(scopedOperatorUnit)}
                  value={scopedOperatorUnit || sheet.unitFilter}
                  onChange={sheet.setUnitFilter}
                  options={
                    scopedOperatorUnit
                      ? [{ value: scopedOperatorUnit, label: scopedOperatorUnit }]
                      : [
                          { value: 'all', label: 'Semua unit' },
                          ...sheet.options.units.map((u) => ({ value: u, label: u })),
                        ]
                  }
                  className="w-full sm:w-[125px]"
                  selectClassName="w-full truncate"
                />
                <Select
                  label="Keterisian"
                  value={sheet.occupancyFilter}
                  onChange={(v) =>
                    sheet.setOccupancyFilter(v as 'all' | 'filled' | 'vacant' | 'zero')
                  }
                  options={[
                    { value: 'all', label: 'Semua status isi' },
                    { value: 'filled', label: 'Terisi' },
                    { value: 'vacant', label: 'Kosong' },
                    { value: 'zero', label: 'Formasi 0' },
                  ]}
                  className="w-full sm:w-[135px]"
                  selectClassName="w-full truncate"
                />
                <Select
                  label="Masa purna"
                  value={sheet.retirementFilter}
                  onChange={(v) => sheet.setRetirementFilter(v as RetirementFilterKey)}
                  options={RETIREMENT_FILTER_OPTIONS}
                  className="w-full sm:w-[145px]"
                  selectClassName="w-full truncate"
                />
                <Select
                  label="Status kepegawaian"
                  value={sheet.statusFilter}
                  onChange={sheet.setStatusFilter}
                  options={[
                    { value: 'all', label: 'Semua Status Pegawai' },
                    ...sheet.options.statuses.map((s) => ({ value: s, label: s })),
                  ]}
                  className="w-full sm:w-[165px]"
                  selectClassName="w-full truncate"
                />
              </div>

              {sheet.loadError && (
                <div role="alert" className="ds-alert-error m-4">
                  {sheet.loadError}
                </div>
              )}

              {sheet.loading ? (
                <LoadingState label="Memuat Master Formasi SOTK 0337..." />
              ) : (
                <div className="ds-table-scroll">
                  <DataTable density="sheet" className="ds-sheet-table table-fixed min-w-[980px]">
                    <colgroup>
                      {SHEET_COLUMN_LABELS.map((_, idx) => (
                        <col key={idx} />
                      ))}
                    </colgroup>
                    <thead>
                      <tr>
                        {SHEET_COLUMN_LABELS.map((label, idx) => (
                          <TableHeader
                            key={label}
                            className={idx === SHEET_COLUMN_LABELS.length - 1 ? 'text-center' : ''}
                          >
                            {label}
                          </TableHeader>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {sheet.items.map((row) => {
                        const isVacant = !row.employeeId && row.quota > 0;
                        const hasOccupant = Boolean(row.employeeName);
                        const retirement = hasOccupant
                          ? calculateRetirementSummary({
                              birthDate: row.employeeBirthDate,
                              statusName: row.employeeStatus,
                              functionalLevel: row.functionalLevel,
                            })
                          : null;
                        return (
                          <tr
                            key={row.id}
                            className={row.isArchived ? 'opacity-60' : undefined}
                          >
                            <td className="font-semibold text-text-primary break-words" title={`Kode SOTK: ${row.code}`}>
                              {row.groupName}
                              {row.isExpandable && (
                                <span className="mt-0.5 block text-[10px] font-medium text-primary">
                                  Dinamis
                                </span>
                              )}
                            </td>
                            <td className="text-text-secondary">{row.level}</td>
                            <td className="break-words text-text-secondary">{row.location0337}</td>
                            <td className="break-words text-text-primary">{row.unitCode}</td>
                            <td className="text-[11px] tabular-nums text-text-secondary whitespace-nowrap">
                              {row.nip || '—'}
                            </td>
                            <td className="font-semibold text-text-primary break-words">
                              {row.employeeName || (
                                <StatusBadge tone={row.quota === 0 ? 'gray' : 'amber'}>
                                  {row.quota === 0 ? 'FORMASI 0' : 'KOSONG'}
                                </StatusBadge>
                              )}
                            </td>
                            <td className="text-text-secondary break-words">
                              {row.employeeUnit || (isVacant ? '—' : row.unitCode)}
                            </td>
                            <td className="text-[11px] text-text-secondary">
                              {row.functionalLevel || '—'}
                            </td>
                            <td className="text-[11px] break-words">
                              {row.isArchived ? (
                                <StatusBadge tone="gray">Diarsipkan</StatusBadge>
                              ) : row.employeeStatus ? (
                                <StatusBadge tone="green">{row.employeeStatus}</StatusBadge>
                              ) : row.quota === 0 ? (
                                'FORMASI 0'
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="text-center whitespace-nowrap">
                              {retirement ? (
                                <EmployeeAgeCell summary={retirement} />
                              ) : (
                                <span className="text-text-secondary">—</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap">
                              {retirement ? (
                                <RemainingRetirementCell summary={retirement} />
                              ) : (
                                <span className="text-text-secondary">—</span>
                              )}
                            </td>
                            <td className="text-center">
                              <IconButton
                                icon="moreVertical"
                                size="sm"
                                variant="ghost"
                                iconClassName="h-3.5! w-3.5!"
                                label={`Kelola formasi ${row.sotkTitle}`}
                                title="Detail, penempatan, & riwayat formasi"
                                onClick={() => void sheet.openDetail(row)}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </DataTable>
                  {!sheet.items.length && (
                    <EmptyState message="Tidak ada posisi formasi yang cocok dengan filter." />
                  )}
                </div>
              )}

              <Pagination
                page={sheet.meta.page}
                pageSize={sheet.meta.pageSize}
                totalItems={sheet.meta.total}
                onPageChange={sheet.setPage}
                onPageSizeChange={sheet.setPageSize}
              />
            </>
          )}
        </Card>
      </div>

      <FormationAddModal
        open={sheet.adding}
        onClose={() => sheet.setAdding(false)}
        newGroup={sheet.newGroup}
        newLevel={sheet.newLevel}
        newUnitCode={sheet.newUnitCode}
        setNewUnitCode={sheet.setNewUnitCode}
        newSotkTitle={sheet.newSotkTitle}
        setNewSotkTitle={sheet.setNewSotkTitle}
        newLocation={sheet.newLocation}
        setNewLocation={sheet.setNewLocation}
        newEmployee={sheet.newEmployee}
        setNewEmployee={sheet.setNewEmployee}
        applyTemplate={sheet.applyTemplate}
        onSubmit={sheet.submitCreateFormation}
        submitting={sheet.submitting}
      />

      <FormationDetailModal
        selected={sheet.selected}
        onClose={() => sheet.setSelected(null)}
        detailLoading={sheet.detailLoading}
        detailTab={sheet.detailTab}
        setDetailTab={sheet.setDetailTab}
        history={sheet.selectedHistory}
        actionMode={sheet.actionMode}
        setActionMode={sheet.setActionMode}
        selectedCandidate={sheet.selectedCandidate}
        setSelectedCandidate={sheet.setSelectedCandidate}
        periodLabel={sheet.periodLabel}
        setPeriodLabel={sheet.setPeriodLabel}
        skNumber={sheet.skNumber}
        setSkNumber={sheet.setSkNumber}
        actionNote={sheet.actionNote}
        setActionNote={sheet.setActionNote}
        keepExistingAssignments={sheet.keepExistingAssignments}
        setKeepExistingAssignments={sheet.setKeepExistingAssignments}
        submitting={sheet.submitting}
        onAssign={sheet.submitAssign}
        onVacate={sheet.submitVacate}
        onArchive={sheet.submitArchive}
      />
    </>
  );
}
