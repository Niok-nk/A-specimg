import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';

import type { Container } from '../container.js';
import { AppError } from '../domain/errors.js';
import { edgeIp } from './lib/client-ip.js';
import { registerAuth } from './plugins/auth.js';
import { registerOriginGuard } from './plugins/origin-guard.js';
import { authRoutes } from './routes/auth.routes.js';
import { driveRoutes } from './routes/drive.routes.js';
import { fichasRoutes } from './routes/fichas.routes.js';
import { gruposRoutes } from './routes/grupos.routes.js';
import { healthRoutes } from './routes/health.routes.js';
import { meRoutes } from './routes/me.routes.js';
import { mediaRoutes } from './routes/media.routes.js';
import { metaRoutes } from './routes/meta.routes.js';
import { publicRoutes } from './routes/public.routes.js';
import { settingsRoutes } from './routes/settings.routes.js';
import { usersRoutes } from './routes/users.routes.js';

export async function buildServer(container: Container): Promise<FastifyInstance> {
  const { config } = container;

  const app = Fastify({
    logger: {
      level: config.isProd ? 'info' : 'debug',
      redact: {
        paths: ['req.headers.cookie', 'req.headers.authorization'],
        censor: '[redactado]',
      },
    },
    trustProxy: config.trustProxy,
    bodyLimit: 256 * 1024,
  });

  // Cabeceras de seguridad. La CSP del sitio la define Vercel (vercel.json);
  // la API solo devuelve JSON.
  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
  });
  await app.register(cookie);
  await app.register(multipart, {
    limits: { fileSize: config.media.maxBytes, files: 1 },
  });
  await app.register(rateLimit, {
    // Limite global suave; las rutas sensibles (login, import, upload) lo bajan.
    global: true,
    max: 300,
    timeWindow: '1 minute',
    // No usar request.ip: confia en X-Forwarded-For (falsificable en acceso directo).
    keyGenerator: (request) => edgeIp(request),
    errorResponseBuilder: (_request, context) => ({
      error: {
        code: 'rate_limited',
        message: `Demasiadas peticiones. Espera ${Math.ceil(context.ttl / 1000)} segundos.`,
      },
    }),
  });

  // Las respuestas JSON de la API no deben quedar en caches intermedias.
  app.addHook('onSend', async (request, reply, payload) => {
    if (!request.url.startsWith('/api/') || reply.hasHeader('cache-control')) return payload;
    const contentType = reply.getHeader('content-type');
    if (typeof contentType === 'string' && contentType.includes('application/json')) {
      reply.header('cache-control', 'no-store');
    }
    return payload;
  });

  registerOriginGuard(app, config);
  registerAuth(app, container.auth, config);

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      if (error.statusCode === 401) reply.header('cache-control', 'no-store');
      return reply.code(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      });
    }

    // Errores propios de Fastify (415, 413, body invalido) conservan su estado.
    const fastifyStatus = (error as { statusCode?: number }).statusCode;
    if (typeof fastifyStatus === 'number' && fastifyStatus >= 400 && fastifyStatus < 500) {
      return reply.code(fastifyStatus).send({
        error: {
          code: (error as { code?: string }).code ?? 'bad_request',
          message:
            fastifyStatus === 415
              ? 'Content-Type no soportado.'
              : error instanceof Error
                ? error.message
                : 'Solicitud invalida.',
        },
      });
    }

    request.log.error({ err: error }, 'unhandled_error');
    return reply.code(500).send({
      error: { code: 'internal_error', message: 'Error interno del servidor.' },
    });
  });

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({ error: { code: 'not_found', message: 'Ruta no encontrada.' } }),
  );

  await app.register(healthRoutes);
  await app.register(authRoutes(container.auth, config), { prefix: '/api' });
  await app.register(meRoutes(container.authorizer), { prefix: '/api' });
  await app.register(usersRoutes(container.userService, container.authorizer), { prefix: '/api' });
  await app.register(fichasRoutes(container.fichaService, container.authorizer), { prefix: '/api' });
  await app.register(publicRoutes(container.fichaService), { prefix: '/api' });
  await app.register(gruposRoutes(container.grupoService, container.authorizer), { prefix: '/api' });
  await app.register(
    mediaRoutes(container.authorizer, {
      dir: config.media.dir,
      maxBytes: config.media.maxBytes,
      prisma: container.prisma,
    }),
    { prefix: '/api' },
  );
  await app.register(metaRoutes(container.authorizer), { prefix: '/api' });
  await app.register(settingsRoutes(container.settingService, container.authorizer), {
    prefix: '/api',
  });
  await app.register(driveRoutes(container.driveService, container.authorizer), { prefix: '/api' });

  return app;
}
