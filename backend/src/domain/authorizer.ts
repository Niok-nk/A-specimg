import { ForbiddenError } from './errors.js';
import type { Permission } from './rbac.js';
import type { PermissionResolver } from './ports.js';

/**
 * Motor de autorizacion RBAC. TypeScript puro: sin HTTP, sin Prisma, sin cache.
 *
 * El resolver se consulta en cada peticion, de modo que un cambio de rol o de
 * permisos aplica de inmediato (no hay sesiones con permisos congelados).
 */
export class Authorizer {
  constructor(private readonly resolver: PermissionResolver) {}

  async can(userId: string, permission: Permission): Promise<boolean> {
    const permissions = await this.resolver.permissionsFor(userId);
    return permissions.has(permission);
  }

  async assert(userId: string, permission: Permission): Promise<void> {
    if (!(await this.can(userId, permission))) {
      throw new ForbiddenError('missing_permission', `Falta el permiso "${permission}".`);
    }
  }

  async list(userId: string): Promise<Permission[]> {
    const permissions = await this.resolver.permissionsFor(userId);
    return [...permissions];
  }
}
