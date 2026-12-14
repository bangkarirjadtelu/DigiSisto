import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest, downloadApiCsv } from '@/services/api';
import type {
  ExternalAssignment,
  ExternalCategory,
  ExternalPositionStatus,
} from '@/types/workforce';

export function formatExternalDate(isoDate: string | null) {
  if (!isoDate) return 'Sekarang';
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

interface ExternalApiResponse {
  ok: boolean;
  items: ExternalAssignment[];
  stats: {
    total: number;
    active: number;
    yptActive: number;
    otherActive: number;
  };
}

export function useExternalPositions(
  notify: (message: string) => void,
  onMutated?: () => void,
) {
  const [items, setItems] = useState<ExternalAssignment[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    yptActive: 0,
    otherActive: 0,
  });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [search, setSearchState] = useState('');
  const [categoryFilter, setCategoryFilterState] = useState<'Semua Instansi' | ExternalCategory>(
    'Semua Instansi',
  );
  const [statusFilter, setStatusFilterState] = useState<'Semua Status' | ExternalPositionStatus>(
    'Semua Status',
  );
  const [unitFilter, setUnitFilterState] = useState('Semua Unit Asal');
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<ExternalAssignment | null>(null);
  const [editing, setEditing] = useState<ExternalAssignment | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const triggerReload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');

    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (categoryFilter !== 'Semua Instansi') params.set('category', categoryFilter);
    if (statusFilter !== 'Semua Status') params.set('status', statusFilter);
    if (unitFilter !== 'Semua Unit Asal') params.set('unit', unitFilter);

    apiRequest<ExternalApiResponse>(`/api/external-positions?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setItems(res.items);
        setStats(res.stats);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Gagal memuat data jabatan eksternal.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [search, categoryFilter, statusFilter, unitFilter, reloadTick]);

  const setSearch = (value: string) => {
    setSearchState(value);
    setPage(1);
  };
  const setCategoryFilter = (value: string) => {
    setCategoryFilterState(value as 'Semua Instansi' | ExternalCategory);
    setPage(1);
  };
  const setStatusFilter = (value: string) => {
    setStatusFilterState(value as 'Semua Status' | ExternalPositionStatus);
    setPage(1);
  };
  const setUnitFilter = (value: string) => {
    setUnitFilterState(value);
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    categoryFilter !== 'Semua Instansi' ||
    statusFilter !== 'Semua Status' ||
    unitFilter !== 'Semua Unit Asal';

  const resetFilters = () => {
    setSearchState('');
    setCategoryFilterState('Semua Instansi');
    setStatusFilterState('Semua Status');
    setUnitFilterState('Semua Unit Asal');
    setPage(1);
  };

  const addAssignment = async (
    payload: Omit<ExternalAssignment, 'id'>,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (submitting) return { ok: false, error: 'Sedang memproses...' };
    setSubmitting(true);
    try {
      await apiRequest('/api/external-positions', {
        method: 'POST',
        body: {
          nip: payload.nip,
          employeeName: payload.employeeName,
          homeUnit: payload.homeUnit,
          externalRole: payload.externalRole,
          organization: payload.organization,
          category: payload.category,
          startDate: payload.startDate,
          endDate: payload.endDate,
          skNumber: payload.skNumber || 'SK-EKSTERNAL',
          status: payload.status,
          note: payload.note || '',
        },
      });
      setPage(1);
      setIsAddOpen(false);
      triggerReload();
      onMutated?.();
      notify(`Jabatan eksternal untuk ${payload.employeeName} berhasil disimpan ke Neon.`);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : 'Gagal menyimpan jabatan eksternal.',
      };
    } finally {
      setSubmitting(false);
    }
  };

  const updateAssignment = async (
    updated: ExternalAssignment,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (submitting) return { ok: false, error: 'Sedang memproses...' };
    setSubmitting(true);
    try {
      await apiRequest(`/api/external-positions/${encodeURIComponent(updated.id)}`, {
        method: 'PATCH',
        body: {
          nip: updated.nip,
          employeeName: updated.employeeName,
          homeUnit: updated.homeUnit,
          externalRole: updated.externalRole,
          organization: updated.organization,
          category: updated.category,
          startDate: updated.startDate,
          endDate: updated.endDate,
          skNumber: updated.skNumber || 'SK-EKSTERNAL',
          status: updated.status,
          note: updated.note || '',
        },
      });
      setEditing(null);
      setSelected(null);
      triggerReload();
      onMutated?.();
      notify(`Data jabatan eksternal ${updated.employeeName} diperbarui.`);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : 'Gagal memperbarui jabatan eksternal.',
      };
    } finally {
      setSubmitting(false);
    }
  };

  const finishAssignment = async (id: string) => {
    if (submitting) return;
    setSubmitting(true);
    const today = new Date().toISOString().slice(0, 10);
    const target = items.find((item) => item.id === id);
    try {
      await apiRequest(`/api/external-positions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: {
          status: 'Selesai',
          endDate: target?.endDate || today,
        },
      });
      setSelected(null);
      triggerReload();
      onMutated?.();
      notify(
        target
          ? `Penugasan eksternal ${target.employeeName} ditandai selesai.`
          : 'Penugasan eksternal ditandai selesai.',
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal mengakhiri penugasan eksternal.');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteAssignment = async (id: string) => {
    if (submitting) return;
    setSubmitting(true);
    const target = items.find((item) => item.id === id);
    try {
      await apiRequest(`/api/external-positions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      setSelected(null);
      triggerReload();
      onMutated?.();
      notify(
        target
          ? `Catatan jabatan eksternal ${target.employeeName} dihapus.`
          : 'Catatan jabatan eksternal dihapus.',
      );
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal menghapus jabatan eksternal.');
    } finally {
      setSubmitting(false);
    }
  };

  const exportCsv = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (categoryFilter !== 'Semua Instansi') params.set('category', categoryFilter);
      if (statusFilter !== 'Semua Status') params.set('status', statusFilter);
      if (unitFilter !== 'Semua Unit Asal') params.set('unit', unitFilter);
      await downloadApiCsv(
        `/api/exports/external-positions?${params.toString()}`,
        'jabatan-eksternal-telyu.xlsx',
      );
      notify('Laporan Excel (.xlsx) Jabatan Eksternal berhasil diunduh.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal mengekspor data eksternal.');
    }
  }, [categoryFilter, statusFilter, unitFilter, notify]);

  useEffect(() => {
    const handleAdd = () => {
      setEditing(null);
      setIsAddOpen(true);
    };
    const handleExport = () => {
      void exportCsv();
    };
    window.addEventListener('external:add', handleAdd);
    window.addEventListener('external:export', handleExport);
    return () => {
      window.removeEventListener('external:add', handleAdd);
      window.removeEventListener('external:export', handleExport);
    };
  }, [exportCsv]);

  return {
    items,
    filteredItems: items,
    loading,
    loadError,
    submitting,
    search,
    setSearch,
    categoryFilter,
    setCategoryFilter,
    statusFilter,
    setStatusFilter,
    unitFilter,
    setUnitFilter,
    page,
    setPage,
    hasActiveFilters,
    resetFilters,
    selected,
    setSelected,
    editing,
    setEditing,
    isAddOpen,
    setIsAddOpen,
    addAssignment,
    updateAssignment,
    finishAssignment,
    deleteAssignment,
    activeCount: stats.active,
    activeYptCount: stats.yptActive,
    activeOtherCount: stats.otherActive,
    exportExternal: exportCsv,
  };
}
