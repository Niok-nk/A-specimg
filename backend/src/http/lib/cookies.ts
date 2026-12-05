import type { CookieSerializeOptions } from '@fastify/cookie';

import type { AppConfig } from '../../config/env.js';

/** Opciones de la cookie de sesion: HttpOnly, SameSite=Lax, Secure en prod. */
export function sessionCookieOptions(config: AppConfig): CookieSerializeOptions {
  return {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: '/',
    maxAge: Math.floor(config.session.ttlMs / 1000),
  };
}

export function clearSessionCookieOptions(config: AppConfig): CookieSerializeOptions {
  return {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    path: '/',
  };
}
