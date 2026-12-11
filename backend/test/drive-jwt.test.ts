import assert from 'node:assert/strict';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { describe, it } from 'node:test';

import { createSignedJwt } from '../src/infrastructure/storage/google-drive.storage.js';

/**
 * Verifica la construccion del JWT de la cuenta de servicio sin llamar a
 * Google: firma con una clave local y valida la firma con la publica.
 */
const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const account = {
  client_email: 'exportaciones@specimg.iam.gserviceaccount.com',
  private_key: privateKey,
  token_uri: 'https://oauth2.googleapis.com/token',
};

const NOW = 1_800_000_000;

function decode(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
}

describe('JWT de Google Drive', () => {
  it('tiene el formato header.payload.signature', () => {
    const jwt = createSignedJwt(account, NOW);
    assert.equal(jwt.split('.').length, 3);
  });

  it('el header declara RS256', () => {
    const jwt = createSignedJwt(account, NOW);
    const [header] = jwt.split('.');
    assert.deepEqual(decode(header!), { alg: 'RS256', typ: 'JWT' });
  });

  it('los claims incluyen iss, scope, aud, iat y exp de una hora', () => {
    const jwt = createSignedJwt(account, NOW);
    const claims = decode(jwt.split('.')[1]!);

    assert.equal(claims.iss, account.client_email);
    assert.equal(claims.scope, 'https://www.googleapis.com/auth/drive');
    assert.equal(claims.aud, 'https://oauth2.googleapis.com/token');
    assert.equal(claims.iat, NOW);
    assert.equal(claims.exp, NOW + 3600);
  });

  it('la firma es valida con la clave publica', () => {
    const jwt = createSignedJwt(account, NOW);
    const [header, claims, signature] = jwt.split('.');

    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${header}.${claims}`);

    assert.equal(verifier.verify(publicKey, signature!, 'base64url'), true);
  });

  it('una firma alterada no valida', () => {
    const jwt = createSignedJwt(account, NOW);
    const [header, claims] = jwt.split('.');

    const verifier = createVerify('RSA-SHA256');
    verifier.update(`${header}.${claims}b`);

    assert.equal(verifier.verify(publicKey, jwt.split('.')[2]!, 'base64url'), false);
  });

  it('usa el token_uri de la cuenta cuando viene en el JSON', () => {
    const jwt = createSignedJwt({ ...account, token_uri: 'https://example.test/token' }, NOW);
    const claims = decode(jwt.split('.')[1]!);
    assert.equal(claims.aud, 'https://example.test/token');
  });
});
