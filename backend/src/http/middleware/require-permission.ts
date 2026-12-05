import type { FastifyRequest } from 'fastify';

import type { Authorizer } from '../../domain/authorizer.js';
import { UnauthorizedError } from '../../domain/errors.js';
import type { Permission } from '../../domain/rbac.js';

/**
 * Middleware de autorizacion por permiso.
 * 401 si no hay sesion; 403 si el permiso no esta en el set efectivo.
 */
export function requirePermission(authorizer: Authorizer, permission: Permission) {
  return async (request: FastifyRequest): Promise<void> => {
    if (!request.user) throw new UnauthorizedError();
    await authorizer.assert(request.user.id, permission);
  };
}
