import type { FastifyPluginAsync } from 'fastify';

import type { DriveService } from '../../application/drive-service.js';
import type { Authorizer } from '../../domain/authorizer.js';
import { ValidationError } from '../../domain/errors.js';
import { requirePermission } from '../middleware/require-permission.js';

const ALLOWED = new Set(['image/png', 'image/jpeg', 'application/pdf']);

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
        const field = upload.fields?.name as { value?: string } | undefined;
        const name = field?.value?.trim() || upload.filename || 'ficha.png';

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
