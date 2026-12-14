import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/Badge';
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
      `/api/history?type=audit&page=${page}&pageSize=20`,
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
  }, [page]);

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">Audit Log Keamanan & Aktivitas Sensitif</h2>
        <p className="text-xs text-text-secondary">
          Catatan append-only untuk autentikasi, ekspor laporan, impor Excel, dan perubahan data.
        </p>
      </div>

      {error && (
        <div role="alert" className="m-4 rounded-lg border border-toast-border bg-danger-soft px-4 py-3 text-xs text-danger">
          {error}
        </div>
      )}

      {loading ? (
        <LoadingState label="Memuat audit log..." />
      ) : items.length === 0 ? (
        <EmptyState message="Belum ada entri audit log." />
      ) : (
        <div className="overflow-x-auto">
          <DataTable density="compact">
            <thead className="bg-table-header text-[11px] text-text-muted">
              <tr>
                {['Waktu', 'Aktor', 'Role', 'Aksi', 'Resource', 'Status', 'IP'].map((h) => (
                  <TableHeader key={h} className="whitespace-nowrap py-2.5 font-semibold">
                    {h}
                  </TableHeader>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="border-t border-border hover:bg-surface-warm">
                  <td className="whitespace-nowrap text-xs text-text-secondary">
                    {new Date(row.createdAt).toLocaleString('id-ID')}
                  </td>
                  <td className="text-xs">{row.actorEmail || 'Anonim'}</td>
                  <td className="text-xs text-text-muted">{row.actorRole || '—'}</td>
                  <td className="text-xs font-medium">{row.action}</td>
                  <td className="text-xs text-text-muted">{row.resourceType}</td>
                  <td>
                    <Badge tone={row.status === 'SUCCESS' ? 'green' : 'red'}>
                      {row.status}
                    </Badge>
                  </td>
                  <td className="text-xs text-text-secondary">{row.ipAddress || '—'}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <Pagination
            page={meta.page}
            pageSize={meta.pageSize}
            totalItems={meta.total}
            summaryLabel={`${meta.total} aktivitas tercatat`}
            onPageChange={setPage}
          />
        </div>
      )}
    </Card>
  );
}
