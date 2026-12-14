import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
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
  'Riwayat',
  'Aksi',
];

const SHEET_COLUMN_WIDTHS = [10, 4, 16, 7, 8, 16, 7, 7, 14, 6, 5];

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

  return (
    <>
      <div
        className={
          sheet.expanded
            ? 'fixed inset-0 z-50 overflow-y-auto bg-background p-4 md:p-6'
            : ''
        }
      >
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold">Pengawakan SOTK 0337</h2>
              <p className="text-xs text-text-secondary">
                {sheet.summary.activeFormations.toLocaleString('id-ID')} formasi aktif ·{' '}
                {sheet.summary.filledFormations.toLocaleString('id-ID')} terisi ·{' '}
                {sheet.summary.vacantFormations.toLocaleString('id-ID')} kosong
                {sheet.summary.zeroQuotaFormations > 0
                  ? ` · ${sheet.summary.zeroQuotaFormations} formasi kuota 0`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => sheet.setExpanded(!sheet.expanded)}
              >
                {sheet.expanded ? 'Tutup layar penuh' : 'Layar penuh'}
              </Button>
              {can('reports:export') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void sheet.exportSheet()}
                >
                  <Icon name="download" className="h-4! w-4!" />
                  Ekspor
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-border px-4 py-2.5">
            {[
              { id: 'all', label: 'Semua Formasi', icon: 'grid' },
              { id: 'kosong', label: 'Kosong per Level', icon: 'users' },
              { id: 'rekap', label: 'Rekap Kelompok', icon: 'brief' },
              { id: 'riwayat', label: 'Riwayat Aksi', icon: 'history' },
            ].map((tab) => (
              <Button
                key={tab.id}
                variant="unstyled"
                onClick={() => sheet.setView(tab.id as typeof sheet.view)}
                className={`min-h-9 gap-2 rounded-lg px-3 text-xs font-medium transition ${
                  sheet.view === tab.id
                    ? 'bg-primary-soft text-primary font-semibold'
                    : 'text-text-secondary hover:bg-surface-warm hover:text-text-primary'
                }`}
              >
                <Icon name={tab.icon} className="h-4! w-4!" />
                {tab.label}
              </Button>
            ))}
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
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    sheet.setOccupancyFilter('vacant');
                    sheet.setView('all');
                  }}
                >
                  Tampilkan Semua Formasi Kosong di Tabel
                </Button>
              </div>
            </div>
          )}

          {sheet.view === 'rekap' && (
            <div className="overflow-x-auto p-4">
              <DataTable density="compact">
                <thead className="bg-table-header text-[11px] text-text-muted">
                  <tr>
                    {['Kelompok Posisi', 'Total', 'Terisi', 'Kosong', 'Sifat Kelompok'].map(
                      (h) => (
                        <TableHeader key={h} className="py-2.5 font-semibold">
                          {h}
                        </TableHeader>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {sheet.summary.groupRecap.map((grp) => (
                    <tr key={grp.groupName} className="border-t border-border hover:bg-surface-warm">
                      <td className="font-medium">{grp.groupName}</td>
                      <td>{grp.total}</td>
                      <td className="text-success-text">{grp.filled}</td>
                      <td className="font-semibold text-primary">{grp.vacant}</td>
                      <td>
                        <Badge tone={grp.expandable ? 'green' : 'gray'}>
                          {grp.expandable ? 'Dinamis (Dapat Ditambah)' : 'Tetap SOTK'}
                        </Badge>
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
                  const meta = getHistoryEventMeta(ev.eventType);
                  return (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-warm/60 px-4 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        <span className="font-semibold text-primary">
                          {ev.formationCode || 'SOTK'}
                        </span>
                        <span>· {ev.text}</span>
                      </div>
                      <span className="text-text-secondary">{ev.date}</span>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {sheet.view === 'all' && (
            <>
              <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-4">
                <SearchInput
                  value={sheet.search}
                  onChange={(e) => sheet.setSearch(e.target.value)}
                  placeholder="Cari nama, NIP, kelompok, atau lokasi kerja..."
                  className="min-w-[220px] flex-1"
                />
                <Select
                  label="Kelompok posisi"
                  value={sheet.group}
                  onChange={sheet.setGroup}
                  options={[
                    { value: 'all', label: 'Semua kelompok' },
                    ...sheet.options.groups.map((g) => ({ value: g, label: g })),
                  ]}
                />
                <Select
                  label="Level"
                  value={sheet.levelFilter}
                  onChange={sheet.setLevelFilter}
                  options={[
                    { value: 'all', label: 'Semua level' },
                    ...sheet.options.levels.map((l) => ({ value: l, label: `Level ${l}` })),
                  ]}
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
                />
                <label className="flex items-center gap-1.5 text-xs text-text-secondary">
                  <Input
                    type="checkbox"
                    checked={sheet.includeArchived}
                    onChange={(e) => {
                      sheet.setIncludeArchived(e.target.checked);
                      sheet.setPage(1);
                    }}
                    className="min-h-0! h-3.5 w-3.5 p-0!"
                  />
                  Tampilkan arsip
                </label>
                {sheet.hasActiveFilters && (
                  <Button variant="ghost" size="sm" onClick={sheet.resetFilters}>
                    Reset
                  </Button>
                )}
              </div>

              {sheet.loadError && (
                <div
                  role="alert"
                  className="m-4 rounded-lg border border-toast-border bg-danger-soft px-4 py-3 text-xs text-danger"
                >
                  {sheet.loadError}
                </div>
              )}

              {sheet.loading ? (
                <LoadingState label="Memuat Master Formasi SOTK 0337..." />
              ) : (
                <div className="overflow-x-auto">
                  <DataTable density="sheet">
                    <colgroup>
                      {SHEET_COLUMN_WIDTHS.map((w, idx) => (
                        <col key={idx} style={{ width: `${w}%` }} />
                      ))}
                    </colgroup>
                    <thead className="bg-table-header text-[11px] text-text-muted">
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
                        return (
                          <tr
                            key={row.id}
                            className={`border-t border-border hover:bg-surface-warm ${
                              row.isArchived ? 'opacity-60' : ''
                            }`}
                          >
                            <td className="font-medium break-words">
                              {row.groupName}
                              {row.isExpandable && (
                                <span className="mt-0.5 block text-[10px] text-primary">
                                  Dinamis
                                </span>
                              )}
                            </td>
                            <td className="text-text-muted">{row.level}</td>
                            <td className="break-words text-text-muted">{row.location0337}</td>
                            <td className="break-words">{row.unitCode}</td>
                            <td className="text-[11px] text-text-muted break-all">
                              {row.nip || '—'}
                            </td>
                            <td className="font-medium break-words">
                              {row.employeeName || (
                                <Badge tone={row.quota === 0 ? 'gray' : 'amber'}>
                                  {row.quota === 0 ? 'FORMASI 0' : 'KOSONG'}
                                </Badge>
                              )}
                            </td>
                            <td className="text-text-muted break-words">
                              {row.employeeUnit || (isVacant ? '—' : row.unitCode)}
                            </td>
                            <td className="text-[11px] text-text-muted">
                              {row.functionalLevel || '—'}
                            </td>
                            <td className="text-[11px] break-words">
                              {row.isArchived ? (
                                <Badge tone="gray">Diarsipkan</Badge>
                              ) : (
                                row.employeeStatus || (row.quota === 0 ? 'FORMASI 0' : '—')
                              )}
                            </td>
                            <td className="text-[11px] text-text-secondary">
                              {row.code}
                            </td>
                            <td className="text-center">
                              <IconButton
                                icon="more"
                                size="sm"
                                label={`Kelola formasi ${row.sotkTitle}`}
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
                summaryLabel={`${sheet.meta.total.toLocaleString('id-ID')} posisi formasi`}
                onPageChange={sheet.setPage}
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
        submitting={sheet.submitting}
        onAssign={sheet.submitAssign}
        onVacate={sheet.submitVacate}
        onArchive={sheet.submitArchive}
      />
    </>
  );
}
