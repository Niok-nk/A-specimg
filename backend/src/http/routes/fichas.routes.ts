import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import type { FichaService } from '../../application/ficha-service.js';
import type { Authorizer } from '../../domain/authorizer.js';
import { FICHA_BLOCKS, FICHA_STATUS, FONDOS, type FichaBlock } from '../../domain/ficha.js';
import { requirePermission } from '../middleware/require-permission.js';
import { parseInput } from '../lib/validation.js';

const blockEnum = z.enum(FICHA_BLOCKS);

const layoutSchema = z.strictObject({
  left: z.array(blockEnum).max(FICHA_BLOCKS.length),
  right: z.array(blockEnum).max(FICHA_BLOCKS.length),
  bottom: z.array(blockEnum).max(FICHA_BLOCKS.length),
  ratio: z.tuple([z.number().min(30).max(70), z.number().min(30).max(70)]),
});

const specSchema = z.strictObject({
  etiqueta: z.string().trim().min(1).max(40),
  valor: z.string().trim().min(1).max(60),
});

const iconSchema = z
  .string()
  .trim()
  .max(30)
  .regex(/^[a-z0-9-]+$/, 'Icono invalido.');

/** URL de imagen: http(s), ruta local o data URL de imagen. */
const imageUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) =>
      value === '' ||
      value.startsWith('/') ||
      /^https?:\/\//i.test(value) ||
      /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(value),
    'Debe ser una URL http(s), una ruta local o una imagen data:',
  );

const nullableText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => (value === '' ? null : value));

/**
 * Campos de contenido.
 * Sin `.default()` para que un PATCH parcial no resetee lo que no se envia.
 * Los valores iniciales los aplica el repositorio al crear.
 */
const contentFields = {
  referencia: z
    .string()
    .trim()
    .min(2, 'Minimo 2 caracteres.')
    .max(40)
    .regex(/^[A-Za-z0-9._/-]+$/, 'Solo letras, numeros, punto, guion, guion bajo y barra.'),
  titular: z.string().trim().min(2, 'Escribe el titular.').max(90),
  subtitulo: nullableText(90),
  tag: nullableText(40),
  caracteristicas: z.string().trim().max(1200),
  destacadoValor: nullableText(24),
  destacadoEtiqueta: nullableText(40),
  sello: nullableText(140),
  especificaciones: z.array(specSchema).max(6),
  iconosUno: z.array(iconSchema).max(10),
  iconosDos: z.array(iconSchema).max(10),
  productoUrl: imageUrlSchema.nullable(),
  headerUrl: imageUrlSchema.nullable(),
  footerUrl: imageUrlSchema.nullable(),
  fondoUrl: imageUrlSchema.nullable(),
  fondo: z.enum(FONDOS),
  layout: layoutSchema,
  status: z.enum(FICHA_STATUS),
} as const;

const createSchema = z.strictObject(contentFields);

const updateSchema = z
  .strictObject(contentFields)
  .partial()
  .extend({ version: z.number().int().min(1) });

const listQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  status: z.enum(FICHA_STATUS).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

const idParamSchema = z.object({ id: z.string().min(1).max(64) });

export function fichasRoutes(fichas: FichaService, authorizer: Authorizer): FastifyPluginAsync {
  const canView = { preHandler: requirePermission(authorizer, 'ver_ficha') };
  const canEdit = { preHandler: requirePermission(authorizer, 'editar_ficha') };
  const canDelete = { preHandler: requirePermission(authorizer, 'eliminar_ficha') };

  return async (app) => {
    app.get('/fichas', canView, async (request) => {
      const query = parseInput(listQuerySchema, request.query);
      return fichas.list({
        search: query.q,
        status: query.status,
        limit: query.limit,
        offset: query.offset,
      });
    });

    app.get('/fichas/:id', canView, async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      return { ficha: await fichas.get(id) };
    });

    app.post('/fichas', canEdit, async (request, reply) => {
      const body = parseInput(createSchema, request.body);
      const ficha = await fichas.create(request.user!.id, body);
      return reply.code(201).send({ ficha });
    });

    app.patch('/fichas/:id', canEdit, async (request) => {
      const { id } = parseInput(idParamSchema, request.params);
      const { version, ...changes } = parseInput(updateSchema, request.body);
      const ficha = await fichas.update(request.user!.id, id, version, changes);
      return { ficha };
    });

    app.delete('/fichas/:id', canDelete, async (request, reply) => {
      const { id } = parseInput(idParamSchema, request.params);
      await fichas.archive(request.user!.id, id);
      return reply.code(204).send();
    });
  };
}

/** Exportado para tests de contrato. */
export type { FichaBlock };
