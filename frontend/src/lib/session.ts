import { ApiError, api, type MeResponse, type Permission } from './api';

/**
 * Estado de sesion del frontend.
 *
 * El backend es la unica fuente de verdad: aqui solo cacheamos `/me` para no
 * repetir la peticion en cada navegacion y para ocultar acciones sin permiso.
 * Un 401 siempre significa "no hay sesion".
 */
let cached: MeResponse | null = null;
let inflight: Promise<MeResponse | null> | null = null;

export async function loadSession(force = false): Promise<MeResponse | null> {
  if (!force && cached) return cached;
  if (!force && inflight) return inflight;

  inflight = (async () => {
    try {
      cached = await api.me();
      return cached;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        cached = null;
        return null;
      }
      throw error;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/** Devuelve la sesion o redirige a /login conservando el destino. */
export async function requireSession(): Promise<MeResponse | null> {
  const session = await loadSession();
  if (!session) {
    redirectToLogin();
    return null;
  }
  return session;
}

export function redirectToLogin(): void {
  const next = `${window.location.pathname}${window.location.search}`;
  const target = next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`;
  window.location.replace(target);
}

export function can(session: MeResponse | null, permission: Permission): boolean {
  return session?.permissions.includes(permission) ?? false;
}

export function clearSession(): void {
  cached = null;
}
