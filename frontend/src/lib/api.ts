/**
 * Cliente HTTP tipado.
 *
 * Todas las peticiones van a `/api/*` en el mismo origen (en produccion Vercel
 * reescribe hacia Render), por eso la cookie de sesion es first-party y se
 * envia con `credentials: 'include'`.
 */

import type { Ficha, FichaGrupo } from './fichas';

export type Role = 'admin' | 'creador' | 'visitante';

export type Permission =
  | 'ver_ficha'
  | 'descargar_ficha'
  | 'editar_ficha'
  | 'eliminar_ficha'
  | 'gestionar_assets'
  | 'importar_csv'
  | 'exportar_masivo'
  | 'gestionar_usuarios'
  | 'configurar_integraciones';

export interface SessionUser {
  id: string;
  coduser: string;
  email: string;
  name: string;
  roles: Role[];
}

export interface PublicUser extends SessionUser {
  active: boolean;
}

export interface MeResponse {
  user: SessionUser;
  permissions: Permission[];
}

export interface ValidationDetail {
  path: string;
  message: string;
}

export interface MediaFile {
  file: string;
  url: string;
  bytes: number;
  modifiedAt: string;
}

export interface RoleInfo {
  name: Role;
  label: string;
  description: string;
  permissions: Permission[];
}

export interface RolesCatalog {
  roles: RoleInfo[];
  permissions: { key: Permission; description: string }[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: ValidationDetail[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface ErrorPayload {
  error?: { code?: string; message?: string; details?: ValidationDetail[] };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  // FormData deja que el navegador fije el boundary; el resto va como JSON.
  if (init.body !== undefined && !(init.body instanceof FormData)) {
    headers.set('content-type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, { credentials: 'include', ...init, headers });
  } catch {
    throw new ApiError(0, 'network_error', 'No se pudo conectar con el servidor.');
  }

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = (payload as ErrorPayload | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'unknown_error',
      error?.message ?? 'Ocurrió un error inesperado.',
      error?.details,
    );
  }

  return payload as T;
}

export const api = {
  login(identifier: string, password: string, website = ''): Promise<MeResponse> {
    return request<MeResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, ...(website ? { website } : {}) }),
    });
  },

  logout(): Promise<{ ok: true }> {
    return request<{ ok: true }>('/auth/logout', { method: 'POST' });
  },

  me(): Promise<MeResponse> {
    return request<MeResponse>('/me');
  },

  listUsers(): Promise<{ users: PublicUser[] }> {
    return request<{ users: PublicUser[] }>('/users');
  },

  createUser(input: {
    coduser: string;
    email: string;
    name: string;
    password: string;
    role: Role;
  }): Promise<{ user: PublicUser }> {
    return request<{ user: PublicUser }>('/users', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateUser(
    id: string,
    patch: { name?: string; active?: boolean; role?: Role; password?: string },
  ): Promise<{ user: PublicUser }> {
    return request<{ user: PublicUser }>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  rolesCatalog(): Promise<RolesCatalog> {
    return request<RolesCatalog>('/meta/roles');
  },

  // ---------------------------------------------------------------- Fichas
  listFichas(params: { q?: string; status?: string; limit?: number; offset?: number } = {}) {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.status) search.set('status', params.status);
    if (params.limit !== undefined) search.set('limit', String(params.limit));
    if (params.offset !== undefined) search.set('offset', String(params.offset));
    const suffix = search.toString();

    return request<{ items: Ficha[]; total: number; limit: number; offset: number }>(
      suffix ? `/fichas?${suffix}` : '/fichas',
    );
  },

  getFicha(id: string): Promise<{ ficha: Ficha }> {
    return request<{ ficha: Ficha }>(`/fichas/${encodeURIComponent(id)}`);
  },

  /** Catalogo publico: solo fichas publicadas, sin sesion. */
  listPublicFichas(params: { q?: string; limit?: number; offset?: number } = {}) {
    const search = new URLSearchParams();
    if (params.q) search.set('q', params.q);
    if (params.limit !== undefined) search.set('limit', String(params.limit));
    if (params.offset !== undefined) search.set('offset', String(params.offset));
    const suffix = search.toString();
    return request<{ items: Ficha[]; total: number; limit: number; offset: number }>(
      suffix ? `/public/fichas?${suffix}` : '/public/fichas',
    );
  },

  getPublicFicha(id: string): Promise<{ ficha: Ficha }> {
    return request<{ ficha: Ficha }>(`/public/fichas/${encodeURIComponent(id)}`);
  },

  createFicha(input: Partial<Ficha>): Promise<{ ficha: Ficha }> {
    return request<{ ficha: Ficha }>('/fichas', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateFicha(id: string, input: Partial<Ficha> & { version: number }): Promise<{ ficha: Ficha }> {
    return request<{ ficha: Ficha }>(`/fichas/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  archiveFicha(id: string): Promise<null> {
    return request<null>(`/fichas/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  /** Importacion masiva: upsert por referencia, con reporte por fila. */
  importFichas(rows: Record<string, unknown>[]): Promise<{
    created: number;
    updated: number;
    failed: number;
    results: { referencia: string; status: 'created' | 'updated' | 'error'; error?: string }[];
  }> {
    return request('/fichas/import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
  },

  /** Sube un SVG/WebP/PNG/JPG y devuelve su URL. */
  uploadMedia(file: File): Promise<{ url: string; kind: 'svg' | 'webp' | 'png' | 'jpg'; bytes: number }> {
    const body = new FormData();
    body.append('file', file);
    return request<{ url: string; kind: 'svg' | 'webp' | 'png' | 'jpg'; bytes: number }>('/media', {
      method: 'POST',
      body,
    });
  },

  // ---------------------------------------------------------------- Grupos
  listGrupos(): Promise<{ grupos: FichaGrupo[] }> {
    return request<{ grupos: FichaGrupo[] }>('/grupos');
  },

  createGrupo(input: { name: string; color?: string }): Promise<{ grupo: FichaGrupo }> {
    return request<{ grupo: FichaGrupo }>('/grupos', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateGrupo(
    id: string,
    patch: Partial<{
      name: string;
      color: string;
      position: number;
      headerUrl: string | null;
      footerUrl: string | null;
      fondoUrl: string | null;
    }>,
  ): Promise<{ grupo: FichaGrupo }> {
    return request<{ grupo: FichaGrupo }>(`/grupos/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  deleteGrupo(id: string): Promise<null> {
    return request<null>(`/grupos/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // --------------------------------------------------------------- Assets
  listMedia(): Promise<{ media: MediaFile[] }> {
    return request<{ media: MediaFile[] }>('/media');
  },

  deleteMedia(file: string, force = false): Promise<null> {
    const suffix = force ? '?force=true' : '';
    return request<null>(`/media/${encodeURIComponent(file)}${suffix}`, { method: 'DELETE' });
  },

  // --------------------------------------------------------- Integraciones
  getSettings(): Promise<{ settings: Record<string, string> }> {
    return request<{ settings: Record<string, string> }>('/settings');
  },

  saveSettings(entries: Record<string, string>): Promise<{ settings: Record<string, string> }> {
    return request<{ settings: Record<string, string> }>('/settings', {
      method: 'PUT',
      body: JSON.stringify(entries),
    });
  },

  // ------------------------------------------------------------------ Drive
  driveStatus(): Promise<{
    configured: boolean;
    enabled: boolean;
    folderId: string | null;
    ok: boolean;
    error?: string;
  }> {
    return request('/drive/status');
  },

  uploadToDrive(blob: Blob, name: string): Promise<{ file: { id: string; name: string; webViewLink: string | null } }> {
    const body = new FormData();
    body.append('name', name);
    body.append('file', blob, name);
    return request('/drive/upload', { method: 'POST', body });
  },
};

/** Mensaje presentable a partir de cualquier error. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Ocurrió un error inesperado.';
}
