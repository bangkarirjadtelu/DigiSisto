import { and, eq, isNull, or } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { getDb, schema } from '../../db/index.js';
import {
  assertCsrfValid,
  authenticateRequest,
  checkLoginRateLimit,
  createUserSession,
  recordLoginAttempt,
  writeAuditLog,
} from '../lib/auth.js';
import {
  HttpError,
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  getClientIp,
  parseCookies,
  readJsonBody,
  sendJson,
  serializeSessionCookie,
} from '../lib/http.js';
import { getSessionTtlMs, hashSessionToken, verifyPassword } from '../lib/security.js';

const loginSchema = z
  .object({
    identifier: z.string().trim().min(3, 'Email atau NIP wajib diisi.').max(255),
    password: z.string().min(1, 'Kata sandi wajib diisi.').max(200),
  })
  .strict();

export async function handleAuthRoute(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
): Promise<void> {
  const action = segments[0] || 'session';
  const method = (req.method || 'GET').toUpperCase();

  if (action === 'session' && method === 'GET') {
    const cookies = parseCookies(req);
    if (!cookies[SESSION_COOKIE_NAME]) {
      sendJson(res, 200, { ok: true, authenticated: false, user: null, csrfToken: null });
      return;
    }

    try {
      const session = await authenticateRequest(req);
      sendJson(res, 200, {
        ok: true,
        authenticated: true,
        user: session.user,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
      });
    } catch {
      res.setHeader('Set-Cookie', clearSessionCookie(req));
      sendJson(res, 200, { ok: true, authenticated: false, user: null, csrfToken: null });
    }
    return;
  }

  if (action === 'login' && method === 'POST') {
    const payload = await readJsonBody(req, loginSchema);
    const identifier = payload.identifier.trim();
    const normalizedEmail = identifier.toLowerCase();
    const ipAddress = getClientIp(req);

    await checkLoginRateLimit(normalizedEmail, ipAddress);

    const db = getDb();
    const rows = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        nip: schema.users.nip,
        unitCode: schema.users.unitCode,
        passwordHash: schema.users.passwordHash,
        isActive: schema.users.isActive,
        roleCode: schema.roles.code,
        roleName: schema.roles.name,
        rolePermissions: schema.roles.permissions,
      })
      .from(schema.users)
      .innerJoin(schema.roles, eq(schema.users.roleId, schema.roles.id))
      .where(or(eq(schema.users.email, normalizedEmail), eq(schema.users.nip, identifier)))
      .limit(1);

    const userRow = rows[0];
    if (!userRow || !userRow.isActive) {
      await recordLoginAttempt(normalizedEmail, ipAddress, false);
      await writeAuditLog({
        actorEmail: normalizedEmail,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'user_session',
        status: 'FAILED',
        ipAddress,
        metadata: { reason: userRow ? 'account_inactive' : 'invalid_credentials' },
      });
      throw new HttpError(401, 'Email/NIP atau kata sandi tidak valid.', 'INVALID_CREDENTIALS');
    }

    const passwordMatched = await verifyPassword(payload.password, userRow.passwordHash);
    if (!passwordMatched) {
      await recordLoginAttempt(normalizedEmail, ipAddress, false);
      await writeAuditLog({
        actorUserId: userRow.id,
        actorEmail: userRow.email,
        actorRole: userRow.roleCode,
        action: 'AUTH_LOGIN_FAILED',
        resourceType: 'user_session',
        status: 'FAILED',
        ipAddress,
        metadata: { reason: 'wrong_password' },
      });
      throw new HttpError(401, 'Email/NIP atau kata sandi tidak valid.', 'INVALID_CREDENTIALS');
    }

    await recordLoginAttempt(normalizedEmail, ipAddress, true);

    const { rawToken, csrfToken, expiresAt } = await createUserSession(userRow.id, req);
    await db
      .update(schema.users)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.users.id, userRow.id));

    await writeAuditLog({
      actorUserId: userRow.id,
      actorEmail: userRow.email,
      actorRole: userRow.roleCode,
      action: 'AUTH_LOGIN_SUCCESS',
      resourceType: 'user_session',
      ipAddress,
    });

    res.setHeader(
      'Set-Cookie',
      serializeSessionCookie(req, rawToken, Math.floor(getSessionTtlMs() / 1000)),
    );

    sendJson(res, 200, {
      ok: true,
      authenticated: true,
      csrfToken,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: userRow.id,
        name: userRow.name,
        email: userRow.email,
        nip: userRow.nip,
        unitCode: userRow.unitCode,
        role: userRow.roleCode,
        roleName: userRow.roleName,
        permissions: Array.isArray(userRow.rolePermissions) ? userRow.rolePermissions : [],
      },
    });
    return;
  }

  if (action === 'logout' && method === 'POST') {
    const cookies = parseCookies(req);
    const rawToken = cookies[SESSION_COOKIE_NAME];
    const ipAddress = getClientIp(req);

    if (rawToken) {
      const session = await authenticateRequest(req).catch(() => null);
      if (session) {
        assertCsrfValid(req, session.csrfToken);
        const db = getDb();
        await db
          .update(schema.userSessions)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(schema.userSessions.tokenHash, hashSessionToken(rawToken)),
              isNull(schema.userSessions.revokedAt),
            ),
          );

        await writeAuditLog({
          actorUserId: session.user.id,
          actorEmail: session.user.email,
          actorRole: session.user.role,
          action: 'AUTH_LOGOUT',
          resourceType: 'user_session',
          resourceId: session.sessionId,
          ipAddress,
        });
      }
    }

    res.setHeader('Set-Cookie', clearSessionCookie(req));
    sendJson(res, 200, { ok: true, authenticated: false });
    return;
  }

  throw new HttpError(404, 'Endpoint autentikasi tidak ditemukan.', 'NOT_FOUND');
}
