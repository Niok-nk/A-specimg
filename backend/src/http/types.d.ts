import type { SessionUser } from '../domain/user.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** Identidad de la sesion resuelta por el plugin de auth. */
    user: SessionUser | null;
    /** Valor opaco de la cookie de sesion (id de la fila en Session). */
    sessionId: string | null;
  }

  interface FastifyContextConfig {
    /** true = ruta accesible sin sesion (allowlist explicita). */
    public?: boolean;
  }
}
