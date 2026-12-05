import type { FastifyPluginAsync } from 'fastify';

import { Authorizer } from '../../domain/authorizer.js';

/** Identidad de la sesion + permisos efectivos en una sola llamada. */
export function meRoutes(authorizer: Authorizer): FastifyPluginAsync {
  return async (app) => {
    app.get('/me', async (request, reply) => {
      // El plugin de auth garantiza `user` en rutas no publicas.
      const user = request.user!;
      const permissions = await authorizer.list(user.id);

      reply.header('cache-control', 'no-store');
      return { user, permissions };
    });
  };
}
