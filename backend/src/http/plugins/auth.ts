import type { FastifyInstance } from 'fastify';

import type { AuthService } from '../../application/auth-service.js';
import type { AppConfig } from '../../config/env.js';
import { UnauthorizedError } from '../../domain/errors.js';

/**
 * Autenticacion *deny by default*.
 *
 * Toda ruta exige sesion salvo que declare `config: { public: true }`.
 * El valor de la cookie es el id opaco de la fila `Session`; no hay JWT, asi
 * que desactivar un usuario o borrar sus sesiones corta el acceso al instante.
 */
export function registerAuth(app: FastifyInstance, auth: AuthService, config: AppConfig): void {
  app.decorateRequest('user', null);
  app.decorateRequest('sessionId', null);

  app.addHook('onRequest', async (request) => {
    if (request.is404) return;
    if (request.routeOptions.config.public === true) return;

    const token = request.cookies[config.cookie.name];
    if (!token) {
      throw new UnauthorizedError('no_session', 'Inicia sesion para continuar.');
    }

    const user = await auth.resolve(token);
    if (!user) {
      throw new UnauthorizedError('invalid_session', 'Tu sesion expiro. Vuelve a iniciar sesion.');
    }

    request.user = user;
    request.sessionId = token;
  });
}
