/**
 * IP confiable para rate limiting.
 *
 * `x-forwarded-for` lo controla el cliente cuando llega directo al backend, asi
 * que no sirve como clave (se puede rotar para saltarse el limite). Hostinger
 * sobrescribe `x-real-ip` con la IP que se conecta al borde:
 *   - peticion directa al API  -> IP real del cliente
 *   - peticion via rewrite Vercel -> IP del egress de Vercel (compartida)
 *
 * Para el login se combina con la cuenta, de modo que el limite por cuenta no
 * dependa de la IP y el bloqueo de cuenta (DB) cubra ataques distribuidos.
 */
export interface IpSource {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}

export interface LoginKeySource extends IpSource {
  body?: unknown;
}

function headerValue(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) {
    const first = value[0]?.trim();
    return first ? first : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  return null;
}

export function edgeIp(request: IpSource): string {
  return headerValue(request.headers['x-real-ip']) ?? request.ip ?? 'unknown';
}

export function loginRateKey(request: LoginKeySource): string {
  const body = request.body as { identifier?: unknown } | null | undefined;
  const raw = typeof body?.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
  const identifier = raw.slice(0, 120);
  return identifier ? `login:${identifier}` : `login-ip:${edgeIp(request)}`;
}
