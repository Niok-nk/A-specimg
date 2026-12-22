import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import type { FichaService } from '../../application/ficha-service.js';
import type { Authorizer } from '../../domain/authorizer.js';
import { FICHA_BLOCKS, FICHA_STATUS, FONDOS, type FichaBlock } from '../../domain/ficha.js';
import { requirePermission } from '../middleware/require-permission.js';
import { parseInput } from '../lib/validation.js';
import { imageUrlSchema } from '../lib/schemas.js';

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

const iconSlugSchema = z
  .string()
  .trim()
  .max(30)
  .regex(/^[a-z0-9-]+$/, 'Icono invalido.');

/** Icono de biblioteca (slug) o SVG subido (url), ambos con titular opcional. */
const iconSchema = z.union([
  iconSlugSchema,
  z
    .strictObject({
      slug: iconSlugSchema.optional(),
      url: imageUrlSchema.optional(),
      label: z.string().trim().max(40).optional(),
    })
    .refine((value) => Boolean(value.slug || value.url), 'El icono necesita slug o URL.'),
]);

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
  sku: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .transform((value) => (value === '' ? null : value))
    .refine(
      (value) => value === null || /^[A-Za-z0-9._-]+$/.test(value),
      'El SKU solo admite letras, numeros, punto, guion y guion bajo.',
    ),
  titular: z.string().trim().min(2, 'Escribe el titular.').max(90),
  subtitulo: nullableText(90),
  tag: nullableText(40),
  caracteristicas: z.string().trim().max(1200),
  destacadoValor: nullableText(24),
  destacadoEtiqueta: nullableText(40),
  sello: nullableText(140),
  especificaciones: z.array(specSchema).max(6),
  iconosUno: z.array(iconSchema).max(12),
  iconosDos: z.array(iconSchema).max(12),
  iconosUnoCols: z.number().int().min(1).max(8).nullable(),
  iconosDosCols: z.number().int().min(1).max(8).nullable(),
  productoUrl: imageUrlSchema.nullable(),
  // Opcionales para no romper clientes antiguos que aun no envian estos campos.
  obsequioUrl: imageUrlSchema.nullable().optional(),
  obsequioX: z.number().int().min(0).max(100).optional(),
  obsequioY: z.number().int().min(0).max(100).optional(),
  obsequioScale: z.number().int().min(10).max(150).optional(),
  fondo: z.enum(FONDOS),
  layout: layoutSchema,
  status: z.enum(FICHA_STATUS),
  grupoId: z.string().max(64).nullable(),
} as const;

const createSchema = z.strictObject(contentFields);

const updateSchema = z
  .strictObject(contentFields)
  .partial()
  .extend({ version: z.number().int().min(1) });

/** Fila de importacion CSV: referencia obligatoria, resto opcional. */
const importRowSchema = z.strictObject(contentFields).partial().extend({
  /** ID unico de ficha: si existe se actualiza esa ficha (prioridad maxima). */
  id: z.string().trim().min(1).max(64).optional(),
  referencia: contentFields.referencia,
});

const importSchema = z.strictObject({
  rows: z.array(importRowSchema).min(1).max(2000),
});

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
  const canImport = { preHandler: requirePermission(authorizer, 'importar_csv') };

  return async (app) => {
    // Importacion masiva (cuerpo mas grande que el resto de la API).
    app.post(
      '/fichas/import',
      {
        ...canImport,
        bodyLimit: 5 * 1024 * 1024,
        config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      },
      async (request) => {
        const { rows } = parseInput(importSchema, request.body);
        return fichas.importMany(request.user!.id, rows);
      },
    );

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
