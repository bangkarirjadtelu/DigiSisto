import { Button } from '@/components/ui/Button';

export function Pagination({
  page,
  pageSize,
  totalItems,
  summaryLabel,
  onPageChange,
  className = '',
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  summaryLabel?: string;
  onPageChange: (nextPage: number) => void;
  className?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const hasPrevious = page > 1;
  const hasNext = page * pageSize < totalItems;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-text-secondary ${className}`.trim()}
    >
      <span>{summaryLabel ?? `${totalItems} data`}</span>
      <div className="flex items-center gap-2.5">
        <Button
          variant="outline"
          size="sm"
          disabled={!hasPrevious}
          onClick={() => onPageChange(page - 1)}
        >
          Sebelumnya
        </Button>
        <span className="min-w-12 text-center font-medium text-text-primary">
          {page} / {totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={!hasNext}
          onClick={() => onPageChange(page + 1)}
        >
          Berikutnya
        </Button>
      </div>
    </div>
  );
}
