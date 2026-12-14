import type { ComponentPropsWithoutRef } from 'react';

export type TableDensity = 'default' | 'compact' | 'sheet';

const densityClasses: Record<TableDensity, string> = {
  default: 'ui-table',
  compact: 'ui-table ui-table--compact',
  sheet: 'ui-table ui-table--sheet',
};

/** Semantic table primitive. Scroll containers remain at the existing page boundaries. */
export function DataTable({
  density = 'default',
  className = '',
  ...props
}: ComponentPropsWithoutRef<'table'> & {
  density?: TableDensity;
}) {
  return (
    <table className={`${densityClasses[density]} ${className}`.trim()} {...props} />
  );
}

export function TableHeader({
  className = '',
  scope = 'col',
  ...props
}: ComponentPropsWithoutRef<'th'>) {
  return <th scope={scope} className={`font-medium ${className}`.trim()} {...props} />;
}
