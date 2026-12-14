import { StatCard } from '@/components/shared/StatCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { SOTK_UNITS } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';
import {
  ExternalPositionDetailModal,
  ExternalPositionFormModal,
} from '@/features/external-positions/ExternalPositionModal';
import {
  formatExternalDate,
  useExternalPositions,
} from '@/features/external-positions/useExternalPositions';

const PAGE_SIZE = 5;

const COLUMNS = [
  { label: 'Pegawai & NIP', className: 'pl-4 whitespace-nowrap' },
  { label: 'Unit Asal', className: 'whitespace-nowrap' },
  { label: 'Jabatan Eksternal', className: '' },
  { label: 'Instansi / Kategori', className: '' },
  { label: 'Periode Menjabat', className: 'whitespace-nowrap' },
  { label: 'Status', className: 'text-center whitespace-nowrap' },
  { label: 'Aksi', className: 'pr-4 text-center whitespace-nowrap' },
];

export function ExternalPositionsView() {
  const { can, session } = useAuth();
  const { notify, triggerRefresh } = useWorkforce();
  const {
    items,
    filteredItems,
    loading,
    loadError,
    submitting,
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    unitFilter,
    setUnitFilter,
    page,
    setPage,
    hasActiveFilters,
    resetFilters,
    selected,
    setSelected,
    editing,
    setEditing,
    isAddOpen,
    setIsAddOpen,
    addAssignment,
    updateAssignment,
    finishAssignment,
    deleteAssignment,
    activeCount,
    activeYptCount,
    activeOtherCount,
  } = useExternalPositions(notify, triggerRefresh);

  const canWrite = can('external:write');
  const scopedUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleItems = filteredItems.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const unitOptions = scopedUnit
    ? [scopedUnit]
    : [
        'Semua Unit Asal',
        ...Array.from(new Set([...SOTK_UNITS, ...items.map((i) => i.homeUnit)])),
      ];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <StatCard
          compact
          label="Penugasan Eksternal Aktif"
          value={activeCount}
          description="Dosen / pegawai sedang menjabat di luar Tel-U"
          icon="globe"
          tone="primary"
        />
        <StatCard
          compact
          label="Menjabat di Yayasan (YPT)"
          value={activeYptCount}
          description="Penugasan aktif di lingkungan YPT"
          icon="building"
          tone="green"
        />
        <StatCard
          compact
          label="Instansi / Lembaga Lain"
          value={activeOtherCount}
          description="Kementerian, LLDIKTI, dan mitra eksternal"
          icon="brief"
          tone="amber"
        />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIP, jabatan eksternal, instansi, atau No. SK..."
            className="min-w-[220px] flex-1"
          />
          <Select
            label="Kategori instansi"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={['Semua Instansi', 'YPT', 'Instansi Lain']}
          />
          <Select
            label="Unit asal pegawai"
            disabled={Boolean(scopedUnit)}
            value={scopedUnit || unitFilter}
            onChange={setUnitFilter}
            options={unitOptions}
          />
          <Select
            label="Status penugasan"
            value={statusFilter}
            onChange={setStatusFilter}
            options={['Semua Status', 'Aktif', 'Selesai']}
          />
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Reset filter
            </Button>
          )}
        </div>

        {loadError && (
          <div
            role="alert"
            className="mx-4 mb-3 rounded-lg border border-toast-border bg-danger-soft px-4 py-2.5 text-xs text-danger"
          >
            {loadError}
          </div>
        )}

        {loading ? (
          <LoadingState label="Memuat penugasan eksternal dari database..." />
        ) : (
          <div className="overflow-x-auto">
            <DataTable density="compact">
              <thead className="bg-table-header text-[11px] text-text-muted">
                <tr>
                  {COLUMNS.map((col) => (
                    <TableHeader
                      key={col.label}
                      className={`py-2.5 font-semibold ${col.className}`}
                    >
                      {col.label}
                    </TableHeader>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => (
                  <tr key={item.id} className="border-t border-border hover:bg-surface-warm">
                    <td className="pl-4! whitespace-nowrap">
                      <span className="block font-medium text-text-primary">
                        {item.employeeName}
                      </span>
                      <span className="text-[11px] tabular-nums text-text-secondary">
                        {item.nip}
                      </span>
                    </td>
                    <td className="whitespace-nowrap font-medium">{item.homeUnit}</td>
                    <td>{item.externalRole}</td>
                    <td>
                      <span className="block">{item.organization}</span>
                      <Badge
                        tone={item.category === 'YPT' ? 'amber' : 'gray'}
                        className="mt-1"
                      >
                        {item.category}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap text-text-secondary">
                      {formatExternalDate(item.startDate)} – {formatExternalDate(item.endDate)}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <Badge tone={item.status === 'Aktif' ? 'green' : 'gray'}>
                        {item.status}
                      </Badge>
                    </td>
                    <td className="pr-4! text-center whitespace-nowrap">
                      <IconButton
                        icon="eye"
                        size="sm"
                        iconClassName="h-4! w-4!"
                        label={`Detail jabatan eksternal ${item.employeeName}`}
                        title="Detail & aksi"
                        onClick={() => setSelected(item)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            {!filteredItems.length && (
              <EmptyState message="Tidak ada data jabatan eksternal yang sesuai filter." />
            )}
          </div>
        )}

        <Pagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={filteredItems.length}
          summaryLabel={`${filteredItems.length} penugasan eksternal`}
          onPageChange={setPage}
        />
      </Card>

      {selected && (
        <ExternalPositionDetailModal
          item={selected}
          canWrite={canWrite}
          submitting={submitting}
          onClose={() => setSelected(null)}
          onEdit={() => {
            setEditing(selected);
            setSelected(null);
          }}
          onFinish={() => finishAssignment(selected.id)}
          onDelete={() => deleteAssignment(selected.id)}
        />
      )}

      {(isAddOpen || editing) && canWrite && (
        <ExternalPositionFormModal
          initial={editing}
          submitting={submitting}
          onClose={() => {
            if (submitting) return;
            setIsAddOpen(false);
            setEditing(null);
          }}
          onSave={async (payload, existingId) => {
            if (existingId) {
              return updateAssignment({ ...payload, id: existingId });
            }
            return addAssignment(payload);
          }}
        />
      )}
    </div>
  );
}
