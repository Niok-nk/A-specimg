import type { FastifyPluginAsync } from 'fastify';

import type { Authorizer } from '../../domain/authorizer.js';
import {
  PERMISSIONS,
  PERMISSION_DESCRIPTIONS,
  ROLES,
  ROLE_INFO,
  ROLE_PERMISSIONS,
} from '../../domain/rbac.js';
import { requirePermission } from '../middleware/require-permission.js';

/**
 * Catalogo de roles/permisos para la pantalla de Usuarios.
 * Los roles son fijos: se leen del codigo, no de la base.
 */
export function metaRoutes(authorizer: Authorizer): FastifyPluginAsync {
  return async (app) => {
    app.get(
      '/meta/roles',
      { preHandler: requirePermission(authorizer, 'gestionar_usuarios') },
      async () => ({
        roles: ROLES.map((name) => ({
          name,
          ...ROLE_INFO[name],
          permissions: [...ROLE_PERMISSIONS[name]],
        })),
        permissions: PERMISSIONS.map((key) => ({ key, description: PERMISSION_DESCRIPTIONS[key] })),
      }),
    );
  };
}
