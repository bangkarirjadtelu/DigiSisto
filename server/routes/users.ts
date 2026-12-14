import { desc, eq } from 'drizzle-orm';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { getDb, schema } from '../../db/index.js';
import {
  assertCsrfValid,
  assertPermission,
  authenticateRequest,
  writeAuditLog,
} from '../lib/auth.js';
import { HttpError, getClientIp, readJsonBody, sendJson } from '../lib/http.js';
import { hashPassword } from '../lib/security.js';

const createUserSchema = z
  .object({
    name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(150),
    email: z.string().trim().email('Format email tidak valid.').max(255),
    nip: z.string().trim().max(64).optional().nullable(),
    roleCode: z.enum(['super_admin', 'admin_sdm', 'operator', 'viewer']),
    unitCode: z.string().trim().max(64).optional().nullable(),
    password: z
      .string()
      .min(10, 'Kata sandi minimal 10 karakter.')
      .max(200)
      .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Kata sandi wajib mengandung huruf dan angka.'),
  })
  .strict();

const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    nip: z.string().trim().max(64).optional().nullable(),
    roleCode: z.enum(['super_admin', 'admin_sdm', 'operator', 'viewer']).optional(),
    unitCode: z.string().trim().max(64).optional().nullable(),
    isActive: z.boolean().optional(),
    password: z
      .string()
      .min(10, 'Kata sandi minimal 10 karakter.')
      .max(200)
      .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, 'Kata sandi wajib mengandung huruf dan angka.')
      .optional(),
  })
  .strict();

export async function handleUsersRoute(
  req: IncomingMessage,
  res: ServerResponse,
  segments: string[],
): Promise<void> {
  const session = await authenticateRequest(req);
  const method = (req.method || 'GET').toUpperCase();
  const db = getDb();

  if (segments[0] === 'roles' && method === 'GET') {
    assertPermission(session, 'users:read');
    const roleRows = await db
      .select({
        id: schema.roles.id,
        code: schema.roles.code,
        name: schema.roles.name,
        description: schema.roles.description,
        permissions: schema.roles.permissions,
      })
      .from(schema.roles)
      .orderBy(schema.roles.id);

    sendJson(res, 200, { ok: true, roles: roleRows });
    return;
  }

  if (segments.length === 0 && method === 'GET') {
    assertPermission(session, 'users:read');
    const userRows = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        nip: schema.users.nip,
        unitCode: schema.users.unitCode,
        isActive: schema.users.isActive,
        lastLoginAt: schema.users.lastLoginAt,
        createdAt: schema.users.createdAt,
        roleCode: schema.roles.code,
        roleName: schema.roles.name,
      })
      .from(schema.users)
      .innerJoin(schema.roles, eq(schema.users.roleId, schema.roles.id))
      .orderBy(desc(schema.users.createdAt));

    sendJson(res, 200, { ok: true, users: userRows });
    return;
  }

  if (segments.length === 0 && method === 'POST') {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'users:manage');
    const payload = await readJsonBody(req, createUserSchema);

    const roleRows = await db
      .select()
      .from(schema.roles)
      .where(eq(schema.roles.code, payload.roleCode))
      .limit(1);
    const role = roleRows[0];
    if (!role) {
      throw new HttpError(400, 'Role pengguna tidak valid.', 'INVALID_ROLE');
    }

    const passwordHash = await hashPassword(payload.password);
    const created = await db
      .insert(schema.users)
      .values({
        roleId: role.id,
        name: payload.name,
        email: payload.email.toLowerCase(),
        nip: payload.nip?.trim() || null,
        unitCode: payload.unitCode?.trim().toUpperCase() || null,
        passwordHash,
        isActive: true,
      })
      .returning({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        nip: schema.users.nip,
        unitCode: schema.users.unitCode,
        isActive: schema.users.isActive,
        createdAt: schema.users.createdAt,
      });

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'USER_CREATED',
      resourceType: 'user',
      resourceId: created[0]!.id,
      ipAddress: getClientIp(req),
      metadata: { roleCode: role.code, unitCode: created[0]!.unitCode },
    });

    sendJson(res, 201, {
      ok: true,
      user: {
        ...created[0]!,
        roleCode: role.code,
        roleName: role.name,
      },
    });
    return;
  }

  if (segments.length === 1 && (method === 'PATCH' || method === 'PUT')) {
    assertCsrfValid(req, session.csrfToken);
    assertPermission(session, 'users:manage');
    const targetUserId = segments[0]!;
    const payload = await readJsonBody(req, updateUserSchema);

    if (targetUserId === session.user.id && payload.isActive === false) {
      throw new HttpError(400, 'Anda tidak dapat menonaktifkan akun Anda sendiri.', 'SELF_DEACTIVATE');
    }

    const updateValues: Partial<typeof schema.users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (payload.name !== undefined) updateValues.name = payload.name;
    if (payload.nip !== undefined) updateValues.nip = payload.nip?.trim() || null;
    if (payload.unitCode !== undefined) {
      updateValues.unitCode = payload.unitCode?.trim().toUpperCase() || null;
    }
    if (payload.isActive !== undefined) updateValues.isActive = payload.isActive;
    if (payload.password !== undefined) {
      updateValues.passwordHash = await hashPassword(payload.password);
    }
    if (payload.roleCode !== undefined) {
      assertPermission(session, 'roles:manage');
      const roleRows = await db
        .select()
        .from(schema.roles)
        .where(eq(schema.roles.code, payload.roleCode))
        .limit(1);
      if (!roleRows[0]) {
        throw new HttpError(400, 'Role tidak ditemukan.', 'INVALID_ROLE');
      }
      updateValues.roleId = roleRows[0].id;
    }

    const updated = await db
      .update(schema.users)
      .set(updateValues)
      .where(eq(schema.users.id, targetUserId))
      .returning({
        id: schema.users.id,
        name: schema.users.name,
        email: schema.users.email,
        nip: schema.users.nip,
        unitCode: schema.users.unitCode,
        isActive: schema.users.isActive,
      });

    if (!updated[0]) {
      throw new HttpError(404, 'Pengguna tidak ditemukan.', 'NOT_FOUND');
    }

    if (payload.isActive === false || payload.roleCode !== undefined || payload.password !== undefined) {
      await db
        .update(schema.userSessions)
        .set({ revokedAt: new Date() })
        .where(eq(schema.userSessions.userId, targetUserId));
    }

    await writeAuditLog({
      actorUserId: session.user.id,
      actorEmail: session.user.email,
      actorRole: session.user.role,
      action: 'USER_UPDATED',
      resourceType: 'user',
      resourceId: targetUserId,
      ipAddress: getClientIp(req),
      metadata: {
        roleCode: payload.roleCode,
        isActive: payload.isActive,
        passwordChanged: Boolean(payload.password),
      },
    });

    sendJson(res, 200, { ok: true, user: updated[0] });
    return;
  }

  throw new HttpError(404, 'Endpoint pengguna tidak ditemukan.', 'NOT_FOUND');
}
