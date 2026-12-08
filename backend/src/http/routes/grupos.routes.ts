import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import type { GrupoService } from '../../application/grupo-service.js';
import type { Authorizer } from '../../domain/authorizer.js';
import { GRUPO_COLORS } from '../../domain/grupo.js';
import { requirePermission } from '../middleware/require-permission.js';
import { imageUrlSchema } from '../lib/schemas.js';
import { parseInput } from '../lib/validation.js';

const nameSchema = z.string().trim().min(2, 'Minimo 2 caracteres.').max(80);

const createSchema = z.strictObject({
  name: nameSchema,
  color: z.enum(GRUPO_COLORS).optional(),
});

const updateSchema = z
  .strictObject({
    name: nameSchema.optional(),
    color: z.enum(GRUPO_COLORS).optional(),
    position: z.number().int().min(0).max(9999).optional(),
    headerUrl: imageUrlSchema.nullable().optional(),
    headerX: z.number().int().min(0).max(900).optional(),
    headerScale: z.number().min(0.3).max(2.5).optional(),
    footerUrl: imageUrlSchema.nullable().optional(),
    footerX: z.number().int().min(0).max(900).optional(),
    footerScale: z.number().min(0.3).max(2.5).optional(),
    fondoUrl: imageUrlSchema.nullable().optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), {
    message: 'Indica al menos un campo a cambiar.',
  });

const idParamSchema = z.object({ id: z.string().min(1).max(64) });

export function gruposRoutes(grupos: GrupoService, authorizer: Authorizer): FastifyPluginAsync {
  const canView = { preHandler: requirePermission(authorizer, 'ver_ficha') };
  const canEdit = { preHandler: requirePermission(authorizer, 'editar_ficha') };
  const canDelete = { preHandler: requirePermission(authorizer, 'eliminar_ficha') };

  return async (app) => {
    app.get('/grupos', canView, async () => ({ grupos: await grupos.list() }));

    app.post('/grupos', canEdit, async (request, reply) => {
      const body = parseInput(createSchema, request.body);
      const grupo = await grupos.create(request.user!.id, body);
      return reply.code(201).send({ grupo });
    });

    app.patch('/grupos/:id', canEdit, async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const body = parseInput(updateSchema, request.body);
      return { grupo: await grupos.update(request.user!.id, id, body) };
    });

    app.delete('/grupos/:id', canDelete, async (request, reply) => {
      const { id } = parseInput(idParamSchema, request.params);
      await grupos.remove(request.user!.id, id);
      return reply.code(204).send();
    });
  };
}
