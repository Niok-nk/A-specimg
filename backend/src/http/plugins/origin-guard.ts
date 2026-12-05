import type { FastifyInstance } from 'fastify';

import type { AppConfig } from '../../config/env.js';
import { ForbiddenError } from '../../domain/errors.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Defensa CSRF por cabecera `Origin`.
 *
 * La cookie de sesion es SameSite=Lax, lo que ya bloquea formularios
 * cross-site; esta comprobacion cierra el caso de peticiones con credenciales
 * desde otro origen y documenta el contrato del proxy same-origin.
 *
 * Las peticiones sin `Origin` (curl, health checks, jobs internos) se permiten:
 * no llevan cookie de navegador.
 */
export function registerOriginGuard(app: FastifyInstance, config: AppConfig): void {
  const allowed = new Set(config.allowedOrigins);

  app.addHook('onRequest', async (request) => {
    if (!MUTATING_METHODS.has(request.method)) return;

    const origin = request.headers.origin;
    if (!origin) return;

    if (!allowed.has(origin)) {
      throw new ForbiddenError('bad_origin', 'Origen no permitido.');
    }
  });
}
