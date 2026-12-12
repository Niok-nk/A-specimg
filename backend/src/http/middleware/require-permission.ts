import type { FastifyRequest } from 'fastify';

import type { Authorizer } from '../../domain/authorizer.js';
import { ForbiddenError, UnauthorizedError } from '../../domain/errors.js';
import type { Permission } from '../../domain/rbac.js';

/**
 * Middleware de autorizacion por permiso.
 * 401 si no hay sesion; 403 si el permiso no esta en el set efectivo.
 * Las denegaciones quedan registradas como evento de seguridad.
 */
export function requirePermission(authorizer: Authorizer, permission: Permission) {
  return async (request: FastifyRequest): Promise<void> => {
    if (!request.user) throw new UnauthorizedError();

    if (await authorizer.can(request.user.id, permission)) return;

    request.log.warn(
      {
        audit: 'authz.denied',
        permission,
        userId: request.user.id,
        route: request.routeOptions.url,
        ip: request.ip,
      },
      'authz_denied',
    );

    throw new ForbiddenError('missing_permission', `Falta el permiso "${permission}".`);
  };
}
