import { useEffect, useState } from 'react';
import { StatusBadge } from '@/components/ui/Badge';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Pagination } from '@/components/ui/Pagination';
import type { Position } from '@/types/workforce';

export function PositionTable({
  positions,
  onDetail,
}: {
  positions: Position[];
  onDetail: (p: Position) => void;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setPage(1);
  }, [positions.length]);

  const totalPages = Math.max(1, Math.ceil(positions.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * pageSize;
  const visiblePositions = positions.slice(startIndex, startIndex + pageSize);

  return (
    <div>
      <div className="ds-table-scroll">
        <DataTable density="compact" className="min-w-[880px]">
          <thead>
            <tr>
              {[
                'No',
                'Nama Kelp Posisi',
                'SOTK 0337',
                'Unit Organisasi',
                'Jumlah Formasi',
                'Terisi',
                'Kosong',
                'Aksi',
              ].map((h, i, arr) => (
                <TableHeader
                  key={h}
                  className={
                    i === 0
                      ? 'w-11 pl-4! text-center'
                      : i === arr.length - 1
                        ? 'w-14 pr-4! text-center'
                        : ''
                  }
                >
                  {h}
                </TableHeader>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiblePositions.map((p, idx) => (
              <tr key={p.code}>
                <td className="pl-4! text-center text-text-secondary tabular-nums">
                  {startIndex + idx + 1}
                </td>
                <td className="min-w-[200px]">
                  <p className="inline font-semibold text-text-primary">{p.name}</p>
                  <div className="ml-2 inline-flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-primary">{p.level}</span>
                    <span className="text-xs text-text-secondary">{p.code}</span>
                    {!p.active && <StatusBadge tone="gray">Nonaktif</StatusBadge>}
                  </div>
                </td>
                <td className="min-w-[160px] text-text-secondary">
                  {p.sotk || <span className="text-xs">Belum dipetakan</span>}
                </td>
                <td className="whitespace-nowrap text-text-secondary">{p.unit}</td>
                <td className="font-medium tabular-nums">{p.quota.toLocaleString('id-ID')}</td>
                <td className="tabular-nums text-success-text">{p.filled.toLocaleString('id-ID')}</td>
                <td className="font-semibold tabular-nums text-primary">
                  {(p.quota - p.filled).toLocaleString('id-ID')}
                </td>
                <td className="pr-4! text-center">
                  <IconButton
                    icon="moreVertical"
                    size="sm"
                    variant="ghost"
                    iconClassName="h-3.5! w-3.5!"
                    label={`Detail kelompok ${p.name}`}
                    title="Detail kelompok"
                    onClick={() => onDetail(p)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!positions.length && (
          <EmptyState message="Tidak ada kelompok posisi yang sesuai." />
        )}
      </div>
      {positions.length > 0 && (
        <Pagination
          page={currentPage}
          pageSize={pageSize}
          totalItems={positions.length}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
        />
      )}
    </div>
  );
}
