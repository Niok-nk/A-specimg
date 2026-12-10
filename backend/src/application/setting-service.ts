import type { AuditLog, SettingRepository } from '../domain/ports.js';

/**
 * Configuracion de integraciones.
 * Solo guarda valores no secretos (IDs, correos, banderas). Las credenciales
 * se leen de variables de entorno para no dejarlas en la base.
 */
export class SettingService {
  constructor(private readonly deps: { settings: SettingRepository; audit: AuditLog }) {}

  async all(): Promise<Record<string, string>> {
    return this.deps.settings.all();
  }

  async save(actorId: string, entries: Record<string, string>): Promise<Record<string, string>> {
    await this.deps.settings.save(entries);

    await this.deps.audit.record({
      userId: actorId,
      action: 'settings_update',
      entity: 'setting',
      meta: { keys: Object.keys(entries) },
    });

    return this.all();
  }
}
