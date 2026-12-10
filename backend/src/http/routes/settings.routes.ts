import type { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

import type { SettingService } from '../../application/setting-service.js';
import type { Authorizer } from '../../domain/authorizer.js';
import { requirePermission } from '../middleware/require-permission.js';
import { parseInput } from '../lib/validation.js';

/** Claves conocidas: evita guardar basura arbitraria en la tabla. */
const entriesSchema = z.strictObject({
  'drive.enabled': z.enum(['true', 'false']).optional(),
  'drive.folderId': z.string().trim().max(120).optional(),
  'drive.accountEmail': z.string().trim().max(160).optional(),
  'drive.note': z.string().trim().max(280).optional(),
});

export function settingsRoutes(settings: SettingService, authorizer: Authorizer): FastifyPluginAsync {
  const canManage = { preHandler: requirePermission(authorizer, 'configurar_integraciones') };

  return async (app) => {
    app.get('/settings', canManage, async () => ({ settings: await settings.all() }));

    app.put('/settings', canManage, async (request) => {
      const entries = parseInput(entriesSchema, request.body);
      const clean = Object.fromEntries(
        Object.entries(entries).filter(([, value]) => value !== undefined) as [string, string][],
      );

      return { settings: await settings.save(request.user!.id, clean) };
    });
  };
}
