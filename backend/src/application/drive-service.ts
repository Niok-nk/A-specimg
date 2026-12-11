import { ConflictError } from '../domain/errors.js';
import type { AuditLog, FileStorage, SettingRepository, UploadFileInput } from '../domain/ports.js';

export interface DriveStatus {
  configured: boolean;
  enabled: boolean;
  folderId: string | null;
  ok: boolean;
  error?: string;
}

export interface DriveServiceDeps {
  storage: FileStorage;
  settings: SettingRepository;
  audit: AuditLog;
}

/**
 * Integracion con Google Drive.
 * La configuracion vive en `Setting`; las credenciales, en variables de entorno.
 */
export class DriveService {
  constructor(private readonly deps: DriveServiceDeps) {}

  async status(): Promise<DriveStatus> {
    const settings = await this.deps.settings.all();
    const enabled = settings['drive.enabled'] === 'true';
    const folderId = settings['drive.folderId']?.trim() || null;
    const configured = this.deps.storage.configured;

    if (!configured) {
      return {
        configured,
        enabled,
        folderId,
        ok: false,
        error: 'Faltan las credenciales de Google (GOOGLE_SERVICE_ACCOUNT_JSON).',
      };
    }

    if (!enabled) {
      return { configured, enabled, folderId, ok: false, error: 'La integracion esta desactivada.' };
    }

    if (!folderId) {
      return { configured, enabled, folderId, ok: false, error: 'Falta el ID de la carpeta.' };
    }

    try {
      await this.deps.storage.probe(folderId);
      return { configured, enabled, folderId, ok: true };
    } catch (error) {
      return {
        configured,
        enabled,
        folderId,
        ok: false,
        error: error instanceof Error ? error.message : 'No se pudo conectar con Drive.',
      };
    }
  }

  async upload(actorId: string, input: UploadFileInput) {
    const status = await this.status();

    if (!status.ok || !status.folderId) {
      throw new ConflictError(
        'drive_not_ready',
        status.error ?? 'Google Drive no esta listo. Revisa Integraciones.',
      );
    }

    const file = await this.deps.storage.upload(status.folderId, input);

    await this.deps.audit.record({
      userId: actorId,
      action: 'drive_upload',
      entity: 'file',
      entityId: file.id,
      meta: { name: file.name, folderId: status.folderId },
    });

    return file;
  }
}
