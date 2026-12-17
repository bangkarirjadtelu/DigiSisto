import type { ReactNode } from 'react';

export type BadgeTone = 'green' | 'amber' | 'red' | 'gray' | 'primary';

const toneClasses: Record<BadgeTone, string> = {
  green: 'bg-success-soft text-success-text',
  amber: 'bg-warning-soft text-warning-text',
  red: 'bg-danger-soft text-danger',
  gray: 'bg-neutral-soft text-text-muted',
  primary: 'bg-primary-soft text-primary',
};

export function Badge({
  children,
  tone = 'green',
  dot = false,
  className = '',
  title,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <span title={title} className={`ds-status-badge ${toneClasses[tone]} ${className}`.trim()}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const StatusBadge = Badge;
