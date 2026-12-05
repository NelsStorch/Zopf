import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { CreateUserSchema, UpdateUserSchema, type AdminUserRow, type AdminAuditLogRow } from '@zopf/shared';
import { prisma } from '../lib/prisma.js';
import { audit } from '../lib/audit.js';

const IdParams = z.object({ id: z.coerce.number().int().positive() });

export async function adminUserRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.authenticate);

  // ---------------------------------------------------------------- list users
  app.get('/users', async (): Promise<AdminUserRow[]> => {
    const users = await prisma.user.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        username: true,
        displayName: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return users.map((u) => ({
      ...u,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    }));
  });

  // ---------------------------------------------------------------- create user
  app.post('/users', { schema: { body: CreateUserSchema } }, async (request, reply) => {
    const input = CreateUserSchema.parse(request.body);
    const existing = await prisma.user.findFirst({
      where: { username: { equals: input.username, mode: 'insensitive' } },
    });

    if (existing) {
      return reply.status(409).send({ error: 'username_taken' });
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await prisma.user.create({
      data: {
        username: input.username.toLowerCase(),
        displayName: input.displayName?.trim() || null,
        passwordHash,
        mustChangePassword: input.mustChangePassword,
        isActive: true,
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await audit(request, 'user_created', 'user', user.id, { username: user.username }, request.auth.id);

    return reply.status(201).send({
      ...user,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    });
  });

  // ---------------------------------------------------------------- update user
  app.patch('/users/:id', { schema: { params: IdParams, body: UpdateUserSchema } }, async (request, reply) => {
    const { id } = IdParams.parse(request.params);
    const input = UpdateUserSchema.parse(request.body);

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return reply.status(404).send({ error: 'not_found' });

    // Prevent deactivating own account
    if (input.isActive === false && id === request.auth.id) {
      return reply.status(400).send({ error: 'cannot_deactivate_self' });
    }

    const data: {
      displayName?: string | null;
      isActive?: boolean;
      passwordHash?: string;
      mustChangePassword?: boolean;
      tokenVersion?: { increment: number };
    } = {};

    if (input.displayName !== undefined) {
      data.displayName = input.displayName?.trim() || null;
    }

    if (input.isActive !== undefined) {
      data.isActive = input.isActive;
      if (!input.isActive) {
        // Invalidate sessions immediately
        data.tokenVersion = { increment: 1 };
      }
    }

    if (input.mustChangePassword !== undefined) {
      data.mustChangePassword = input.mustChangePassword;
    }

    if (input.newPassword) {
      data.passwordHash = await bcrypt.hash(input.newPassword, 12);
      data.mustChangePassword = input.mustChangePassword ?? true;
      data.tokenVersion = { increment: 1 };
    }

    const updated = await prisma.user.update({
      where: { id },
      data,
      select: {
        id: true,
        username: true,
        displayName: true,
        isActive: true,
        mustChangePassword: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await audit(request, 'user_updated', 'user', id, { updatedFields: Object.keys(data) }, request.auth.id);

    return {
      ...updated,
      lastLoginAt: updated.lastLoginAt ? updated.lastLoginAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  });

  // ---------------------------------------------------------------- delete user
  app.delete('/users/:id', { schema: { params: IdParams } }, async (request, reply) => {
    const { id } = IdParams.parse(request.params);

    if (id === request.auth.id) {
      return reply.status(400).send({ error: 'cannot_delete_self' });
    }

    const totalUsers = await prisma.user.count({ where: { isActive: true } });
    if (totalUsers <= 1) {
      return reply.status(400).send({ error: 'cannot_delete_last_user' });
    }

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return reply.status(404).send({ error: 'not_found' });

    await prisma.user.delete({ where: { id } });
    await audit(request, 'user_deleted', 'user', id, { username: user.username }, request.auth.id);

    return { success: true };
  });

  // ---------------------------------------------------------------- audit logs
  app.get('/audit-logs', async (): Promise<AdminAuditLogRow[]> => {
    const logs = await prisma.auditLog.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
          },
        },
      },
    });

    return logs.map((l) => ({
      id: l.id,
      action: l.action,
      entity: l.entity,
      entityId: l.entityId,
      data: l.data,
      createdAt: l.createdAt.toISOString(),
      user: l.user,
    }));
  });
}
