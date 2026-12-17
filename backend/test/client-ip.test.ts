import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { edgeIp, loginRateKey } from '../src/http/lib/client-ip.js';

describe('edgeIp (rate limiting)', () => {
  it('usa x-real-ip aunque request.ip venga de un X-Forwarded-For falsificado', () => {
    const req = {
      headers: { 'x-real-ip': '190.66.25.156', 'x-forwarded-for': '203.0.113.10' },
      ip: '203.0.113.10',
    };
    assert.equal(edgeIp(req), '190.66.25.156');
  });

  it('recorta espacios y usa el primer valor si es array', () => {
    assert.equal(edgeIp({ headers: { 'x-real-ip': '  10.0.0.1  ' }, ip: '1.1.1.1' }), '10.0.0.1');
    assert.equal(edgeIp({ headers: { 'x-real-ip': ['10.0.0.2', '10.0.0.3'] }, ip: '1.1.1.1' }), '10.0.0.2');
  });

  it('cae a request.ip si no hay x-real-ip (desarrollo local)', () => {
    assert.equal(edgeIp({ headers: {}, ip: '127.0.0.1' }), '127.0.0.1');
    assert.equal(edgeIp({ headers: { 'x-real-ip': '   ' }, ip: '127.0.0.1' }), '127.0.0.1');
  });
});

describe('loginRateKey', () => {
  it('limita por cuenta normalizada (sin depender de la IP)', () => {
    const a = loginRateKey({ headers: { 'x-real-ip': '1.1.1.1' }, ip: '1.1.1.1', body: { identifier: '  Admin ' } });
    const b = loginRateKey({ headers: { 'x-real-ip': '2.2.2.2' }, ip: '2.2.2.2', body: { identifier: 'admin' } });
    assert.equal(a, 'login:admin');
    assert.equal(b, 'login:admin');
  });

  it('sin identificador usa la IP del borde', () => {
    const key = loginRateKey({ headers: { 'x-real-ip': '9.9.9.9' }, ip: 'spoof', body: {} });
    assert.equal(key, 'login-ip:9.9.9.9');
    const empty = loginRateKey({ headers: { 'x-real-ip': '9.9.9.9' }, ip: 'spoof', body: null });
    assert.equal(empty, 'login-ip:9.9.9.9');
  });
});
