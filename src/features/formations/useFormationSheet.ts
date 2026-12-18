import { useEffect, useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  DYNAMIC_POSITION_TEMPLATES,
  type DynamicPositionTemplate,
} from '@/constants/formations';
import type { SelectableEmployee } from '@/features/employees/EmployeeSearch';
import { ApiError, apiRequest, downloadApiCsv } from '@/services/api';
import type { ApiPaginationMeta, FormationEvent } from '@/types/workforce';
import type { RetirementFilterKey } from '@/utils/retirement';

export interface FormationListItem {
  id: string;
  code: string;
  sotkTitle: string;
  groupName: string;
  level: string;
  location0337: string;
  unitCode: string;
  quota: number;
  isArchived: boolean;
  isExpandable: boolean;
  employeeId: string | null;
  nip: string | null;
  employeeName: string | null;
  employeeBirthDate: string | null;
  employeeUnit: string | null;
  functionalLevel: string | null;
  employeeStatus: string | null;
  assignedAt: string | null;
  skNumber: string | null;
}

export interface FormationSummaryPayload {
  activeFormations: number;
  filledFormations: number;
  vacantFormations: number;
  zeroQuotaFormations: number;
  archivedFormations?: number;
  vacantByLevel: Array<{ level: string; count: number }>;
  groupRecap: Array<{
    groupName: string;
    total: number;
    filled: number;
    vacant: number;
    expandable: boolean;
  }>;
}

export interface PositionHistoryRecord {
  id: number;
  employeeNip: string | null;
  employeeName: string | null;
  action: string;
  previousEmployeeName: string | null;
  periodLabel: string | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  note: string | null;
  createdAt: string;
}

export function formatHistoryDate(isoDate: string): string {
  const safe = isoDate.includes('T') ? isoDate : `${isoDate}T00:00:00`;
  return new Date(safe).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

interface FormationsApiResponse {
  ok: boolean;
  items: FormationListItem[];
  pagination: ApiPaginationMeta;
  summary: FormationSummaryPayload;
  recentEvents: Array<{
    id: number;
    formationCode: string | null;
    eventType: string;
    summary: string;
    actorEmail: string | null;
    createdAt: string;
  }>;
}

interface FormationOptionsResponse {
  ok: boolean;
  units: string[];
  groups: string[];
  levels: string[];
  statuses?: string[];
}

export function useFormationSheet(
  notify: (message: string) => void,
  onMutated?: () => void,
) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialView =
    searchParams.get('view') === 'riwayat'
      ? 'riwayat'
      : searchParams.get('view') === 'kosong'
        ? 'kosong'
        : searchParams.get('view') === 'rekap'
          ? 'rekap'
          : 'all';
  const [view, setViewState] = useState<'all' | 'kosong' | 'rekap' | 'riwayat'>(initialView);
  const setView = useCallback(
    (next: 'all' | 'kosong' | 'rekap' | 'riwayat') => {
      setViewState(next);
      if (next === 'all') {
        setSearchParams({});
      } else {
        setSearchParams({ view: next });
      }
    },
    [setSearchParams],
  );
  const [search, setSearchState] = useState('');
  const [group, setGroupState] = useState('all');
  const [levelFilter, setLevelFilterState] = useState('all');
  const [unitFilter, setUnitFilterState] = useState('all');
  const [occupancyFilter, setOccupancyFilterState] = useState<'all' | 'filled' | 'vacant' | 'zero'>(
    'all',
  );
  const [statusFilter, setStatusFilterState] = useState('all');
  const [retirementFilter, setRetirementFilterState] = useState<RetirementFilterKey>('all');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(10);

  const setPageSize = useCallback((nextSize: number) => {
    setPageSizeState(nextSize);
    setPage(1);
  }, []);

  const [items, setItems] = useState<FormationListItem[]>([]);
  const [meta, setMeta] = useState<ApiPaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 1,
  });
  const [summary, setSummary] = useState<FormationSummaryPayload>({
    activeFormations: 0,
    filledFormations: 0,
    vacantFormations: 0,
    zeroQuotaFormations: 0,
    archivedFormations: 0,
    vacantByLevel: [],
    groupRecap: [],
  });
  const [events, setEvents] = useState<FormationEvent[]>([]);
  const [options, setOptions] = useState<{
    units: string[];
    groups: string[];
    levels: string[];
    statuses: string[];
  }>({
    units: [],
    groups: [],
    levels: ['I', 'II', 'III', 'IV', 'V – VI'],
    statuses: [],
  });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [expanded, setExpanded] = useState(false);

  const [selected, setSelected] = useState<FormationListItem | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<PositionHistoryRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<'summary' | 'history'>('summary');
  const [actionMode, setActionMode] = useState<'replace' | 'assign' | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<SelectableEmployee | null>(null);
  const [periodLabel, setPeriodLabel] = useState('');
  const [skNumber, setSkNumber] = useState('');
  const [actionNote, setActionNote] = useState('');
  const [keepExistingAssignments, setKeepExistingAssignments] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [adding, setAdding] = useState(false);
  const [newGroup, setNewGroup] = useState<string>(DYNAMIC_POSITION_TEMPLATES[0].name);
  const [newLevel, setNewLevel] = useState<string>(DYNAMIC_POSITION_TEMPLATES[0].level);
  const [newUnitCode, setNewUnitCode] = useState<string>(DYNAMIC_POSITION_TEMPLATES[0].defaultFaculty);
  const [newSotkTitle, setNewSotkTitle] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newEmployee, setNewEmployee] = useState<SelectableEmployee | null>(null);

  const [reloadTick, setReloadTick] = useState(0);
  const triggerReload = useCallback(() => {
    setReloadTick((t) => t + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<FormationOptionsResponse>('/api/formations/options', { signal: controller.signal })
      .then((res) => {
        setOptions({
          units: res.units,
          groups: res.groups,
          levels: res.levels,
          statuses: res.statuses || [],
        });
      })
      .catch(() => {
        // Fallback default
      });
    return () => controller.abort();
  }, [reloadTick]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('pageSize', String(pageSize));
    if (search.trim()) params.set('search', search.trim());
    if (group !== 'all') params.set('group', group);
    if (levelFilter !== 'all') params.set('level', levelFilter);
    if (unitFilter !== 'all') params.set('unit', unitFilter);
    if (occupancyFilter !== 'all') params.set('occupancy', occupancyFilter);
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (retirementFilter !== 'all') params.set('retirement', retirementFilter);
    if (includeArchived) params.set('includeArchived', 'true');

    apiRequest<FormationsApiResponse>(`/api/formations?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setItems(res.items);
        setMeta(res.pagination);
        setSummary(res.summary);
        setEvents(
          res.recentEvents.map((ev) => ({
            id: ev.id,
            formationCode: ev.formationCode,
            eventType: ev.eventType,
            text: ev.summary,
            date: new Date(ev.createdAt).toLocaleString('id-ID'),
            actorEmail: ev.actorEmail,
          })),
        );
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setLoadError(err instanceof ApiError ? err.message : 'Gagal memuat Master Formasi.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [
    page,
    pageSize,
    search,
    group,
    levelFilter,
    unitFilter,
    occupancyFilter,
    statusFilter,
    retirementFilter,
    includeArchived,
    reloadTick,
  ]);

  const setSearch = (val: string) => {
    setSearchState(val);
    setPage(1);
  };
  const setGroup = (val: string) => {
    setGroupState(val);
    setPage(1);
  };
  const setLevelFilter = (val: string) => {
    setLevelFilterState(val);
    setPage(1);
  };
  const setUnitFilter = (val: string) => {
    setUnitFilterState(val);
    setPage(1);
  };
  const setOccupancyFilter = (val: 'all' | 'filled' | 'vacant' | 'zero') => {
    setOccupancyFilterState(val);
    setPage(1);
  };
  const setStatusFilter = (val: string) => {
    setStatusFilterState(val);
    setPage(1);
  };
  const setRetirementFilter = (val: RetirementFilterKey) => {
    setRetirementFilterState(val);
    setPage(1);
  };

  const resetFilters = () => {
    setSearchState('');
    setGroupState('all');
    setLevelFilterState('all');
    setUnitFilterState('all');
    setOccupancyFilterState('all');
    setStatusFilterState('all');
    setRetirementFilterState('all');
    setIncludeArchived(false);
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(search.trim()) ||
    group !== 'all' ||
    levelFilter !== 'all' ||
    unitFilter !== 'all' ||
    occupancyFilter !== 'all' ||
    statusFilter !== 'all' ||
    retirementFilter !== 'all' ||
    includeArchived;

  const openDetail = useCallback(async (row: FormationListItem) => {
    setSelected(row);
    setDetailTab('summary');
    setActionMode(null);
    setSelectedCandidate(null);
    setPeriodLabel('');
    setSkNumber('');
    setActionNote('');
    setKeepExistingAssignments(false);
    setDetailLoading(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        item: FormationListItem;
        positionHistory: PositionHistoryRecord[];
      }>(`/api/formations/${encodeURIComponent(row.id)}`);
      setSelected(res.item);
      setSelectedHistory(res.positionHistory);
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal memuat detail formasi.');
    } finally {
      setDetailLoading(false);
    }
  }, [notify]);

  const applyTemplate = (template: DynamicPositionTemplate) => {
    setNewGroup(template.name);
    setNewLevel(template.level);
    setNewUnitCode(template.defaultFaculty);
  };

  const openAddModal = useCallback(() => {
    const def = DYNAMIC_POSITION_TEMPLATES[0];
    setNewGroup(def.name);
    setNewLevel(def.level);
    setNewUnitCode(options.units.includes(def.defaultFaculty) ? def.defaultFaculty : options.units[0] || def.defaultFaculty);
    setNewSotkTitle('');
    setNewLocation('');
    setNewEmployee(null);
    setAdding(true);
  }, [options.units]);

  useEffect(() => {
    const handler = () => openAddModal();
    window.addEventListener('formation:add', handler);
    return () => window.removeEventListener('formation:add', handler);
  }, [openAddModal]);

  const submitAssign = async () => {
    if (!selected || !selectedCandidate || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        formationCode: string;
        movedFromCodes?: string[];
      }>(`/api/formations/${encodeURIComponent(selected.id)}/assign`, {
        method: 'POST',
        body: {
          employeeId: selectedCandidate.id,
          periodLabel: periodLabel.trim() || null,
          skNumber: skNumber.trim() || null,
          note: actionNote.trim() || null,
          keepExistingAssignments,
        },
      });
      const movedNote =
        res.movedFromCodes && res.movedFromCodes.length > 0
          ? ` (posisi lama ${res.movedFromCodes.join(', ')} otomatis dikosongkan & tercatat di riwayat)`
          : '';
      notify(`Penempatan ${selectedCandidate.name} pada formasi ${selected.code} berhasil disimpan${movedNote}.`);
      setActionMode(null);
      await openDetail(selected);
      triggerReload();
      onMutated?.();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal menyimpan penempatan pegawai.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitVacate = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/formations/${encodeURIComponent(selected.id)}/vacate`, {
        method: 'POST',
        body: {
          periodLabel: periodLabel.trim() || null,
          note: actionNote.trim() || 'Posisi dikosongkan melalui Master Formasi.',
        },
      });
      notify(`Formasi ${selected.code} berhasil dikosongkan.`);
      await openDetail(selected);
      triggerReload();
      onMutated?.();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal mengosongkan formasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitArchive = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      await apiRequest(`/api/formations/${encodeURIComponent(selected.id)}/archive`, {
        method: 'POST',
        body: {},
      });
      notify(`Formasi ${selected.code} berhasil diarsipkan.`);
      setSelected(null);
      triggerReload();
      onMutated?.();
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal mengarsipkan formasi.');
    } finally {
      setSubmitting(false);
    }
  };

  const submitCreateFormation = async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    if (submitting) return { ok: false, error: 'Sedang memproses permintaan.' };
    setSubmitting(true);
    try {
      await apiRequest('/api/formations', {
        method: 'POST',
        body: {
          sotkTitle: (newSotkTitle.trim() || `${newGroup} ${newLocation}`).trim(),
          groupName: newGroup,
          level: newLevel,
          location0337: newLocation.trim(),
          unitCode: newUnitCode,
          quota: 1,
          employeeId: newEmployee?.id ?? null,
        },
      });
      setAdding(false);
      notify(`Formasi baru ${newGroup} berhasil ditambahkan ke database.`);
      triggerReload();
      onMutated?.();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof ApiError ? err.message : 'Gagal menambahkan formasi baru.',
      };
    } finally {
      setSubmitting(false);
    }
  };

  const exportSheet = async () => {
    try {
      const params = new URLSearchParams();
      if (unitFilter !== 'all') params.set('unit', unitFilter);
      if (levelFilter !== 'all') params.set('level', levelFilter);
      if (group !== 'all') params.set('group', group);
      if (occupancyFilter !== 'all') params.set('occupancy', occupancyFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (retirementFilter !== 'all') params.set('retirement', retirementFilter);
      await downloadApiCsv(`/api/exports/formations?${params.toString()}`, 'pengawakan-sotk-0337.xlsx');
      notify('Data formasi SOTK (.xlsx) berhasil diekspor.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal mengekspor data formasi.');
    }
  };

  return {
    view,
    setView,
    search,
    setSearch,
    group,
    setGroup,
    levelFilter,
    setLevelFilter,
    unitFilter,
    setUnitFilter,
    occupancyFilter,
    setOccupancyFilter,
    statusFilter,
    setStatusFilter,
    retirementFilter,
    setRetirementFilter,
    includeArchived,
    setIncludeArchived,
    page,
    setPage,
    pageSize,
    setPageSize,
    hasActiveFilters,
    resetFilters,
    items,
    meta,
    summary,
    events,
    options,
    loading,
    loadError,
    expanded,
    setExpanded,
    selected,
    setSelected,
    selectedHistory,
    detailLoading,
    detailTab,
    setDetailTab,
    actionMode,
    setActionMode,
    selectedCandidate,
    setSelectedCandidate,
    periodLabel,
    setPeriodLabel,
    skNumber,
    setSkNumber,
    actionNote,
    setActionNote,
    keepExistingAssignments,
    setKeepExistingAssignments,
    submitting,
    openDetail,
    submitAssign,
    submitVacate,
    submitArchive,
    adding,
    setAdding,
    openAddModal,
    newGroup,
    setNewGroup,
    newLevel,
    setNewLevel,
    newUnitCode,
    setNewUnitCode,
    newSotkTitle,
    setNewSotkTitle,
    newLocation,
    setNewLocation,
    newEmployee,
    setNewEmployee,
    applyTemplate,
    submitCreateFormation,
    exportSheet,
    triggerReload,
  };
}
