import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';

export type StatTone = 'primary' | 'green' | 'amber' | 'gray';

const iconBgMap: Record<StatTone, string> = {
  primary: 'bg-primary-soft text-primary',
  green: 'bg-success-soft text-success',
  amber: 'bg-warning-soft text-warning',
  gray: 'bg-primary-soft text-primary',
};

const dotColorMap: Record<StatTone, string> = {
  primary: 'bg-success',
  green: 'bg-success',
  amber: 'bg-chart-warning',
  gray: 'bg-text-secondary',
};

export function StatCard({
  label,
  value,
  description,
  icon,
  tone = 'primary',
  compact = false,
  className = '',
}: {
  label: string;
  value: number;
  description: string;
  icon: string;
  tone?: StatTone;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Card className={`${compact ? 'px-4 py-3' : 'p-5'} ${className}`.trim()}>
      <div className="flex items-center justify-between gap-2">
        <span className={`${compact ? 'text-xs' : 'text-sm'} font-medium text-text-secondary`}>
          {label}
        </span>
        <div
          className={`flex shrink-0 items-center justify-center rounded-lg ${
            compact ? 'h-8 w-8' : 'h-10 w-10'
          } ${iconBgMap[tone]}`}
        >
          <Icon name={icon} className={compact ? 'h-4! w-4!' : ''} />
        </div>
      </div>
      <div
        className={`font-semibold tracking-[-0.8px] ${
          compact ? 'my-1 text-[24px] leading-tight' : 'mb-3 mt-2 text-[32px]'
        }`}
      >
        {value.toLocaleString('id-ID')}
      </div>
      <div className="flex items-center gap-2 text-[11px] text-text-secondary">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotColorMap[tone]}`} />
        <span className="truncate">{description}</span>
      </div>
    </Card>
  );
}
