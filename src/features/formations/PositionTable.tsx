import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Pagination } from '@/components/ui/Pagination';
import type { Position } from '@/types/workforce';

const PAGE_SIZE = 10;

export function PositionTable({
  positions,
  onDetail,
}: {
  positions: Position[];
  onDetail: (p: Position) => void;
}) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [positions.length]);

  const totalPages = Math.max(1, Math.ceil(positions.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visiblePositions = positions.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  return (
    <div>
      <div className="overflow-x-auto">
        <DataTable density="compact">
          <thead className="bg-table-header text-[11px] text-text-muted">
            <tr>
              {[
                'NAMA KELP POSISI',
                'SOTK 0337',
                'Unit Organisasi',
                'Jumlah Formasi',
                'Terisi',
                'Kosong',
                'Aksi',
              ].map((h, i, arr) => (
                <TableHeader
                  key={h}
                  className={`py-2.5 font-semibold whitespace-nowrap ${
                    i === 0 ? 'pl-4!' : i === arr.length - 1 ? 'pr-4! text-center' : ''
                  }`}
                >
                  {h}
                </TableHeader>
              ))}
            </tr>
          </thead>
          <tbody>
            {visiblePositions.map((p) => (
              <tr key={p.code} className="border-t border-border hover:bg-surface-warm">
                <td className="min-w-[200px] pl-4!">
                  <p className="inline font-medium">{p.name}</p>
                  <div className="ml-2 inline-flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-primary">{p.level}</span>
                    <span className="text-xs text-text-muted">{p.code}</span>
                    {!p.active && <Badge tone="gray">Nonaktif</Badge>}
                  </div>
                </td>
                <td className="min-w-[160px] text-text-muted">
                  {p.sotk || <span className="text-xs">Belum dipetakan</span>}
                </td>
                <td className="whitespace-nowrap text-text-muted">{p.unit}</td>
                <td className="font-medium">{p.quota.toLocaleString('id-ID')}</td>
                <td className="text-success-text">{p.filled.toLocaleString('id-ID')}</td>
                <td className="font-medium text-primary">
                  {(p.quota - p.filled).toLocaleString('id-ID')}
                </td>
                <td className="pr-4! text-center">
                  <IconButton
                    icon="eye"
                    size="sm"
                    iconClassName="h-4! w-4!"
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
      {positions.length > PAGE_SIZE && (
        <Pagination
          page={currentPage}
          pageSize={PAGE_SIZE}
          totalItems={positions.length}
          summaryLabel={`${positions.length} kelompok posisi · SOTK 0337`}
          onPageChange={setPage}
        />
      )}
    </div>
  );
}
