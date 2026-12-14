import { useState } from 'react';
import { StatCard } from '@/components/shared/StatCard';
import { StatusBadge } from '@/components/ui/Badge';
import { Button, PrimaryButton, SecondaryButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { Icon } from '@/components/ui/Icon';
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

const COLUMNS = [
  { label: 'No', className: 'w-11 pl-4 text-center whitespace-nowrap' },
  { label: 'Pegawai & NIP', className: 'whitespace-nowrap' },
  { label: 'Unit Asal', className: 'whitespace-nowrap' },
  { label: 'Jabatan Eksternal', className: '' },
  { label: 'Instansi / Kategori', className: '' },
  { label: 'Periode Menjabat', className: 'whitespace-nowrap' },
  { label: 'Status', className: 'text-center whitespace-nowrap' },
  { label: 'Aksi', className: 'w-14 pr-4 text-center whitespace-nowrap' },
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
    exportExternal,
  } = useExternalPositions(notify, triggerRefresh);

  const [pageSize, setPageSize] = useState(10);
  const canWrite = can('external:write');
  const canExport = can('reports:export');
  const scopedUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const visibleItems = filteredItems.slice(startIndex, startIndex + pageSize);

  const unitOptions = scopedUnit
    ? [scopedUnit]
    : [
        'Semua Unit Asal',
        ...Array.from(new Set([...SOTK_UNITS, ...items.map((i) => i.homeUnit)])),
      ];

  return (
    <div className="space-y-3">
      <div className="ds-action-bar">
        <div className="ds-tab-group">
          <span className="ds-tab ds-tab--active">
            <Icon name="globe" className="h-3.5! w-3.5!" />
            Daftar Penugasan Eksternal
          </span>
        </div>
        <div className="ds-action-buttons">
          {canExport && (
            <SecondaryButton onClick={() => void exportExternal()}>
              <Icon name="download" className="h-3.5! w-3.5!" />
              Ekspor Laporan
            </SecondaryButton>
          )}
          {canWrite && (
            <PrimaryButton onClick={() => setIsAddOpen(true)}>
              <Icon name="plus" className="h-3.5! w-3.5!" />
              Tambah Jabatan Luar
            </PrimaryButton>
          )}
        </div>
      </div>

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
        <div className="ds-filter-toolbar">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, NIP, jabatan eksternal, atau No. SK..."
            wrapperClassName="w-full min-w-[270px] md:flex-[1.5]"
          />
          <Select
            label="Kategori instansi"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={['Semua Instansi', 'YPT', 'Instansi Lain']}
            className="w-full sm:w-[170px]"
            selectClassName="w-full"
          />
          <Select
            label="Unit asal pegawai"
            disabled={Boolean(scopedUnit)}
            value={scopedUnit || unitFilter}
            onChange={setUnitFilter}
            options={unitOptions}
            className="w-full sm:w-[175px]"
            selectClassName="w-full truncate"
          />
          <Select
            label="Status penugasan"
            value={statusFilter}
            onChange={setStatusFilter}
            options={['Semua Status', 'Aktif', 'Selesai']}
            className="w-full sm:w-[165px]"
            selectClassName="w-full"
          />
          <Button
            variant="outline"
            disabled={!hasActiveFilters}
            onClick={resetFilters}
            className="w-full shrink-0 sm:w-auto"
          >
            <Icon name="refresh" className="h-3.5! w-3.5!" />
            Reset
          </Button>
        </div>

        {loadError && (
          <div role="alert" className="ds-alert-error mx-4 mt-3">
            {loadError}
          </div>
        )}

        {loading ? (
          <LoadingState label="Memuat penugasan eksternal dari database..." />
        ) : (
          <div className="ds-table-scroll">
            <DataTable density="compact" className="min-w-[900px]">
              <thead>
                <tr>
                  {COLUMNS.map((col) => (
                    <TableHeader key={col.label} className={col.className}>
                      {col.label}
                    </TableHeader>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="pl-4! text-center text-text-secondary tabular-nums">
                      {startIndex + idx + 1}
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="block font-semibold text-text-primary">
                        {item.employeeName}
                      </span>
                      <span className="text-[11px] tabular-nums text-text-secondary">
                        {item.nip}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-text-secondary">{item.homeUnit}</td>
                    <td className="text-text-primary">{item.externalRole}</td>
                    <td>
                      <span className="block text-text-primary">{item.organization}</span>
                      <StatusBadge
                        tone={item.category === 'YPT' ? 'amber' : 'gray'}
                        className="mt-1"
                      >
                        {item.category}
                      </StatusBadge>
                    </td>
                    <td className="whitespace-nowrap text-text-secondary tabular-nums">
                      {formatExternalDate(item.startDate)} – {formatExternalDate(item.endDate)}
                    </td>
                    <td className="text-center whitespace-nowrap">
                      <StatusBadge tone={item.status === 'Aktif' ? 'green' : 'gray'}>
                        {item.status}
                      </StatusBadge>
                    </td>
                    <td className="pr-4! text-center whitespace-nowrap">
                      <IconButton
                        icon="moreVertical"
                        size="sm"
                        variant="ghost"
                        iconClassName="h-3.5! w-3.5!"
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
          pageSize={pageSize}
          totalItems={filteredItems.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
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
