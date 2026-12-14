import type { ReactNode } from 'react';

export function EmptyState({
  message,
  description,
  action,
  className = '',
}: {
  message: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`p-10 text-center text-text-secondary ${className}`.trim()}>
      <p className="text-sm font-medium text-text-muted">{message}</p>
      {description && <p className="mt-1 text-xs text-text-secondary">{description}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
