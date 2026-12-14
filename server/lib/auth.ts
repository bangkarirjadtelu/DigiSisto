import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import type { IncomingMessage } from 'node:http';
import { getDb, schema } from '../../db/index.js';
import {
  HttpError,
  SESSION_COOKIE_NAME,
  getClientIp,
  parseCookies,
} from './http.js';
import {
  generateOpaqueToken,
  getAllowedOrigins,
  getSessionTtlMs,
  hashSessionToken,
  safeCompareStrings,
} from './security.js';

export type RoleCode = 'super_admin' | 'admin_sdm' | 'operator' | 'viewer';

export type Permission =
  | 'users:read'
  | 'users:manage'
  | 'roles:manage'
  | 'employees:read'
  | 'employees:write'
  | 'employees:delete'
  | 'formations:read'
  | 'formations:write'
  | 'external:read'
  | 'external:write'
  | 'import:execute'
  | 'reports:read'
  | 'reports:export'
  | 'audit:read';

export interface AuthenticatedSession {
  sessionId: string;
  csrfToken: string;
  expiresAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    nip: string | null;
    unitCode: string | null;
    role: RoleCode;
    roleName: string;
    permissions: string[];
  };
}

export async function authenticateRequest(req: IncomingMessage): Promise<AuthenticatedSession> {
  const cookies = parseCookies(req);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) {
    throw new HttpError(401, 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.', 'UNAUTHORIZED');
  }

  const tokenHash = hashSessionToken(rawToken);
  const db = getDb();
  const now = new Date();

  const rows = await db
    .select({
      sessionId: schema.userSessions.id,
      csrfToken: schema.userSessions.csrfToken,
      expiresAt: schema.userSessions.expiresAt,
      revokedAt: schema.userSessions.revokedAt,
      userId: schema.users.id,
      userName: schema.users.name,
      userEmail: schema.users.email,
      userNip: schema.users.nip,
      userUnitCode: schema.users.unitCode,
      userIsActive: schema.users.isActive,
      roleCode: schema.roles.code,
      roleName: schema.roles.name,
      rolePermissions: schema.roles.permissions,
    })
    .from(schema.userSessions)
    .innerJoin(schema.users, eq(schema.userSessions.userId, schema.users.id))
    .innerJoin(schema.roles, eq(schema.users.roleId, schema.roles.id))
    .where(
      and(
        eq(schema.userSessions.tokenHash, tokenHash),
        isNull(schema.userSessions.revokedAt),
        gte(schema.userSessions.expiresAt, now),
      ),
    )
    .limit(1);

  const row = rows[0];
  if (!row || !row.userIsActive) {
    throw new HttpError(401, 'Sesi sudah berakhir atau tidak valid. Silakan masuk kembali.', 'SESSION_INVALID');
  }

  return {
    sessionId: row.sessionId,
    csrfToken: row.csrfToken,
    expiresAt: row.expiresAt.toISOString(),
    user: {
      id: row.userId,
      name: row.userName,
      email: row.userEmail,
      nip: row.userNip,
      unitCode: row.userUnitCode,
      role: row.roleCode as RoleCode,
      roleName: row.roleName,
      permissions: Array.isArray(row.rolePermissions) ? row.rolePermissions : [],
    },
  };
}

export function assertCsrfValid(req: IncomingMessage, expectedCsrfToken: string): void {
  const originHeader = req.headers.origin;
  const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (origin) {
    const allowed = getAllowedOrigins(req);
    if (!allowed.has(origin)) {
      throw new HttpError(403, 'Origin permintaan tidak diizinkan.', 'CSRF_ORIGIN_BLOCKED');
    }
  }

  const headerToken = req.headers['x-csrf-token'];
  const provided = Array.isArray(headerToken) ? headerToken[0] : headerToken;
  if (!provided || !safeCompareStrings(provided, expectedCsrfToken)) {
    throw new HttpError(403, 'Token CSRF tidak valid atau hilang.', 'CSRF_INVALID');
  }
}

export function assertPermission(session: AuthenticatedSession, permission: Permission): void {
  if (session.user.role === 'super_admin') {
    return;
  }
  if (!session.user.permissions.includes(permission)) {
    throw new HttpError(403, 'Anda tidak memiliki hak akses untuk tindakan ini.', 'FORBIDDEN');
  }
}

export function resolveUnitScope(
  session: AuthenticatedSession,
  requestedUnit?: string | null,
): string | null {
  const normalizedRequest = requestedUnit?.trim() ? requestedUnit.trim() : null;
  if (session.user.role === 'operator' && session.user.unitCode) {
    if (normalizedRequest && normalizedRequest !== 'all' && normalizedRequest !== session.user.unitCode) {
      throw new HttpError(
        403,
        'Operator hanya dapat mengakses data pada unit kerjanya sendiri.',
        'UNIT_SCOPE_FORBIDDEN',
      );
    }
    return session.user.unitCode;
  }
  if (!normalizedRequest || normalizedRequest === 'all') {
    return null;
  }
  return normalizedRequest;
}

export function assertRecordUnitAllowed(session: AuthenticatedSession, recordUnitCode: string): void {
  if (session.user.role === 'operator' && session.user.unitCode) {
    if (recordUnitCode !== session.user.unitCode) {
      throw new HttpError(
        403,
        'Akses ditolak: data berada di luar kewenangan unit kerja Anda.',
        'UNIT_SCOPE_FORBIDDEN',
      );
    }
  }
}

export async function createUserSession(
  userId: string,
  req: IncomingMessage,
): Promise<{ rawToken: string; csrfToken: string; expiresAt: Date }> {
  const db = getDb();
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const csrfToken = generateOpaqueToken(24);
  const expiresAt = new Date(Date.now() + getSessionTtlMs());
  const ipAddress = getClientIp(req);
  const userAgentHeader = req.headers['user-agent'];
  const userAgent = (Array.isArray(userAgentHeader) ? userAgentHeader[0] : userAgentHeader || '').slice(0, 300);

  await db.insert(schema.userSessions).values({
    userId,
    tokenHash,
    csrfToken,
    ipAddress,
    userAgent,
    expiresAt,
  });

  return { rawToken, csrfToken, expiresAt };
}

export async function checkLoginRateLimit(identifier: string, ipAddress: string): Promise<void> {
  const db = getDb();
  const windowStart = new Date(Date.now() - 15 * 60 * 1000);

  const [byIdentifier, byIp] = await Promise.all([
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.loginAttempts)
      .where(
        and(
          eq(schema.loginAttempts.identifier, identifier.toLowerCase()),
          eq(schema.loginAttempts.succeeded, false),
          gte(schema.loginAttempts.attemptedAt, windowStart),
        ),
      ),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.loginAttempts)
      .where(
        and(
          eq(schema.loginAttempts.ipAddress, ipAddress),
          eq(schema.loginAttempts.succeeded, false),
          gte(schema.loginAttempts.attemptedAt, windowStart),
        ),
      ),
  ]);

  const idFailures = byIdentifier[0]?.count ?? 0;
  const ipFailures = byIp[0]?.count ?? 0;

  if (idFailures >= 5 || ipFailures >= 15) {
    throw new HttpError(
      429,
      'Terlalu banyak percobaan masuk yang gagal. Silakan tunggu 15 menit sebelum mencoba lagi.',
      'RATE_LIMITED',
    );
  }
}

export async function recordLoginAttempt(
  identifier: string,
  ipAddress: string,
  succeeded: boolean,
): Promise<void> {
  const db = getDb();
  await db.insert(schema.loginAttempts).values({
    identifier: identifier.toLowerCase().slice(0, 255),
    ipAddress: ipAddress.slice(0, 64),
    succeeded,
  });
}

export async function writeAuditLog(params: {
  actorUserId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  status?: 'SUCCESS' | 'FAILED' | 'DENIED';
  ipAddress?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    const db = getDb();
    await db.insert(schema.auditLogs).values({
      actorUserId: params.actorUserId ?? null,
      actorEmail: params.actorEmail ?? null,
      actorRole: params.actorRole ?? null,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId ?? null,
      status: params.status ?? 'SUCCESS',
      ipAddress: params.ipAddress ?? null,
      metadata: params.metadata ?? null,
    });
  } catch {
    // Audit write failure tidak boleh membocorkan detail DB
  }
}

export async function listRecentActiveSessions(userId: string) {
  const db = getDb();
  return db
    .select({
      id: schema.userSessions.id,
      ipAddress: schema.userSessions.ipAddress,
      expiresAt: schema.userSessions.expiresAt,
      createdAt: schema.userSessions.createdAt,
    })
    .from(schema.userSessions)
    .where(and(eq(schema.userSessions.userId, userId), isNull(schema.userSessions.revokedAt)))
    .orderBy(desc(schema.userSessions.createdAt))
    .limit(10);
}
