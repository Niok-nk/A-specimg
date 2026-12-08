import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

import type { FastifyPluginAsync } from 'fastify';

import type { Authorizer } from '../../domain/authorizer.js';
import { NotFoundError, ValidationError } from '../../domain/errors.js';
import { requirePermission } from '../middleware/require-permission.js';

const FILE_NAME = /^[a-f0-9]{64}\.(svg|webp)$/;
const SVG_MAX_BYTES = 1.5 * 1024 * 1024;
const WEBP_MAX_BYTES = 6 * 1024 * 1024;

/** El SVG se sirve como imagen (nunca inline) y sin scripts. */
const UNSAFE_SVG = [
  /<script[\s>]/i,
  /<foreignObject[\s>]/i,
  /<use[^>]+href\s*=\s*["']https?:/i,
  /javascript:/i,
  /\son[a-z]+\s*=/i,
  /<iframe[\s>]/i,
  /<embed[\s>]/i,
  /<object[\s>]/i,
];

export interface MediaOptions {
  dir: string;
  maxBytes: number;
}

export function mediaRoutes(authorizer: Authorizer, options: MediaOptions): FastifyPluginAsync {
  return async (app) => {
    app.post(
      '/media',
      { preHandler: requirePermission(authorizer, 'gestionar_assets') },
      async (request, reply) => {
        const upload = await request.file();
        if (!upload) throw new ValidationError('Adjunta un archivo.');

        const buffer = await upload.toBuffer();
        const name = upload.filename.toLowerCase();
        const isSvg = upload.mimetype === 'image/svg+xml' || name.endsWith('.svg');
        const isWebp = upload.mimetype === 'image/webp' || name.endsWith('.webp');

        if (!isSvg && !isWebp) {
          throw new ValidationError('Solo se aceptan SVG (encabezado/pie) o WebP (fondo).');
        }

        if (isSvg) {
          if (buffer.byteLength > SVG_MAX_BYTES) {
            throw new ValidationError('El SVG supera 1.5 MB.');
          }
          const text = buffer.toString('utf8');
          if (!/<svg[\s>]/i.test(text)) {
            throw new ValidationError('El archivo no parece un SVG valido.');
          }
          if (UNSAFE_SVG.some((pattern) => pattern.test(text))) {
            throw new ValidationError('El SVG contiene scripts o referencias externas.');
          }
        }

        if (isWebp) {
          if (buffer.byteLength > WEBP_MAX_BYTES) {
            throw new ValidationError('El WebP supera 6 MB.');
          }
          const riff = buffer.subarray(0, 4).toString('ascii');
          const webp = buffer.subarray(8, 12).toString('ascii');
          if (riff !== 'RIFF' || webp !== 'WEBP') {
            throw new ValidationError('El archivo no es un WebP valido.');
          }
        }

        const ext = isSvg ? '.svg' : '.webp';
        const file = `${createHash('sha256').update(buffer).digest('hex')}${ext}`;

        await mkdir(options.dir, { recursive: true });
        await writeFile(join(options.dir, file), buffer);

        return reply.code(201).send({
          url: `/api/media/${file}`,
          kind: isSvg ? 'svg' : 'webp',
          bytes: buffer.byteLength,
        });
      },
    );

    // Publico: son imagenes de la ficha, se cargan con <img src>.
    app.get('/media/:file', { config: { public: true } }, async (request, reply) => {
      const { file } = request.params as { file: string };
      if (!FILE_NAME.test(file)) throw new NotFoundError('media_not_found', 'Archivo no encontrado.');

      let data: Buffer;
      try {
        data = await readFile(join(options.dir, file));
      } catch {
        throw new NotFoundError('media_not_found', 'Archivo no encontrado.');
      }

      const isSvg = extname(file) === '.svg';
      reply.header('content-type', isSvg ? 'image/svg+xml' : 'image/webp');
      reply.header('x-content-type-options', 'nosniff');
      reply.header('cache-control', 'public, max-age=31536000, immutable');
      if (isSvg) {
        reply.header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'");
      }
      return reply.send(data);
    });
  };
}
