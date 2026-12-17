import { StatusBadge } from '@/components/ui/Badge';
import { calculateRetirementSummary, type RetirementSummary } from '@/utils/retirement';

export function useRetirementSummary(params: {
  birthDate?: string | null;
  statusName?: string | null;
  functionalLevel?: string | null;
}): RetirementSummary {
  return calculateRetirementSummary(params);
}

export function EmployeeAgeCell({
  summary,
  empty = false,
}: {
  summary: RetirementSummary;
  empty?: boolean;
}) {
  if (empty || summary.ageLabel === '—') {
    return <span className="text-text-secondary">—</span>;
  }

  return (
    <span
      className="tabular-nums text-text-primary whitespace-nowrap"
      title={summary.retirementAge ? `Batas purna ${summary.retirementAge} tahun` : undefined}
    >
      {summary.ageLabel}
    </span>
  );
}

export function RemainingRetirementCell({
  summary,
  empty = false,
}: {
  summary: RetirementSummary;
  empty?: boolean;
}) {
  if (empty || summary.remainingLabel === '—') {
    return (
      <span
        className="text-text-secondary"
        title={!empty && summary.detailLabel !== '—' ? summary.detailLabel : undefined}
      >
        —
      </span>
    );
  }

  if (summary.isRetired) {
    return (
      <StatusBadge tone="red" title={summary.detailLabel}>
        {summary.remainingLabel}
      </StatusBadge>
    );
  }

  if (summary.isApproaching) {
    return (
      <StatusBadge tone="amber" title={summary.detailLabel}>
        {summary.remainingLabel}
      </StatusBadge>
    );
  }

  return (
    <span className="tabular-nums text-text-primary" title={summary.detailLabel}>
      {summary.remainingLabel}
    </span>
  );
}
