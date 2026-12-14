import type { FastifyPluginAsync } from 'fastify';

import type { DriveService } from '../../application/drive-service.js';
import type { Authorizer } from '../../domain/authorizer.js';
import { ValidationError } from '../../domain/errors.js';
import { requirePermission } from '../middleware/require-permission.js';

const ALLOWED = new Set(['image/png', 'image/jpeg', 'application/pdf']);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Detecta el tipo real por magic bytes: el mimetype del cliente no basta. */
function detectMimeType(data: Buffer): string | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.length >= 5 && data.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  return null;
}

function cleanFileName(value: string): string {
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/]/g, '-')
    .trim()
    .slice(0, 180);
  return cleaned || 'ficha.png';
}

export function driveRoutes(drive: DriveService, authorizer: Authorizer): FastifyPluginAsync {
  const canExport = { preHandler: requirePermission(authorizer, 'exportar_masivo') };

  return async (app) => {
    app.get('/drive/status', canExport, async () => drive.status());

    // El PNG se genera en el navegador; aqui solo se reenvia a Drive.
    app.post(
      '/drive/upload',
      {
        ...canExport,
        bodyLimit: 8 * 1024 * 1024,
        config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      },
      async (request, reply) => {
        const upload = await request.file();
        if (!upload) throw new ValidationError('Adjunta el archivo a subir.');

        if (!ALLOWED.has(upload.mimetype)) {
          throw new ValidationError('Solo se suben PNG, JPG o PDF.');
        }

        const data = await upload.toBuffer();
        if (detectMimeType(data) !== upload.mimetype) {
          throw new ValidationError('El contenido no coincide con el tipo de archivo.');
        }

        const field = upload.fields?.name as { value?: string } | undefined;
        const name = cleanFileName(field?.value?.trim() || upload.filename || 'ficha.png');

        const file = await drive.upload(request.user!.id, {
          name,
          mimeType: upload.mimetype,
          data,
        });

        return reply.code(201).send({ file });
      },
    );
  };
}
