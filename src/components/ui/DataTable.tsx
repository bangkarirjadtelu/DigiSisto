import type { ComponentPropsWithoutRef } from 'react';

export type TableDensity = 'default' | 'compact' | 'sheet';

const densityClasses: Record<TableDensity, string> = {
  default: 'ds-table ui-table',
  compact: 'ds-table ds-table--compact ui-table ui-table--compact',
  sheet: 'ds-table ds-table--sheet ui-table ui-table--sheet',
};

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
  return <th scope={scope} className={className} {...props} />;
}
