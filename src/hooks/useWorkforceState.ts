import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { pageForPath, routePaths, units } from '@/constants/navigation';
import { SOTK_PERIOD_LABEL } from '@/constants/sotk';
import { useAuth } from '@/context/AuthContext';
import { useEmployeeData } from '@/features/employees/useEmployeeData';
import { useExcelImport } from '@/features/excel-import/useExcelImport';
import { ApiError, apiRequest, downloadApiCsv } from '@/services/api';
import type { DashboardSummaryData, Employee, Position } from '@/types/workforce';

export function useWorkforceState() {
  const { isAuthenticated, session } = useAuth();
  const location = useLocation();
  const routerNavigate = useNavigate();
  const page = pageForPath(location.pathname);

  const scopedUnit =
    session?.user.role === 'operator' && session.user.unitCode
      ? session.user.unitCode
      : units[0];

  const [period, setPeriod] = useState<string>(SOTK_PERIOD_LABEL);
  const [unit, setUnit] = useState<string>(scopedUnit);
  const [level, setLevel] = useState<string>('Semua Level');
  const [detail, setDetail] = useState<Employee | Position | null>(null);
  const [editing, setEditing] = useState<Position | null>(null);
  const [historyTab, setHistoryTabState] = useState('Riwayat Pegawai');
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [toast, setToast] = useState('');
  const [notifications, setNotifications] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardSummaryData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (session?.user.role === 'operator' && session.user.unitCode) {
      setUnit(session.user.unitCode);
    }
  }, [session?.user.role, session?.user.unitCode]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message: string) => setToast(message), []);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setDashboard(null);
      return;
    }

    const controller = new AbortController();
    setDashboardLoading(true);
    setDashboardError('');

    const params = new URLSearchParams();
    if (unit && unit !== units[0]) params.set('unit', unit);
    if (level && level !== 'Semua Level') {
      params.set('level', level.replace(/^Level\s+/i, ''));
    }

    apiRequest<{ ok: boolean } & DashboardSummaryData>(`/api/dashboard?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => {
        setDashboard({
          scope: res.scope,
          metrics: res.metrics,
          distributions: res.distributions,
          recentActivities: res.recentActivities,
          retirement: res.retirement,
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setDashboardError(err instanceof ApiError ? err.message : 'Gagal memuat ringkasan dashboard.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setDashboardLoading(false);
      });

    return () => controller.abort();
  }, [isAuthenticated, unit, level, refreshTick]);

  const employeeState = useEmployeeData(
    unit,
    level,
    units,
    notify,
    triggerRefresh,
    isAuthenticated,
  );

  const excelState = useExcelImport(
    notify,
    () => {
      employeeState.refreshEmployees();
      triggerRefresh();
    },
    isAuthenticated,
  );

  const positions: Position[] = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.distributions.byUnitFormations.map((row) => ({
      name: `Rekap Formasi ${row.label}`,
      code: row.label,
      unit: row.label,
      level: level === 'Semua Level' ? 'Semua Level' : level,
      sotk: 'SOTK 0337',
      quota: row.total,
      filled: row.filled,
      active: true,
    }));
  }, [dashboard, level]);

  const setHistoryTab = (tab: string) => {
    setHistoryTabState(tab);
  };

  const navigate = (target: string) => {
    const targetUrl =
      target === 'Import Excel'
        ? '/employees?tab=import'
        : target === 'Riwayat Pengawakan'
          ? '/formations?view=riwayat'
          : target === 'Laporan'
            ? '/?tab=laporan'
            : routePaths[target] || '/';
    routerNavigate(targetUrl);
    employeeState.setQuery('');
    employeeState.setStatus('Semua Status');
    employeeState.setJob('Semua Jabatan');
    employeeState.setRetirementFilter('all');
    employeeState.setPagination(1);
    setSidebar(false);
    setNotifications(false);
  };

  const quota = dashboard?.metrics.totalFormations ?? 0;
  const filled = dashboard?.metrics.filledFormations ?? 0;
  const vacant = dashboard?.metrics.vacantFormations ?? 0;
  const rate = dashboard?.metrics.occupancyRate ?? 0;

  const exportData = async () => {
    try {
      if (page === 'Data Pegawai') {
        const params = new URLSearchParams();
        if (unit && unit !== units[0]) params.set('unit', unit);
        if (employeeState.status !== 'Semua Status') params.set('status', employeeState.status);
        if (employeeState.query.trim()) params.set('search', employeeState.query.trim());
        if (employeeState.retirementFilter !== 'all') {
          params.set('retirement', employeeState.retirementFilter);
        }
        await downloadApiCsv(`/api/exports/employees?${params.toString()}`, 'digisisto-pegawai.xlsx');
      } else {
        const params = new URLSearchParams();
        if (unit && unit !== units[0]) params.set('unit', unit);
        await downloadApiCsv(`/api/exports/summary?${params.toString()}`, `laporan-${period}.xlsx`);
      }
      notify('Laporan Excel (.xlsx) berhasil diunduh.');
    } catch (err) {
      notify(err instanceof ApiError ? err.message : 'Gagal mengekspor laporan.');
    }
  };

  return {
    page,
    period,
    setPeriod,
    unit,
    setUnit,
    level,
    setLevel,
    dashboard,
    dashboardLoading,
    dashboardError,
    refreshTick,
    triggerRefresh,
    positions,
    filteredPositions: positions,
    quota,
    filled,
    vacant,
    rate,
    detail,
    setDetail,
    editing,
    setEditing,
    historyTab,
    setHistoryTab,
    selectedEmployee,
    setSelectedEmployee,
    toast,
    setToast,
    notifications,
    setNotifications,
    sidebar,
    setSidebar,
    notify,
    navigate,
    exportData,
    ...employeeState,
    ...excelState,
  };
}
