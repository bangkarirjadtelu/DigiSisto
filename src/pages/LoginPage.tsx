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
    <div className="ds-auth-shell flex-col">
      <LoginForm />
      <footer className="mt-6 text-center text-xs text-text-secondary">
        © 2026 Sistem Pengawakan DigiSisto · Versi 2.0.0
      </footer>
    </div>
  );
}
