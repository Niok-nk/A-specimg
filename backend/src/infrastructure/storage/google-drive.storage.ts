import { createSign } from 'node:crypto';

import type { FileStorage, StoredFile, UploadFileInput } from '../../domain/ports.js';

const DEFAULT_TOKEN_URI = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/drive';

export interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

/**
 * Google Drive con cuenta de servicio (sin SDK: JWT + REST v3).
 *
 * Requiere `GOOGLE_SERVICE_ACCOUNT_JSON` (JSON crudo o base64) y que la carpeta
 * destino este compartida con el correo de la cuenta como Editor.
 * Si no hay credenciales, `configured` es false y el servicio responde 503.
 */
export class GoogleDriveStorage implements FileStorage {
  private readonly account: ServiceAccount | null;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(rawCredentials: string | undefined) {
    this.account = parseCredentials(rawCredentials);
  }

  get configured(): boolean {
    return this.account !== null;
  }

  /** Lista la carpeta con pageSize=1: valida credenciales y permisos. */
  async probe(folderId: string): Promise<void> {
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('q', `'${escapeQuery(folderId)}' in parents and trashed = false`);
    url.searchParams.set('pageSize', '1');
    url.searchParams.set('fields', 'files(id)');
    url.searchParams.set('supportsAllDrives', 'true');
    url.searchParams.set('includeItemsFromAllDrives', 'true');

    await this.request(url, { method: 'GET' });
  }

  async upload(folderId: string, input: UploadFileInput): Promise<StoredFile> {
    const existing = await this.findByName(folderId, input.name);

    if (existing) {
      const url = new URL(`https://www.googleapis.com/upload/drive/v3/files/${existing.id}`);
      url.searchParams.set('uploadType', 'media');
      url.searchParams.set('fields', 'id,name,webViewLink');

      const updated = await this.request(url, {
        method: 'PATCH',
        headers: { 'content-type': input.mimeType },
        body: input.data,
      });

      return toStoredFile(updated, input.name);
    }

    const boundary = `specimg${Date.now().toString(16)}`;
    const metadata = JSON.stringify({ name: input.name, parents: [folderId] });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Type: ${input.mimeType}\r\n\r\n`),
      input.data,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const url = new URL('https://www.googleapis.com/upload/drive/v3/files');
    url.searchParams.set('uploadType', 'multipart');
    url.searchParams.set('fields', 'id,name,webViewLink');
    url.searchParams.set('supportsAllDrives', 'true');

    const created = await this.request(url, {
      method: 'POST',
      headers: { 'content-type': `multipart/related; boundary=${boundary}` },
      body,
    });

    return toStoredFile(created, input.name);
  }

  private async findByName(folderId: string, name: string): Promise<{ id: string } | null> {
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set(
      'q',
      `name = '${escapeQuery(name)}' and '${escapeQuery(folderId)}' in parents and trashed = false`,
    );
    url.searchParams.set('fields', 'files(id)');
    url.searchParams.set('pageSize', '1');
    url.searchParams.set('supportsAllDrives', 'true');
    url.searchParams.set('includeItemsFromAllDrives', 'true');

    const result = (await this.request(url, { method: 'GET' })) as { files?: { id: string }[] };
    return result.files?.[0] ?? null;
  }

  private async request(
    url: URL,
    init: { method: string; headers?: Record<string, string>; body?: Buffer },
  ): Promise<unknown> {
    const token = await this.accessToken();

    const response = await fetch(url, {
      method: init.method,
      headers: {
        authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
      body: init.body ? new Uint8Array(init.body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Drive respondio ${response.status}: ${detail.slice(0, 300)}`);
    }

    if (response.status === 204) return null;
    return response.json();
  }

  private async accessToken(): Promise<string> {
    if (!this.account) throw new Error('Drive sin credenciales.');

    const now = Math.floor(Date.now() / 1000);
    if (this.token && this.token.expiresAt > now + 60) return this.token.value;

    const tokenUri = this.account.token_uri ?? DEFAULT_TOKEN_URI;
    const assertion = createSignedJwt(this.account, now);

    const response = await fetch(tokenUri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`No se pudo autenticar con Google (${response.status}). ${detail.slice(0, 200)}`);
    }

    const payload = (await response.json()) as { access_token: string; expires_in: number };
    this.token = {
      value: payload.access_token,
      expiresAt: now + (payload.expires_in ?? 3600),
    };

    return this.token.value;
  }
}

/**
 * Firma el JWT que Google exige para el flujo `jwt-bearer` de una cuenta de
 * servicio: RS256 sobre `header.payload`, con `aud` = endpoint de token.
 */
export function createSignedJwt(account: ServiceAccount, nowSeconds: number): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({
      iss: account.client_email,
      scope: SCOPE,
      aud: account.token_uri ?? DEFAULT_TOKEN_URI,
      iat: nowSeconds,
      exp: nowSeconds + 3600,
    }),
  );

  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(account.private_key, 'base64url');

  return `${header}.${claims}.${signature}`;
}

function parseCredentials(raw: string | undefined): ServiceAccount | null {
  if (!raw?.trim()) return null;

  try {
    const text = raw.trim().startsWith('{')
      ? raw
      : Buffer.from(raw.trim(), 'base64').toString('utf8');
    const parsed = JSON.parse(text) as Partial<ServiceAccount>;

    if (!parsed.client_email || !parsed.private_key) return null;
    return { client_email: parsed.client_email, private_key: parsed.private_key };
  } catch {
    return null;
  }
}

function toStoredFile(payload: unknown, fallbackName: string): StoredFile {
  const data = (payload ?? {}) as { id?: string; name?: string; webViewLink?: string };
  return {
    id: data.id ?? '',
    name: data.name ?? fallbackName,
    webViewLink: data.webViewLink ?? null,
  };
}

function base64url(value: string): string {
  return Buffer.from(value).toString('base64url');
}

function escapeQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
