import { Navigate, Outlet, useLocation, type RouteObject } from 'react-router';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoadingState } from '@/components/ui/LoadingState';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { AdminPage } from '@/pages/AdminPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { ExternalPositionsPage } from '@/pages/ExternalPositionsPage';
import { FormationsPage } from '@/pages/FormationsPage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

function AuthShell() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <LoadingState label="Memverifikasi sesi pengguna..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <AppLayout />;
}

export const routeConfig: RouteObject[] = [
  {
    Component: AuthShell,
    children: [
      { path: 'login', Component: LoginPage },
      {
        Component: ProtectedRoute,
        children: [
          { index: true, Component: DashboardPage },
          { path: 'employees', Component: EmployeesPage },
          { path: 'formations', Component: FormationsPage },
          { path: 'external-positions', Component: ExternalPositionsPage },
          { path: 'admin', Component: AdminPage },
          { path: 'history', element: <Navigate to="/formations?view=riwayat" replace /> },
          { path: 'import', element: <Navigate to="/employees?tab=import" replace /> },
          { path: 'reports', element: <Navigate to="/?tab=laporan" replace /> },
          { path: '*', Component: NotFoundPage },
        ],
      },
    ],
  },
];
