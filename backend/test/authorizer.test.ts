import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { Authorizer } from '../src/domain/authorizer.js';
import type { PermissionResolver } from '../src/domain/ports.js';
import type { Permission } from '../src/domain/rbac.js';

function resolverWith(...permissions: Permission[]): PermissionResolver {
  return { permissionsFor: async () => new Set(permissions) };
}

describe('Authorizer (RBAC puro)', () => {
  it('permite cuando el permiso esta en el set efectivo', async () => {
    const authorizer = new Authorizer(resolverWith('ver_ficha'));
    assert.equal(await authorizer.can('u1', 'ver_ficha'), true);
    await authorizer.assert('u1', 'ver_ficha'); // no lanza
  });

  it('niega con 403 y codigo estable cuando falta el permiso', async () => {
    const authorizer = new Authorizer(resolverWith('ver_ficha'));
    assert.equal(await authorizer.can('u1', 'editar_ficha'), false);

    await assert.rejects(
      () => authorizer.assert('u1', 'editar_ficha'),
      (error: { statusCode?: number; code?: string }) =>
        error.statusCode === 403 && error.code === 'missing_permission',
    );
  });

  it('lista los permisos efectivos', async () => {
    const authorizer = new Authorizer(resolverWith('ver_ficha', 'exportar_masivo'));
    assert.deepEqual((await authorizer.list('u1')).sort(), ['exportar_masivo', 'ver_ficha']);
  });

  it('un usuario sin roles no tiene permisos', async () => {
    const authorizer = new Authorizer(resolverWith());
    assert.equal(await authorizer.can('u1', 'ver_ficha'), false);
  });
});
