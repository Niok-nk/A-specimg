import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

import { ValidationError } from './errors.js';

/** Envoltorio tipado: `scrypt` tiene sobrecargas y promisify elige la de 3 args. */
function scryptAsync(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

/**
 * Parametros de scrypt.
 *
 * N=2^15, r=8, p=1 => ~33 MB y ~100 ms por hash. Es el punto medio recomendado
 * por OWASP para despliegues con poca memoria (Render gratuito = 512 MB).
 * Subirlos es posible: `needsRehash` migra el hash en el siguiente login.
 */
const CURRENT = { N: 32768, r: 8, p: 1 } as const;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
// 128 * N * r = 33.5 MB; Node exige maxmem estrictamente mayor.
const MAX_MEM = 128 * CURRENT.N * CURRENT.r * 2;

const PASSWORD_MIN_LENGTH = 12;
const MAX_LENGTH = 200;

const COMMON_PASSWORDS = new Set([
  '123456789012',
  'password1234',
  'contrasena123',
  'qwertyuiop12',
  'admin1234567',
  '1234567890123',
  'administrador',
]);

export interface PasswordPolicyContext {
  coduser?: string;
  email?: string;
}

/**
 * Valida la politica de claves antes de hashear.
 * Lanza ValidationError con un mensaje apto para mostrar en la UI.
 */
export function assertPasswordPolicy(plain: string, context: PasswordPolicyContext = {}): void {
  if (plain.length < PASSWORD_MIN_LENGTH) {
    throw new ValidationError(`La clave debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`);
  }
  if (plain.length > MAX_LENGTH) {
    throw new ValidationError(`La clave no puede superar ${MAX_LENGTH} caracteres.`);
  }
  if (plain.trim() !== plain) {
    throw new ValidationError('La clave no puede empezar ni terminar con espacios.');
  }
  const lower = plain.toLowerCase();
  if (COMMON_PASSWORDS.has(lower)) {
    throw new ValidationError('Esa clave es demasiado comun. Elige otra.');
  }
  if (context.coduser && lower === context.coduser.toLowerCase()) {
    throw new ValidationError('La clave no puede ser igual al usuario.');
  }
  if (context.email && lower === context.email.toLowerCase()) {
    throw new ValidationError('La clave no puede ser igual al correo.');
  }
}

/** Devuelve `scrypt$N$r$p$saltHex$hashHex`. */
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const derived = (await scryptAsync(plain, salt, KEY_LENGTH, {
    N: CURRENT.N,
    r: CURRENT.r,
    p: CURRENT.p,
    maxmem: MAX_MEM,
  })) as Buffer;

  return [
    'scrypt',
    CURRENT.N,
    CURRENT.r,
    CURRENT.p,
    salt.toString('hex'),
    derived.toString('hex'),
  ].join('$');
}

/** Verificacion en tiempo constante. Cualquier formato desconocido falla. */
export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parsed = parseStoredHash(stored);
  if (!parsed) return false;

  try {
    const derived = (await scryptAsync(plain, parsed.salt, parsed.hash.length, {
      N: parsed.N,
      r: parsed.r,
      p: parsed.p,
      maxmem: Math.max(MAX_MEM, 128 * parsed.N * parsed.r * 2),
    })) as Buffer;

    if (derived.length !== parsed.hash.length) return false;
    return timingSafeEqual(derived, parsed.hash);
  } catch {
    return false;
  }
}

/**
 * Consume el mismo tiempo que una verificacion real.
 * Se usa cuando el usuario no existe, para no filtrar por tiempos de respuesta
 * que identificadores estan registrados.
 */
export async function burnPasswordTime(plain: string): Promise<void> {
  await hashPassword(plain);
}

/** true si el hash fue creado con parametros distintos a los actuales. */
export function needsRehash(stored: string): boolean {
  const parsed = parseStoredHash(stored);
  if (!parsed) return true;
  return parsed.N !== CURRENT.N || parsed.r !== CURRENT.r || parsed.p !== CURRENT.p;
}

interface ParsedHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
}

function parseStoredHash(stored: string): ParsedHash | null {
  const parts = stored.split('$');
  if (parts.length !== 6) return null;

  const [scheme, nRaw, rRaw, pRaw, saltHex, hashHex] = parts;
  if (scheme !== 'scrypt' || !nRaw || !rRaw || !pRaw || !saltHex || !hashHex) return null;

  const N = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return null;
  if (N < 1024 || r < 1 || p < 1) return null;

  try {
    const salt = Buffer.from(saltHex, 'hex');
    const hash = Buffer.from(hashHex, 'hex');
    if (salt.length < 8 || hash.length < 16) return null;
    return { N, r, p, salt, hash };
  } catch {
    return null;
  }
}
