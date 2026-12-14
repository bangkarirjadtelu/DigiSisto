export type RoleCode = 'super_admin' | 'admin_sdm' | 'operator' | 'viewer';

export type AuthUser = {
  id: string;
  nip: string;
  email: string;
  name: string;
  initials: string;
  role: RoleCode | string;
  roleName: string;
  unit: string;
  unitCode: string | null;
  permissions: string[];
};

export type AuthSession = {
  user: AuthUser;
  loggedInAt: string;
  expiresAt?: string;
  csrfToken?: string;
};

export type LoginResult =
  | { ok: true; session: AuthSession }
  | { ok: false; error: string };
