import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Select';
import { levels, units } from '@/constants/navigation';
import { SOTK_PERIOD_LABEL } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import { useWorkforce } from '@/context/WorkforceContext';

export function FilterBar() {
  const { session } = useAuth();
  const {
    page,
    period,
    setPeriod,
    unit,
    setUnit,
    level,
    setLevel,
    setQuery,
    setStatus,
    setJob,
    setPagination,
  } = useWorkforce();

  if (page !== 'Dashboard') {
    return null;
  }

  const scopedOperatorUnit =
    session?.user.role === 'operator' && session.user.unitCode ? session.user.unitCode : null;

  const availableUnits = scopedOperatorUnit ? [scopedOperatorUnit] : units;

  const handleReset = () => {
    setUnit(scopedOperatorUnit || units[0]);
    setLevel('Semua Level');
    setPeriod(SOTK_PERIOD_LABEL);
    setQuery('');
    setStatus('Semua Status');
    setJob('Semua Jabatan');
    setPagination(1);
  };

  return (
    <div className="ds-card mb-3">
      <div className="ds-filter-toolbar rounded-xl border-b-0!">
        <div className="mr-1 flex items-center gap-2 text-xs font-semibold text-text-primary">
          <Icon name="calendar" className="h-4! w-4! text-primary" />
          <span>Filter Dashboard</span>
        </div>
        <Select
          label="Periode"
          value={period}
          onChange={setPeriod}
          options={[SOTK_PERIOD_LABEL, 'Oktober 2026', 'September 2026']}
          className="w-full sm:w-[185px]"
          selectClassName="w-full"
        />
        <Select
          label="Unit kerja"
          value={scopedOperatorUnit || unit}
          disabled={Boolean(scopedOperatorUnit)}
          onChange={(nextUnit) => {
            setUnit(nextUnit);
            setPagination(1);
          }}
          options={availableUnits}
          className="w-full sm:w-[225px]"
          selectClassName="w-full truncate"
        />
        <Select
          label="Level"
          value={level}
          onChange={(nextLevel) => {
            setLevel(nextLevel);
            setPagination(1);
          }}
          options={levels}
          className="w-full sm:w-[170px]"
          selectClassName="w-full"
        />
        <Button
          variant="outline"
          onClick={handleReset}
          className="w-full shrink-0 sm:ml-auto sm:w-auto"
        >
          <Icon name="refresh" className="h-3.5! w-3.5!" />
          Reset
        </Button>
      </div>
    </div>
  );
}

export const FilterToolbar = FilterBar;
