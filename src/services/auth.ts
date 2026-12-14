import { ApiError, apiRequest, setCsrfToken } from '@/services/api';
import type { AuthSession, AuthUser, LoginResult } from '@/types/auth';

interface SessionApiUser {
  id: string;
  name: string;
  email: string;
  nip: string | null;
  unitCode: string | null;
  role: string;
  roleName: string;
  permissions: string[];
}

interface SessionResponse {
  ok: boolean;
  authenticated: boolean;
  csrfToken: string | null;
  expiresAt?: string;
  user: SessionApiUser | null;
}

function buildInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PG';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

function mapApiUserToSession(
  apiUser: SessionApiUser,
  csrfToken: string | null,
  expiresAt?: string,
): AuthSession {
  const user: AuthUser = {
    id: apiUser.id,
    nip: apiUser.nip || '—',
    email: apiUser.email,
    name: apiUser.name,
    initials: buildInitials(apiUser.name),
    role: apiUser.role,
    roleName: apiUser.roleName,
    unit: apiUser.unitCode || 'Seluruh Unit',
    unitCode: apiUser.unitCode,
    permissions: Array.isArray(apiUser.permissions) ? apiUser.permissions : [],
  };

  return {
    user,
    loggedInAt: new Date().toISOString(),
    expiresAt,
    csrfToken: csrfToken ?? undefined,
  };
}

export function userHasPermission(user: AuthUser | null | undefined, permission: string): boolean {
  if (!user) return false;
  if (user.role === 'super_admin') return true;
  return user.permissions.includes(permission);
}

export const authService = {
  async fetchSession(): Promise<AuthSession | null> {
    const res = await apiRequest<SessionResponse>('/api/auth/session');
    setCsrfToken(res.csrfToken ?? null);
    if (!res.authenticated || !res.user) {
      return null;
    }
    return mapApiUserToSession(res.user, res.csrfToken, res.expiresAt);
  },

  async login(identifier: string, password: string): Promise<LoginResult> {
    const normalized = identifier.trim();
    if (!normalized || !password) {
      return { ok: false, error: 'Masukkan email atau NIP beserta kata sandi terlebih dahulu.' };
    }

    try {
      const res = await apiRequest<SessionResponse>('/api/auth/login', {
        method: 'POST',
        body: { identifier: normalized, password },
      });

      if (!res.authenticated || !res.user) {
        return { ok: false, error: 'Autentikasi gagal.' };
      }

      setCsrfToken(res.csrfToken ?? null);
      return {
        ok: true,
        session: mapApiUserToSession(res.user, res.csrfToken, res.expiresAt),
      };
    } catch (err) {
      if (err instanceof ApiError) {
        return { ok: false, error: err.message };
      }
      return { ok: false, error: 'Tidak dapat terhubung ke server autentikasi.' };
    }
  },

  async logout(): Promise<void> {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', body: {} });
    } finally {
      setCsrfToken(null);
    }
  },
};
