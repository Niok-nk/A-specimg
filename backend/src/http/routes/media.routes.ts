import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

import type { PrismaClient } from '@prisma/client';
import type { FastifyPluginAsync } from 'fastify';

import type { Authorizer } from '../../domain/authorizer.js';
import { ConflictError, NotFoundError, ValidationError } from '../../domain/errors.js';
import { requirePermission } from '../middleware/require-permission.js';

const FILE_NAME = /^[a-f0-9]{64}\.(svg|webp|png|jpg)$/;
const SVG_MAX_BYTES = 1.5 * 1024 * 1024;
const IMAGE_MAX_BYTES = 6 * 1024 * 1024;

const CONTENT_TYPES: Record<string, string> = {
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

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

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface MediaOptions {
  dir: string;
  maxBytes: number;
  prisma: PrismaClient;
}

export function mediaRoutes(authorizer: Authorizer, options: MediaOptions): FastifyPluginAsync {
  return async (app) => {
    app.post(
      '/media',
      {
        preHandler: requirePermission(authorizer, 'gestionar_assets'),
        config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      },
      async (request, reply) => {
        const upload = await request.file();
        if (!upload) throw new ValidationError('Adjunta un archivo.');

        const buffer = await upload.toBuffer();
        const name = upload.filename.toLowerCase();
        const isSvg = upload.mimetype === 'image/svg+xml' || name.endsWith('.svg');
        const isWebp = upload.mimetype === 'image/webp' || name.endsWith('.webp');
        const isPng = upload.mimetype === 'image/png' || name.endsWith('.png');
        const isJpeg =
          upload.mimetype === 'image/jpeg' ||
          name.endsWith('.jpg') ||
          name.endsWith('.jpeg');

        if (!isSvg && !isWebp && !isPng && !isJpeg) {
          throw new ValidationError('Solo se aceptan SVG, WebP, PNG o JPG.');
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
        } else if (buffer.byteLength > options.maxBytes || buffer.byteLength > IMAGE_MAX_BYTES) {
          throw new ValidationError('La imagen supera el tamano maximo permitido.');
        }

        if (isWebp) {
          const riff = buffer.subarray(0, 4).toString('ascii');
          const webp = buffer.subarray(8, 12).toString('ascii');
          if (riff !== 'RIFF' || webp !== 'WEBP') {
            throw new ValidationError('El archivo no es un WebP valido.');
          }
        }

        if (isPng && !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
          throw new ValidationError('El archivo no es un PNG valido.');
        }

        if (isJpeg && !(buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)) {
          throw new ValidationError('El archivo no es un JPG valido.');
        }

        const ext = isSvg ? '.svg' : isWebp ? '.webp' : isPng ? '.png' : '.jpg';
        const file = `${createHash('sha256').update(buffer).digest('hex')}${ext}`;

        await mkdir(options.dir, { recursive: true });
        await writeFile(join(options.dir, file), buffer);

        return reply.code(201).send({
          url: `/api/media/${file}`,
          kind: isSvg ? 'svg' : isWebp ? 'webp' : isPng ? 'png' : 'jpg',
          bytes: buffer.byteLength,
        });
      },
    );

    // Listado para la biblioteca de assets (solo editores).
    app.get(
      '/media',
      { preHandler: requirePermission(authorizer, 'gestionar_assets') },
      async () => {
        let files: string[] = [];
        try {
          files = await readdir(options.dir);
        } catch {
          files = [];
        }

        const items: { file: string; url: string; bytes: number; modifiedAt: string }[] = [];
        for (const file of files) {
          if (!FILE_NAME.test(file)) continue;
          try {
            const info = await stat(join(options.dir, file));
            items.push({
              file,
              url: `/api/media/${file}`,
              bytes: info.size,
              modifiedAt: info.mtime.toISOString(),
            });
          } catch {
            // archivo borrado entre readdir y stat: se ignora
          }
        }

        items.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
        return { media: items };
      },
    );

    app.delete(
      '/media/:file',
      { preHandler: requirePermission(authorizer, 'gestionar_assets') },
      async (request, reply) => {
        const { file } = request.params as { file: string };
        if (!FILE_NAME.test(file)) {
          throw new NotFoundError('media_not_found', 'Archivo no encontrado.');
        }

        const url = `/api/media/${file}`;
        const force = (request.query as { force?: string }).force === 'true';

        // Evita dejar fichas o grupos apuntando a un archivo inexistente.
        if (!force) {
          const [fichas, grupos] = await Promise.all([
            options.prisma.ficha.count({
              where: { OR: [{ productoUrl: url }, { obsequioUrl: url }] },
            }),
            options.prisma.fichaGrupo.count({
              where: { OR: [{ headerUrl: url }, { footerUrl: url }, { fondoUrl: url }] },
            }),
          ]);

          if (fichas + grupos > 0) {
            throw new ConflictError(
              'media_in_use',
              `El archivo se usa en ${fichas} ficha(s) y ${grupos} grupo(s).`,
            );
          }
        }

        try {
          await unlink(join(options.dir, file));
        } catch {
          throw new NotFoundError('media_not_found', 'Archivo no encontrado.');
        }

        return reply.code(204).send();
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

      const ext = extname(file);
      reply.header('content-type', CONTENT_TYPES[ext] ?? 'application/octet-stream');
      reply.header('x-content-type-options', 'nosniff');
      reply.header('cache-control', 'public, max-age=31536000, immutable');
      if (ext === '.svg') {
        reply.header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'");
      }
      return reply.send(data);
    });
  };
}
