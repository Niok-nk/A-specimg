import type { PrismaClient } from '@prisma/client';

import type { PermissionResolver } from '../../domain/ports.js';
import { isPermission, type Permission } from '../../domain/rbac.js';

/**
 * Resuelve los permisos efectivos de un usuario: roles -> permisos.
 * Sin cache: un cambio de rol aplica en la siguiente peticion.
 */
export class PrismaPermissionResolver implements PermissionResolver {
  constructor(private readonly prisma: PrismaClient) {}

  async permissionsFor(userId: string): Promise<ReadonlySet<Permission>> {
    const rows = await this.prisma.roleUser.findMany({
      where: { userId },
      select: {
        role: { select: { permissions: { select: { permission: { select: { key: true } } } } } },
      },
    });

    const result = new Set<Permission>();
    for (const row of rows) {
      for (const link of row.role.permissions) {
        if (isPermission(link.permission.key)) result.add(link.permission.key);
      }
    }
    return result;
  }
}
