import type { ReactNode } from 'react';

export function PageContainer({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <main className={`ds-page-container ${className}`.trim()}>{children}</main>;
}
