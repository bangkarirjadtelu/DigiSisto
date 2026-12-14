import { useSearchParams } from 'react-router';
import { TabStrip } from '@/components/shared/TabStrip';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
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
  { label: 'NIP', className: 'pl-4 whitespace-nowrap' },
  { label: 'Nama Lengkap', className: 'whitespace-nowrap' },
  { label: 'Jabatan Struktural', className: '' },
  { label: 'Level', className: 'whitespace-nowrap' },
  { label: 'Unit Kerja', className: 'whitespace-nowrap' },
  { label: 'Fungsional', className: 'whitespace-nowrap' },
  { label: 'Lokasi Kerja', className: '' },
  { label: 'Status Pegawai', className: 'text-center whitespace-nowrap' },
  { label: 'Aksi', className: 'pr-4 text-center whitespace-nowrap' },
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
    pagination,
    setPagination,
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

  return (
    <div className="space-y-3">
      {tabs.length > 1 && (
        <TabStrip
          ariaLabel="Submenu data pegawai"
          tabs={tabs}
          activeId={activeTab}
          onChange={handleTabChange}
        />
      )}

      {activeTab === 'import' && canImport ? (
        <ExcelImportPanel />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2.5 p-4">
            <SearchInput
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPagination(1);
              }}
              placeholder="Cari NIP atau nama pegawai..."
              className="w-full min-w-[200px] flex-1"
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
              className="w-full sm:w-[190px]"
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
              className="w-full sm:w-[210px] xl:w-[230px]"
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
              className="w-full sm:w-[190px]"
              selectClassName="w-full truncate"
            />
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={handleResetFilters}>
                Reset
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
            <LoadingState label="Memuat data pegawai dari database..." />
          ) : (
            <div className="overflow-x-auto">
              <DataTable density="compact" className="table-fixed">
                <colgroup>
                  <col className="w-[9%]" />
                  <col className="w-[14%]" />
                  <col className="w-[17%]" />
                  <col className="w-[7%]" />
                  <col className="w-[7%]" />
                  <col className="w-[8%]" />
                  <col className="w-[15%]" />
                  <col className="w-[17%]" />
                  <col className="w-[6%]" />
                </colgroup>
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
                  {shownEmployees.map((e) => (
                    <tr
                      key={e.id || e.nip}
                      className="border-t border-border hover:bg-surface-warm"
                    >
                      <td className="pl-4! text-[11px] text-text-muted break-all">{e.nip}</td>
                      <td className="font-medium break-words">{e.name}</td>
                      <td className="break-words text-text-muted">{e.job}</td>
                      <td className="text-text-muted">{e.level}</td>
                      <td className="text-text-muted break-words">{e.unit}</td>
                      <td className="text-[11px] text-text-muted break-words">
                        {e.functional || '—'}
                      </td>
                      <td className="text-text-muted break-words">{e.location}</td>
                      <td className="text-center">
                        <Badge
                          tone={getStatusTone(e.status)}
                          className="max-w-full whitespace-normal! text-center leading-tight"
                        >
                          {e.status}
                        </Badge>
                      </td>
                      <td className="pr-4! text-center">
                        <IconButton
                          icon="eye"
                          size="sm"
                          iconClassName="h-4! w-4!"
                          label={`Lihat detail ${e.name}`}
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
            summaryLabel={`${meta.total.toLocaleString('id-ID')} pegawai terdaftar`}
            onPageChange={setPagination}
          />
        </Card>
      )}
    </div>
  );
}
