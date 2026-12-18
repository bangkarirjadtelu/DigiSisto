import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '@/services/api';
import type { ApiPaginationMeta, Employee } from '@/types/workforce';
import type { RetirementFilterKey } from '@/utils/retirement';
import { normalizeGenderCode } from '@/utils/gender';

export type AddEmployeeResult = { ok: true } | { ok: false; error: string };

interface ApiEmployeeRow {
  id: string;
  nip: string;
  name: string;
  gender?: string | null;
  birthDate?: string | null;
  unitCode: string;
  structuralPosition: string;
  functionalLevel: string;
  workLocation: string;
  statusName: string;
  level1: string;
  level2: string;
  level3: string;
  isActive: boolean;
}

interface EmployeesListResponse {
  ok: boolean;
  items: ApiEmployeeRow[];
  pagination: ApiPaginationMeta;
}

interface EmployeeOptionsResponse {
  ok: boolean;
  units: string[];
  statuses: string[];
  positions: string[];
}

export interface EmployeeHistoryEntry {
  id: number;
  changeType: string;
  description: string;
  oldValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  actorEmail: string | null;
  createdAt: string;
}

export interface EmployeeDetailPayload {
  employee: Employee;
  formations: Array<{
    formationId: string;
    code: string;
    sotkTitle: string;
    unitCode: string;
    level: string;
  }>;
  history: EmployeeHistoryEntry[];
}

function mapApiEmployee(row: ApiEmployeeRow): Employee {
  return {
    id: row.id,
    nip: row.nip,
    name: row.name,
    gender: normalizeGenderCode(row.gender),
    birthDate: row.birthDate ?? null,
    job: row.structuralPosition,
    unit: row.unitCode,
    level: row.level1 || 'Rektorat',
    location: row.workLocation,
    status: row.statusName,
    functional: row.functionalLevel || '—',
    isActive: row.isActive,
  };
}

export function useEmployeeData(
  unit: string,
  _level: string,
  units: string[],
  notify?: (message: string) => void,
  onMutated?: () => void,
  enabled = true,
) {
  const [employeeList, setEmployeeList] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [addingEmployee, setAddingEmployee] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('Semua Status');
  const [job, setJob] = useState('Semua Jabatan');
  const [retirementFilter, setRetirementFilter] = useState<RetirementFilterKey>('all');
  const [pagination, setPagination] = useState(1);
  const [pageSize, setPageSizeState] = useState(10);
  const [meta, setMeta] = useState<ApiPaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });

  const setPageSize = useCallback((nextSize: number) => {
    setPageSizeState(nextSize);
    setPagination(1);
  }, []);
  const [options, setOptions] = useState<{
    units: string[];
    statuses: string[];
    positions: string[];
  }>({
    units: [],
    statuses: [],
    positions: [],
  });
  const [reloadTick, setReloadTick] = useState(0);

  const refreshEmployees = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    apiRequest<EmployeeOptionsResponse>('/api/employees/options')
      .then((res) => {
        if (!active) return;
        setOptions({
          units: res.units,
          statuses: res.statuses,
          positions: res.positions,
        });
      })
      .catch(() => {
        // Opsi fallback ditangani di komponen
      });
    return () => {
      active = false;
    };
  }, [enabled, reloadTick]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');

    const params = new URLSearchParams();
    params.set('page', String(pagination));
    params.set('pageSize', String(pageSize));
    if (query.trim()) params.set('search', query.trim());
    if (unit && unit !== units[0]) params.set('unit', unit);
    if (status && status !== 'Semua Status') params.set('status', status);
    if (job && job !== 'Semua Jabatan') params.set('position', job);
    if (retirementFilter !== 'all') params.set('retirement', retirementFilter);

    apiRequest<EmployeesListResponse>(`/api/employees?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setEmployeeList(res.items.map(mapApiEmployee));
        setMeta(res.pagination);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Gagal memuat data pegawai.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [enabled, pagination, pageSize, query, unit, units, status, job, retirementFilter, reloadTick]);

  const addEmployee = async (input: Employee): Promise<AddEmployeeResult> => {
    try {
      await apiRequest('/api/employees', {
        method: 'POST',
        body: {
          nip: input.nip.trim(),
          name: input.name.trim(),
          gender: input.gender || null,
          birthDate: input.birthDate || null,
          unitCode: input.unit.trim(),
          structuralPosition: input.job.trim(),
          functionalLevel: input.functional && input.functional !== '—' ? input.functional.trim() : '',
          workLocation: input.location.trim(),
          statusName: input.status.trim(),
          level1: input.level || 'Rektorat',
        },
      });
      setPagination(1);
      setAddingEmployee(false);
      refreshEmployees();
      onMutated?.();
      notify?.(`Pegawai ${input.name} berhasil disimpan ke database.`);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : 'Gagal menambahkan pegawai.',
      };
    }
  };

  const updateEmployee = async (
    employeeId: string,
    payload: {
      name?: string;
      gender?: 'L' | 'P' | null;
      birthDate?: string | null;
      unitCode?: string;
      structuralPosition?: string;
      functionalLevel?: string;
      workLocation?: string;
      statusName?: string;
    },
  ): Promise<AddEmployeeResult> => {
    try {
      await apiRequest(`/api/employees/${encodeURIComponent(employeeId)}`, {
        method: 'PATCH',
        body: payload,
      });
      refreshEmployees();
      onMutated?.();
      notify?.('Perubahan data pegawai berhasil disimpan ke database.');
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : 'Gagal memperbarui data pegawai.',
      };
    }
  };

  const deactivateEmployee = async (employeeId: string, employeeName: string): Promise<AddEmployeeResult> => {
    try {
      await apiRequest(`/api/employees/${encodeURIComponent(employeeId)}`, {
        method: 'DELETE',
      });
      refreshEmployees();
      onMutated?.();
      notify?.(`Pegawai ${employeeName} berhasil dinonaktifkan.`);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : 'Gagal menonaktifkan pegawai.',
      };
    }
  };

  const fetchEmployeeDetail = async (idOrNip: string): Promise<EmployeeDetailPayload> => {
    const res = await apiRequest<{
      ok: boolean;
      item: ApiEmployeeRow;
      formations: EmployeeDetailPayload['formations'];
      history: EmployeeHistoryEntry[];
    }>(`/api/employees/${encodeURIComponent(idOrNip)}`);

    return {
      employee: mapApiEmployee(res.item),
      formations: res.formations,
      history: res.history,
    };
  };

  return {
    employeeList,
    shownEmployees: employeeList,
    loading,
    loadError,
    meta,
    options,
    addingEmployee,
    setAddingEmployee,
    addEmployee,
    updateEmployee,
    deactivateEmployee,
    fetchEmployeeDetail,
    refreshEmployees,
    query,
    setQuery,
    status,
    setStatus,
    job,
    setJob,
    retirementFilter,
    setRetirementFilter,
    pagination,
    setPagination,
    pageSize,
    setPageSize,
  };
}
