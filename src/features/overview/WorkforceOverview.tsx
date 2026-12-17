import { useNavigate, useSearchParams } from 'react-router';
import { SectionHeader as Section } from '@/components/shared/SectionHeader';
import { StatCard, type StatTone } from '@/components/shared/StatCard';
import { TabStrip } from '@/components/shared/TabStrip';
import { StatusBadge } from '@/components/ui/Badge';
import { Button, PrimaryButton, SecondaryButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { LoadingState } from '@/components/ui/LoadingState';
import { SOTK_LEVELS } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';
import { PositionTable } from '@/features/formations/PositionTable';

const DASHBOARD_TABS = [
  { id: 'ringkasan', label: 'Ringkasan', icon: 'grid' },
  { id: 'laporan', label: 'Laporan Unit Kerja', icon: 'report' },
] as const;

export function WorkforceOverview() {
  const { can } = useAuth();
  const routerNavigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'laporan' ? 'laporan' : 'ringkasan';

  const {
    period,
    dashboard,
    dashboardLoading,
    dashboardError,
    setDetail,
    navigate,
    exportData,
    filteredPositions,
    quota,
    filled,
    vacant,
    rate,
  } = useWorkforce();

  const canExport = can('reports:export');
  const canImport = can('import:execute');

  const totalEmployees = dashboard?.metrics.totalEmployees ?? 0;
  const externalActive = dashboard?.metrics.externalActive ?? 0;

  const stats: {
    label: string;
    value: number;
    description: string;
    icon: string;
    tone: StatTone;
  }[] = [
    {
      label: 'Total Pegawai',
      value: totalEmployees,
      description: `Pegawai aktif (${externalActive} tugas eksternal aktif)`,
      icon: 'users',
      tone: 'primary',
    },
    {
      label: 'Total Formasi',
      value: quota,
      description: 'Kebutuhan formasi aktif SOTK 0337',
      icon: 'brief',
      tone: 'gray',
    },
    {
      label: 'Formasi Terisi',
      value: filled,
      description: `${rate}% dari total formasi`,
      icon: 'check',
      tone: 'green',
    },
    {
      label: 'Formasi Kosong',
      value: vacant,
      description: `${100 - rate}% perlu pemenuhan`,
      icon: 'users',
      tone: 'amber',
    },
  ];

  const byLevelLookup = new Map(
    (dashboard?.distributions.byLevel ?? []).map((item) => [item.label, item.filled]),
  );

  const levelTotals = SOTK_LEVELS.map((lvl) => {
    const short = lvl.replace('Level ', '');
    return {
      label: short,
      count: byLevelLookup.get(short) ?? 0,
    };
  });

  const maxLevelCount = Math.max(...levelTotals.map((item) => item.count), 10);
  const yStep = Math.ceil(maxLevelCount / 3 / 50) * 50 || 50;
  const yMax = yStep * 3;
  const yTicks = [yMax, yStep * 2, yStep, 0];

  const vacantUnits = (dashboard?.distributions.byUnitFormations ?? [])
    .filter((u) => u.vacant > 0)
    .sort((a, b) => b.vacant - a.vacant);
  const topVacantUnits = vacantUnits.slice(0, 6);
  const maxUnitVacant = Math.max(...topVacantUnits.map((u) => u.vacant), 1);

  const retirementCounts = dashboard?.retirement?.counts ?? {
    retired: 0,
    withinOneYear: 0,
    oneToThreeYears: 0,
    beyondThreeYears: 0,
    missingBirthDate: 0,
    notApplicable: 0,
    eligibleWithBirthDate: 0,
  };
  const retirementBuckets = [
    {
      label: 'Sudah Purna',
      count: retirementCounts.retired,
      barClass: 'bg-danger',
      textClass: 'text-danger',
    },
    {
      label: '≤ 1 Tahun',
      count: retirementCounts.withinOneYear,
      barClass: 'bg-chart-warning',
      textClass: 'text-warning-text',
    },
    {
      label: '1–3 Tahun',
      count: retirementCounts.oneToThreeYears,
      barClass: 'bg-primary-hover',
      textClass: 'text-primary',
    },
    {
      label: '> 3 Tahun',
      count: retirementCounts.beyondThreeYears,
      barClass: 'bg-success',
      textClass: 'text-success-text',
    },
  ];
  const maxRetirementBucket = Math.max(...retirementBuckets.map((b) => b.count), 1);
  const upcomingRetirees = dashboard?.retirement?.upcomingEmployees ?? [];

  const handleTabChange = (tabId: string) => {
    if (tabId === 'ringkasan') {
      setSearchParams({});
    } else {
      setSearchParams({ tab: 'laporan' });
    }
  };

  return (
    <div className="space-y-3">
      <TabStrip
        ariaLabel="Tampilan dashboard dan laporan"
        tabs={DASHBOARD_TABS}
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
            {canImport && (
              <PrimaryButton onClick={() => routerNavigate('/employees?tab=import')}>
                <Icon name="upload" className="h-3.5! w-3.5!" />
                Import Excel
              </PrimaryButton>
            )}
          </>
        }
      />

      {dashboardError && (
        <div role="alert" className="ds-alert-error">
          {dashboardError}
        </div>
      )}

      {dashboardLoading && !dashboard ? (
        <LoadingState label="Memuat statistik pengawakan dari Neon PostgreSQL..." />
      ) : activeTab === 'laporan' ? (
        <Card className="overflow-hidden">
          <div className="ds-card-header">
            <Section
              title="Laporan per Unit Kerja"
              subtitle={`Rekapitulasi aktual database · periode ${period}`}
            />
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-primary"
              onClick={() => navigate('Riwayat Pengawakan')}
            >
              Lihat riwayat pengawakan →
            </Button>
          </div>
          <PositionTable positions={filteredPositions} onDetail={setDetail} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4">
            {stats.map((item) => (
              <StatCard key={item.label} compact {...item} />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
            <Card className="flex flex-col justify-between p-4 xl:col-span-3">
              <Section
                title="Distribusi Formasi Terisi"
                subtitle="Sebaran per level SOTK"
                aside={<StatusBadge tone="gray">5 Level</StatusBadge>}
              />
              <div className="mt-3 flex gap-2">
                <div className="flex h-32 flex-col justify-between pb-5 text-[11px] text-text-secondary">
                  {yTicks.map((n) => (
                    <span key={n}>{n.toLocaleString('id-ID')}</span>
                  ))}
                </div>
                <div
                  role="img"
                  aria-label={`Distribusi ${filled} formasi terisi di lima level organisasi`}
                  className="relative grid h-32 flex-1 grid-cols-5 gap-1.5 border-b border-border bg-[repeating-linear-gradient(to_top,transparent_0,transparent_34px,var(--color-chart-grid-soft)_35px,var(--color-chart-grid-soft)_36px)] px-1"
                >
                  {levelTotals.map((item, i) => (
                    <div
                      key={item.label}
                      className="relative flex h-full flex-col items-center justify-end"
                    >
                      <span className="mb-1 text-[10px] font-medium">
                        {item.count.toLocaleString('id-ID')}
                      </span>
                      <div
                        style={{
                          height: `${Math.max(item.count > 0 ? 4 : 0, (item.count / yMax) * 96)}px`,
                        }}
                        className={`w-full max-w-[28px] rounded-t-md ${
                          [
                            'bg-chart-light',
                            'bg-chart-light',
                            'bg-chart-mid',
                            'bg-primary-hover',
                            'bg-primary',
                          ][i]
                        }`}
                      />
                      <span className="absolute -bottom-5 whitespace-nowrap text-[10px] text-text-secondary">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="mt-6 flex items-center justify-center gap-1.5 text-[11px] text-text-secondary">
                <span className="h-2 w-2 rounded-sm bg-primary" />
                Pemangku aktif per level SOTK
              </div>
            </Card>

            <Card className="flex flex-col justify-between p-4 xl:col-span-3">
              <Section title="Keterisian Formasi" subtitle="Terisi vs kosong" />
              <div className="my-2 flex flex-wrap items-center justify-center gap-4">
                <div
                  role="img"
                  aria-label={`${rate}% terisi, ${vacant} formasi kosong`}
                  className="flex h-[112px] w-[112px] shrink-0 items-center justify-center rounded-full"
                  style={{
                    background: `conic-gradient(var(--color-primary) 0% ${rate}%, var(--color-chart-track) ${rate}% 100%)`,
                    transform: 'rotate(-90deg)',
                  }}
                >
                  <div className="flex h-[86px] w-[86px] rotate-90 flex-col items-center justify-center rounded-full bg-surface">
                    <span className="text-xl font-semibold leading-none">{rate}%</span>
                    <span className="mt-1 text-[11px] text-text-secondary">Terisi</span>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {[
                    ['var(--color-primary)', 'Terisi', filled],
                    ['var(--color-chart-empty)', 'Kosong', vacant],
                  ].map(([color, label, n]) => (
                    <div key={label}>
                      <div className="flex items-center gap-1.5 text-[11px] text-text-secondary">
                        <span
                          style={{ background: String(color) }}
                          className="h-2 w-2 rounded-sm"
                        />
                        {label}
                      </div>
                      <p className="ml-3.5 text-sm font-semibold">
                        {Number(n).toLocaleString('id-ID')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-lg bg-surface-tint px-3 py-1.5 text-[11px] text-primary">
                <span className="font-medium">{vacant} formasi</span> masih tersedia
                untuk pemenuhan.
              </div>
            </Card>

            <Card className="flex flex-col p-4 xl:col-span-3">
              <Section
                title="Formasi Kosong"
                subtitle="Top unit membutuhkan"
                aside={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('Master Formasi')}
                    className="min-h-0! h-auto px-1 text-[11px] text-primary"
                  >
                    Semua →
                  </Button>
                }
              />
              <div className="mt-4 flex-1 space-y-2.5">
                {topVacantUnits.length > 0 ? (
                  topVacantUnits.map((unitItem) => (
                    <div key={unitItem.label}>
                      <div className="mb-1 flex justify-between gap-2 text-[11px]">
                        <span className="truncate font-medium text-text-muted">
                          {unitItem.label}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {unitItem.vacant}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-chart-soft">
                        <div
                          className="h-1.5 rounded-full bg-primary-hover"
                          style={{
                            width: `${(unitItem.vacant / maxUnitVacant) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-xs text-text-secondary">
                    Tidak ada formasi kosong pada filter ini.
                  </p>
                )}
              </div>
              {vacantUnits.length > 0 && (
                <div className="mt-3 rounded-lg bg-surface-tint px-3 py-1.5 text-[11px] text-primary">
                  <span className="font-medium">{vacantUnits.length} unit</span> memiliki formasi
                  kosong ({vacant.toLocaleString('id-ID')} slot).
                </div>
              )}
            </Card>

            <Card className="flex flex-col p-4 xl:col-span-3">
              <Section
                title="Monitoring Masa Purna"
                subtitle="Proyeksi pensiun pegawai aktif"
                aside={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate('Data Pegawai')}
                    className="min-h-0! h-auto px-1 text-[11px] text-primary"
                  >
                    Pegawai →
                  </Button>
                }
              />

              {retirementCounts.eligibleWithBirthDate > 0 ? (
                <div className="mt-3 space-y-3">
                  <div className="space-y-2">
                    {retirementBuckets.map((bucket) => (
                      <div key={bucket.label}>
                        <div className="mb-1 flex justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-text-muted">
                            {bucket.label}
                          </span>
                          <span className={`shrink-0 font-semibold tabular-nums ${bucket.textClass}`}>
                            {bucket.count.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-chart-soft">
                          <div
                            className={`h-1.5 rounded-full ${bucket.barClass}`}
                            style={{
                              width: `${bucket.count > 0 ? Math.max(4, (bucket.count / maxRetirementBucket) * 100) : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  {upcomingRetirees.length > 0 && (
                    <div className="space-y-1.5 border-t border-border pt-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-secondary">
                        Terdekat / Perlu Tindak Lanjut
                      </p>
                      {upcomingRetirees.map((emp) => (
                        <div
                          key={emp.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-warm/60 px-2.5 py-1.5 text-[11px]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-text-primary">{emp.name}</p>
                            <p className="truncate text-[10px] text-text-secondary">
                              {emp.unitCode}
                              {emp.functionalLevel ? ` · ${emp.functionalLevel}` : ''}
                              {emp.ageYears !== null ? ` · ${emp.ageYears} thn` : ''}
                            </p>
                          </div>
                          <StatusBadge
                            tone={emp.tone === 'red' ? 'red' : emp.tone === 'amber' ? 'amber' : 'gray'}
                            title={emp.detailLabel}
                            className="shrink-0"
                          >
                            {emp.remainingLabel}
                          </StatusBadge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-4 space-y-2.5 rounded-lg border border-border bg-surface-warm/60 p-3 text-center text-xs">
                  <p className="text-text-secondary">
                    Belum ada data tanggal lahir pegawai untuk menghitung proyeksi masa purna.
                  </p>
                  {canImport && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => routerNavigate('/employees?tab=import')}
                    >
                      <Icon name="upload" className="h-3.5! w-3.5!" />
                      Impor Data Excel
                    </Button>
                  )}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
