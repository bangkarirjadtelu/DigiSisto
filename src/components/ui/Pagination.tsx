import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Select';

function buildPageRange(current: number, total: number): Array<number | '...'> {
  if (total <= 5) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | '...'> = [1];
  if (current > 3) pages.push('...');
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (current < total - 2) pages.push('...');
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  pageSize,
  totalItems,
  summaryLabel,
  onPageChange,
  onPageSizeChange,
  className = '',
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  summaryLabel?: string;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  className?: string;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const hasPrevious = page > 1;
  const hasNext = page * pageSize < totalItems;
  const startIdx = totalItems === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(totalItems, page * pageSize);
  const range = buildPageRange(page, totalPages);

  return (
    <div className={`ds-pagination ${className}`.trim()}>
      <div className="ds-pagination-summary">
        <Icon name="users" className="h-3.5! w-3.5! text-primary" />
        <span>
          {summaryLabel ??
            `Menampilkan ${startIdx.toLocaleString('id-ID')} – ${endIdx.toLocaleString('id-ID')} dari ${totalItems.toLocaleString('id-ID')} data`}
        </span>
      </div>

      <div className="flex w-full flex-wrap items-center justify-between gap-2.5 sm:w-auto sm:justify-end">
        {onPageSizeChange && (
          <div className="flex items-center gap-1.5 text-[11px] text-text-secondary">
            <span>Tampilkan</span>
            <Select
              label="Jumlah baris per halaman"
              value={String(pageSize)}
              onChange={(val) => onPageSizeChange(Number(val))}
              options={['10', '20', '50']}
              className="w-[62px]"
              selectClassName="min-h-7! h-7! py-0.5! pr-6! text-[11px]!"
            />
            <span>per halaman</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant="unstyled"
            aria-label="Sebelumnya"
            disabled={!hasPrevious}
            onClick={() => onPageChange(page - 1)}
            className="ds-page-btn"
          >
            <Icon name="chevron" className="h-3.5! w-3.5! rotate-180" />
            <span className="sr-only">Sebelumnya</span>
          </Button>

          {range.map((item, idx) =>
            item === '...' ? (
              <span key={`dots-${idx}`} className="px-1.5 text-text-secondary">
                …
              </span>
            ) : (
              <Button
                key={item}
                variant="unstyled"
                aria-current={page === item ? 'page' : undefined}
                onClick={() => onPageChange(item)}
                className={`ds-page-btn ${page === item ? 'ds-page-btn--active' : ''}`}
              >
                {item}
              </Button>
            ),
          )}

          <Button
            variant="unstyled"
            aria-label="Berikutnya"
            disabled={!hasNext}
            onClick={() => onPageChange(page + 1)}
            className="ds-page-btn"
          >
            <Icon name="chevron" className="h-3.5! w-3.5!" />
            <span className="sr-only">Berikutnya</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
