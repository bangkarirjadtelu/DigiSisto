import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { authService, userHasPermission } from '@/services/auth';
import type { AuthSession, LoginResult } from '@/types/auth';

type AuthContextValue = {
  session: AuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  can: (permission: string) => boolean;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  initialSession,
}: {
  children: ReactNode;
  initialSession?: AuthSession | null;
}) {
  const [session, setSession] = useState<AuthSession | null>(
    initialSession !== undefined ? initialSession : null,
  );
  const [isLoading, setIsLoading] = useState<boolean>(
    initialSession === undefined && typeof window !== 'undefined',
  );

  const refreshSession = useCallback(async () => {
    try {
      const serverSession = await authService.fetchSession();
      setSession(serverSession);
    } catch {
      setSession(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialSession !== undefined) {
      return;
    }
    void refreshSession();
  }, [initialSession, refreshSession]);

  const login = async (identifier: string, password: string): Promise<LoginResult> => {
    const result = await authService.login(identifier, password);
    if (result.ok) {
      setSession(result.session);
    }
    return result;
  };

  const logout = async () => {
    await authService.logout();
    setSession(null);
  };

  const can = useCallback(
    (permission: string) => userHasPermission(session?.user, permission),
    [session],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: session !== null,
        isLoading,
        login,
        logout,
        refreshSession,
        can,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth requires AuthProvider');
  }
  return ctx;
}
