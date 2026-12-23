import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import type { FichaService } from '../../application/ficha-service.js';
import { NotFoundError } from '../../domain/errors.js';
import { parseInput } from '../lib/validation.js';

const listQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

const idParamSchema = z.object({ id: z.string().min(1).max(64) });

/**
 * Catalogo publico (sin sesion): solo fichas en estado `publicado` y no
 * archivadas. No expone usuarios, auditoria ni configuracion.
 */
export function publicRoutes(fichas: FichaService): FastifyPluginAsync {
  return async (app) => {
    app.get(
      '/public/fichas',
      { config: { public: true, rateLimit: { max: 120, timeWindow: '1 minute' } } },
      async (request) => {
        const query = parseInput(listQuerySchema, request.query);
        const page = await fichas.list({
          search: query.q,
          status: 'publicado',
          limit: query.limit,
          offset: query.offset,
        });
        return { items: page.items, total: page.total, limit: page.limit, offset: page.offset };
      },
    );

    app.get(
      '/public/fichas/:id',
      { config: { public: true, rateLimit: { max: 180, timeWindow: '1 minute' } } },
      async (request) => {
        const { id } = parseInput(idParamSchema, request.params);
        const ficha = await fichas.get(id);
        if (ficha.status !== 'publicado') {
          throw new NotFoundError('ficha_not_found', 'La ficha no existe o no es publica.');
        }
        return { ficha };
      },
    );
  };
}
