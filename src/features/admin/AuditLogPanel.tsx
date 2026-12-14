import { useEffect, useState } from 'react';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { DataTable, TableHeader } from '@/components/ui/DataTable';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { Pagination } from '@/components/ui/Pagination';
import { ApiError, apiRequest } from '@/services/api';
import type { ApiPaginationMeta } from '@/types/workforce';

interface AuditRow {
  id: number;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  status: string;
  ipAddress: string | null;
  createdAt: string;
}

export function AuditLogPanel() {
  const [items, setItems] = useState<AuditRow[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [meta, setMeta] = useState<ApiPaginationMeta>({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    apiRequest<{ ok: boolean; items: AuditRow[]; pagination: ApiPaginationMeta }>(
      `/api/history?type=audit&page=${page}&pageSize=${pageSize}`,
      { signal: controller.signal },
    )
      .then((res) => {
        setItems(res.items);
        setMeta(res.pagination);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiError ? err.message : 'Gagal memuat audit log.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [page, pageSize]);

  const startIndex = (meta.page - 1) * meta.pageSize;

  return (
    <Card className="overflow-hidden">
      <div className="ds-card-header">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">Audit Log Keamanan & Aktivitas Sensitif</h2>
          <p className="text-xs text-text-secondary">
            Catatan append-only untuk autentikasi, ekspor laporan, impor Excel, dan perubahan data.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="ds-alert-error m-4">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState label="Memuat audit log..." />
      ) : items.length === 0 ? (
        <EmptyState message="Belum ada entri audit log." />
      ) : (
        <div className="ds-table-scroll">
          <DataTable density="compact" className="min-w-[820px]">
            <thead>
              <tr>
                {['No', 'Waktu', 'Aktor', 'Role', 'Aksi', 'Resource', 'Status', 'IP'].map((h, i) => (
                  <TableHeader key={h} className={i === 0 ? 'w-11 pl-4! text-center' : ''}>
                    {h}
                  </TableHeader>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row, idx) => (
                <tr key={row.id}>
                  <td className="pl-4! text-center text-text-secondary tabular-nums">
                    {startIndex + idx + 1}
                  </td>
                  <td className="whitespace-nowrap tabular-nums text-text-secondary">
                    {new Date(row.createdAt).toLocaleString('id-ID')}
                  </td>
                  <td className="font-medium text-text-primary">{row.actorEmail || 'Anonim'}</td>
                  <td className="text-text-secondary">{row.actorRole || '—'}</td>
                  <td className="font-semibold text-text-primary">{row.action}</td>
                  <td className="text-text-secondary">{row.resourceType}</td>
                  <td>
                    <StatusBadge tone={row.status === 'SUCCESS' ? 'green' : 'red'}>
                      {row.status}
                    </StatusBadge>
                  </td>
                  <td className="tabular-nums text-text-secondary">{row.ipAddress || '—'}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <Pagination
            page={meta.page}
            pageSize={meta.pageSize}
            totalItems={meta.total}
            onPageChange={setPage}
            onPageSizeChange={(nextSize) => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}
    </Card>
  );
}
