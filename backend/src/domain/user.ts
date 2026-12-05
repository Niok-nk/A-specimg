import type { RoleName } from './rbac.js';

/** Usuario tal como lo devuelve el repositorio (incluye hash: uso interno). */
export interface UserRecord {
  id: string;
  coduser: string;
  email: string;
  name: string;
  passwordHash: string;
  active: boolean;
  failedAttempts: number;
  lockedUntil: Date | null;
  roles: RoleName[];
}

/** Usuario seguro para respuestas HTTP: nunca incluye passwordHash. */
export interface PublicUser {
  id: string;
  coduser: string;
  email: string;
  name: string;
  active: boolean;
  roles: RoleName[];
}

/** Identidad resuelta de una sesion: lo que ve `request.user`. */
export interface SessionUser {
  id: string;
  coduser: string;
  email: string;
  name: string;
  roles: RoleName[];
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    coduser: user.coduser,
    email: user.email,
    name: user.name,
    active: user.active,
    roles: user.roles,
  };
}

export function toSessionUser(user: UserRecord): SessionUser {
  return {
    id: user.id,
    coduser: user.coduser,
    email: user.email,
    name: user.name,
    roles: user.roles,
  };
}
