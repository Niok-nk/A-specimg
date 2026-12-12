import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  assertPasswordPolicy,
  hashPassword,
  needsRehash,
  verifyPassword,
} from '../src/domain/password.js';

describe('hash de claves (scrypt)', () => {
  it('genera el formato scrypt$N$r$p$salt$hash con los parametros actuales', async () => {
    const hash = await hashPassword('ClaveSegura.2026');
    assert.match(hash, /^scrypt\$32768\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
    assert.equal(needsRehash(hash), false);
  });

  it('verifica la clave correcta y rechaza otra', async () => {
    const hash = await hashPassword('ClaveSegura.2026');
    assert.equal(await verifyPassword('ClaveSegura.2026', hash), true);
    assert.equal(await verifyPassword('ClaveSegura.2027', hash), false);
  });

  it('nunca acepta formatos desconocidos (ni MD5)', async () => {
    assert.equal(await verifyPassword('x', 'md5$5d41402abc4b2a76b9719d911017c592'), false);
    assert.equal(needsRehash('md5$5d41402abc4b2a76b9719d911017c592'), true);
  });
});

describe('politica de claves', () => {
  it('exige 12 caracteres y bloquea claves comunes', () => {
    assert.throws(() => assertPasswordPolicy('corta'), /12 caracteres/);
    assert.throws(() => assertPasswordPolicy('123456789012'), /comun/);
  });

  it('rechaza la clave igual al usuario o al correo', () => {
    assert.throws(
      () => assertPasswordPolicy('unusuariolargo', { coduser: 'unusuariolargo' }),
      /usuario/,
    );
    assert.throws(
      () => assertPasswordPolicy('correo@ejemplo.com', { email: 'correo@ejemplo.com' }),
      /correo/,
    );
  });

  it('acepta una clave razonable', () => {
    assertPasswordPolicy('ClaveSegura.2026', { coduser: 'admin', email: 'admin@x.com' });
  });
});
