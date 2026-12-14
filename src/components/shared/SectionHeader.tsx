import type { ReactNode } from 'react';

export function SectionHeader({
  title,
  subtitle,
  aside,
}: {
  title: string;
  subtitle: string;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="mt-0.5 text-xs leading-4 text-text-secondary">{subtitle}</p>
      </div>
      {aside}
    </div>
  );
}
