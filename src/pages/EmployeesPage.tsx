import { useSearchParams } from 'react-router';
import { TabStrip } from '@/components/shared/TabStrip';
import { StatusBadge, type BadgeTone } from '@/components/ui/Badge';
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
import { units as allUnits } from '@/constants/navigation';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';
import { ExcelImportPanel } from '@/features/excel-import/ExcelImportPanel';

const COLUMNS = [
  { label: 'No', className: 'w-11 pl-4 text-center whitespace-nowrap' },
  { label: 'NIP', className: 'w-[104px] whitespace-nowrap' },
  { label: 'Nama Lengkap', className: 'min-w-[170px] whitespace-nowrap' },
  { label: 'Jabatan Struktural', className: 'min-w-[200px]' },
  { label: 'Level', className: 'w-[84px] whitespace-nowrap' },
  { label: 'Unit Kerja', className: 'w-[88px] whitespace-nowrap' },
  { label: 'Fungsional', className: 'w-[92px] whitespace-nowrap' },
  { label: 'Lokasi Kerja', className: 'min-w-[185px]' },
  { label: 'Status Pegawai', className: 'w-[176px] text-center whitespace-nowrap' },
  { label: 'Aksi', className: 'w-12 pr-4 text-center whitespace-nowrap' },
];

function getStatusTone(status: string): BadgeTone {
  const upper = status.toUpperCase();
  if (upper.includes('NONAKTIF')) return 'red';
  if (upper.includes('TETAP')) return 'green';
  if (upper.includes('OUTSOURCE')) return 'gray';
  return 'amber';
}

export function EmployeesPage() {
  const { can, session } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const canImport = can('import:execute');
  const canCreate = can('employees:write');
  const canExport = can('reports:export');
  const activeTab = searchParams.get('tab') === 'import' && canImport ? 'import' : 'daftar';

  const {
    unit,
    setUnit,
    shownEmployees,
    loading,
    loadError,
    meta,
    options,
    query,
    setQuery,
    status,
    setStatus,
    job,
    setJob,
    setDetail,
    setAddingEmployee,
    exportData,
    pagination,
    setPagination,
    pageSize,
    setPageSize,
  } = useWorkforce();

  const scopedOperatorUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const tabs = [
    { id: 'daftar', label: 'Daftar Pegawai', icon: 'users' },
    ...(canImport ? [{ id: 'import', label: 'Import Excel', icon: 'upload' }] : []),
  ];

  const unitOptions = scopedOperatorUnit
    ? [scopedOperatorUnit]
    : Array.from(new Set([...allUnits, ...options.units]));
  const jobOptions = ['Semua Jabatan', ...options.positions];
  const statusOptions = ['Semua Status', ...options.statuses];

  const hasActiveFilters =
    Boolean(query.trim()) ||
    (!scopedOperatorUnit && unit !== allUnits[0]) ||
    job !== 'Semua Jabatan' ||
    status !== 'Semua Status';

  const handleResetFilters = () => {
    if (!scopedOperatorUnit) setUnit(allUnits[0]);
    setQuery('');
    setJob('Semua Jabatan');
    setStatus('Semua Status');
    setPagination(1);
  };

  const handleTabChange = (tabId: string) => {
    if (tabId === 'daftar') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: tabId });
    }
  };

  const startIndex = (pagination - 1) * pageSize;

  return (
    <div className="space-y-3">
      <TabStrip
        ariaLabel="Submenu data pegawai"
        tabs={tabs}
        activeId={activeTab}
        onChange={handleTabChange}
        actions={
          <>
            {canExport && (
              <SecondaryButton onClick={() => void exportData()}>
                <Icon name="download" className="h-3.5! w-3.5!" />
                Ekspor Laporan
              </SecondaryButton>
            )}
            {canCreate && (
              <PrimaryButton onClick={() => setAddingEmployee(true)}>
                <Icon name="plus" className="h-3.5! w-3.5!" />
                Tambah Pegawai
              </PrimaryButton>
            )}
          </>
        }
      />

      {activeTab === 'import' && canImport ? (
        <ExcelImportPanel />
      ) : (
        <Card className="overflow-hidden">
          <div className="ds-filter-toolbar">
            <SearchInput
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPagination(1);
              }}
              placeholder="Cari NIP atau nama pegawai..."
              wrapperClassName="w-full min-w-[270px] md:flex-[1.6]"
            />
            <Select
              label="Filter unit kerja"
              disabled={Boolean(scopedOperatorUnit)}
              value={scopedOperatorUnit || unit}
              onChange={(nextUnit) => {
                setUnit(nextUnit);
                setPagination(1);
              }}
              options={unitOptions}
              className="w-full sm:w-[175px]"
              selectClassName="w-full truncate"
            />
            <Select
              label="Filter jabatan"
              value={job}
              onChange={(nextJob) => {
                setJob(nextJob);
                setPagination(1);
              }}
              options={jobOptions}
              className="w-full sm:w-[205px]"
              selectClassName="w-full truncate"
            />
            <Select
              label="Filter status pegawai"
              value={status}
              onChange={(nextStatus) => {
                setStatus(nextStatus);
                setPagination(1);
              }}
              options={statusOptions}
              className="w-full sm:w-[175px]"
              selectClassName="w-full truncate"
            />
            <Button
              variant="outline"
              disabled={!hasActiveFilters}
              onClick={handleResetFilters}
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
            <LoadingState label="Memuat data pegawai dari database..." />
          ) : (
            <div className="ds-table-scroll">
              <DataTable density="compact" className="min-w-[1040px]">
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
                  {shownEmployees.map((e, idx) => (
                    <tr key={e.id || e.nip}>
                      <td className="pl-4! text-center font-medium text-text-muted tabular-nums">
                        {startIndex + idx + 1}
                      </td>
                      <td className="text-xs font-medium text-text-muted tabular-nums whitespace-nowrap">
                        {e.nip}
                      </td>
                      <td className="font-semibold text-text-primary break-words">{e.name}</td>
                      <td className="max-w-[240px] text-text-primary leading-snug break-words">
                        {e.job}
                      </td>
                      <td className="text-text-muted whitespace-nowrap">{e.level}</td>
                      <td className="font-medium text-text-primary whitespace-nowrap">{e.unit}</td>
                      <td className="text-text-muted whitespace-nowrap">
                        {e.functional || '—'}
                      </td>
                      <td className="max-w-[230px] text-text-primary leading-snug break-words">
                        {e.location}
                      </td>
                      <td className="text-center whitespace-nowrap">
                        <StatusBadge tone={getStatusTone(e.status)}>
                          {e.status}
                        </StatusBadge>
                      </td>
                      <td className="pr-4! text-center whitespace-nowrap">
                        <IconButton
                          icon="moreVertical"
                          size="sm"
                          variant="ghost"
                          iconClassName="h-3.5! w-3.5!"
                          label={`Kelola detail ${e.name}`}
                          title="Lihat detail & kelola pegawai"
                          onClick={() => setDetail(e)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              {!shownEmployees.length && (
                <EmptyState message="Tidak ada pegawai yang cocok dengan filter." />
              )}
            </div>
          )}

          <Pagination
            page={pagination}
            pageSize={meta.pageSize}
            totalItems={meta.total}
            onPageChange={setPagination}
            onPageSizeChange={setPageSize}
          />
        </Card>
      )}
    </div>
  );
}
