import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import type { AuthService } from '../../application/auth-service.js';
import type { AppConfig } from '../../config/env.js';
import { UnauthorizedError } from '../../domain/errors.js';
import { loginRateKey } from '../lib/client-ip.js';
import { clearSessionCookieOptions, sessionCookieOptions } from '../lib/cookies.js';
import { parseInput } from '../lib/validation.js';

const loginSchema = z.strictObject({
  identifier: z.string().trim().min(1, 'Escribe tu usuario o correo.').max(120),
  password: z.string().min(1, 'Escribe tu clave.').max(200),
  /** Campo trampa (oculto en el formulario): los bots lo rellenan. */
  website: z.string().max(200).optional(),
});

/** Rutas publicas de identidad (rate limit + auditoria). */
export function authRoutes(auth: AuthService, config: AppConfig): FastifyPluginAsync {
  return async (app) => {
    app.post(
      '/auth/login',
      {
        config: {
          public: true,
          rateLimit: {
            max: 10,
            timeWindow: '1 minute',
            // El body ya esta parseado: limite por cuenta (independiente de la IP).
            hook: 'preValidation',
            keyGenerator: (request) => loginRateKey(request),
          },
        },
      },
      async (request, reply) => {
        const body = parseInput(loginSchema, request.body);

        if (body.website?.trim()) {
          request.log.warn({ audit: 'login.honeypot', ip: request.ip }, 'login_honeypot');
          throw new UnauthorizedError('invalid_credentials', 'Usuario o clave incorrectos.');
        }

        const result = await auth.login({
          identifier: body.identifier,
          password: body.password,
          ip: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        });

        reply.header('cache-control', 'no-store');
        reply.setCookie(config.cookie.name, result.session.id, sessionCookieOptions(config));

        return { user: result.user, permissions: result.permissions };
      },
    );

    app.post('/auth/logout', { config: { public: true } }, async (request, reply) => {
      const token = request.cookies[config.cookie.name];

      if (token) {
        const user = await auth.resolve(token);
        await auth.logout(token, user?.id ?? null);
      }

      reply.clearCookie(config.cookie.name, clearSessionCookieOptions(config));
      return { ok: true };
    });
  };
}
