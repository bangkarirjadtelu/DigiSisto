import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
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
    <Card className="mb-3 flex flex-wrap items-center gap-3 px-4 py-2.5">
      <div className="mr-1 flex items-center gap-2 font-medium">
        <Icon name="calendar" className="text-primary" />
        Filter data
        <span className="ml-3 hidden h-6 border-r border-border md:block" />
      </div>
      <Select
        label="Periode"
        value={period}
        onChange={setPeriod}
        options={[SOTK_PERIOD_LABEL, 'Oktober 2026', 'September 2026']}
      />
      <div className="min-w-0 flex-1 md:max-w-[260px]">
        <Select
          label="Unit kerja"
          value={scopedOperatorUnit || unit}
          disabled={Boolean(scopedOperatorUnit)}
          onChange={(nextUnit) => {
            setUnit(nextUnit);
            setPagination(1);
          }}
          options={availableUnits}
        />
      </div>
      <Select
        label="Level"
        value={level}
        onChange={(nextLevel) => {
          setLevel(nextLevel);
          setPagination(1);
        }}
        options={levels}
      />
      <Button
        variant="ghost"
        size="sm"
        onClick={handleReset}
        className="ml-auto text-xs font-medium text-primary"
      >
        Reset filter
      </Button>
    </Card>
  );
}
