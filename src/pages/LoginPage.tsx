import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/context/AuthContext';
import { LoginForm } from '@/features/auth/LoginForm';

export function LoginPage() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/';

  if (isAuthenticated) {
    return <Navigate to={fromPath === '/login' ? '/' : fromPath} replace />;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4 font-sans text-sm text-text-primary">
      <LoginForm />
      <footer className="mt-6 text-center text-xs text-text-secondary">
        © 2025 Sistem Pengawakan · Versi 1.0.0
      </footer>
    </div>
  );
}
