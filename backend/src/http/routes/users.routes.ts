import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import type { UserService } from '../../application/user-service.js';
import type { Authorizer } from '../../domain/authorizer.js';
import { ROLES } from '../../domain/rbac.js';
import { requirePermission } from '../middleware/require-permission.js';
import { parseInput } from '../lib/validation.js';

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(200),
});

const createUserSchema = z.strictObject({
  coduser: z
    .string()
    .trim()
    .min(3, 'Minimo 3 caracteres.')
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Solo letras, numeros, punto, guion y guion bajo.'),
  email: z.string().trim().email('Correo invalido.').max(160),
  name: z.string().trim().min(2, 'Escribe el nombre.').max(120),
  password: z.string().min(12, 'Minimo 12 caracteres.').max(200),
  role: z.enum(ROLES),
});

const updateUserSchema = z
  .strictObject({
    name: z.string().trim().min(2).max(120).optional(),
    active: z.boolean().optional(),
    role: z.enum(ROLES).optional(),
    password: z.string().min(12, 'Minimo 12 caracteres.').max(200).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Indica al menos un campo a cambiar.',
  });

const idParamSchema = z.object({ id: z.string().min(1).max(64) });

export function usersRoutes(
  users: UserService,
  authorizer: Authorizer,
): FastifyPluginAsync {
  const canManage = { preHandler: requirePermission(authorizer, 'gestionar_usuarios') };

  return async (app) => {
    app.get('/users', canManage, async (request) => {
      const query = parseInput(listQuerySchema, request.query);
      return { users: await users.list(query.limit) };
    });

    app.post('/users', canManage, async (request, reply) => {
      const body = parseInput(createUserSchema, request.body);
      const user = await users.create(request.user!.id, body);
      return reply.code(201).send({ user });
    });

    app.patch('/users/:id', canManage, async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const body = parseInput(updateUserSchema, request.body);
      const user = await users.update(request.user!.id, id, body);
      return { user };
    });
  };
}
