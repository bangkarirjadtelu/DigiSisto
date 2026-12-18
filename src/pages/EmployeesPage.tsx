import { useSearchParams } from 'react-router';
import { EmployeeAgeCell, RemainingRetirementCell } from '@/components/shared/RetirementCells';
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
import {
  RETIREMENT_FILTER_OPTIONS,
  calculateRetirementSummary,
  type RetirementFilterKey,
} from '@/utils/retirement';

const COLUMNS = [
  { label: 'No', className: 'text-center' },
  { label: 'NIP', className: '' },
  { label: 'Nama Lengkap', className: '' },
  { label: 'L/P', className: 'text-center' },
  { label: 'Jabatan Struktural', className: '' },
  { label: 'Level', className: '' },
  { label: 'Unit Kerja', className: '' },
  { label: 'Fungsional', className: '' },
  { label: 'Lokasi Kerja', className: '' },
  { label: 'Status Pegawai', className: 'text-center' },
  { label: 'Usia', className: 'text-center' },
  { label: 'Sisa Masa Purna', className: '' },
  { label: 'Aksi', className: 'text-center' },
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
    retirementFilter,
    setRetirementFilter,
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
  const statusOptions = [
    { value: 'Semua Status', label: 'Semua Status Pegawai' },
    ...options.statuses.map((s) => ({ value: s, label: s })),
  ];

  const hasActiveFilters =
    Boolean(query.trim()) ||
    (!scopedOperatorUnit && unit !== allUnits[0]) ||
    job !== 'Semua Jabatan' ||
    status !== 'Semua Status' ||
    retirementFilter !== 'all';

  const handleResetFilters = () => {
    if (!scopedOperatorUnit) setUnit(allUnits[0]);
    setQuery('');
    setJob('Semua Jabatan');
    setStatus('Semua Status');
    setRetirementFilter('all');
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
            <Select
              label="Filter masa purna"
              value={retirementFilter}
              onChange={(nextRetirement) => {
                setRetirementFilter(nextRetirement as RetirementFilterKey);
                setPagination(1);
              }}
              options={RETIREMENT_FILTER_OPTIONS}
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
              <DataTable density="sheet" className="ds-employees-table table-fixed min-w-[980px]">
                <colgroup>
                  {COLUMNS.map((col) => (
                    <col key={col.label} />
                  ))}
                </colgroup>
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
                  {shownEmployees.map((e, idx) => {
                    const retirement = calculateRetirementSummary({
                      birthDate: e.birthDate,
                      statusName: e.status,
                      functionalLevel: e.functional,
                    });
                    return (
                      <tr key={e.id || e.nip}>
                        <td className="text-center font-medium text-text-muted tabular-nums">
                          {startIndex + idx + 1}
                        </td>
                        <td className="text-[11px] font-medium text-text-muted tabular-nums break-words">
                          {e.nip}
                        </td>
                        <td className="font-semibold text-text-primary break-words">{e.name}</td>
                        <td
                          className="text-center font-medium text-text-secondary"
                          title={
                            e.gender === 'L'
                              ? 'Laki-laki'
                              : e.gender === 'P'
                                ? 'Perempuan'
                                : undefined
                          }
                        >
                          {e.gender || '—'}
                        </td>
                        <td className="text-text-primary leading-snug break-words">
                          {e.job}
                        </td>
                        <td className="text-text-muted leading-snug break-words">{e.level}</td>
                        <td className="font-medium text-text-primary break-words">{e.unit}</td>
                        <td className="text-text-muted break-words">
                          {e.functional || '—'}
                        </td>
                        <td className="text-text-primary leading-snug break-words">
                          {e.location}
                        </td>
                        <td className="text-center">
                          <StatusBadge tone={getStatusTone(e.status)}>
                            {e.status}
                          </StatusBadge>
                        </td>
                        <td className="text-center">
                          <EmployeeAgeCell summary={retirement} />
                        </td>
                        <td>
                          <RemainingRetirementCell summary={retirement} />
                        </td>
                        <td className="text-center">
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
                    );
                  })}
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
