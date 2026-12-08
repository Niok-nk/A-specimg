import { randomUUID } from 'node:crypto';

import { NotFoundError } from '../domain/errors.js';
import type { AuditLog, GrupoListItem, GrupoRepository, UpdateGrupoInput } from '../domain/ports.js';
import type { FichaGrupoRecord } from '../domain/grupo.js';

export interface GrupoServiceDeps {
  grupos: GrupoRepository;
  audit: AuditLog;
}

/**
 * Colecciones de fichas y su presentacion compartida.
 * Cambiar encabezado/pie/fondo de un grupo afecta a todas sus fichas a la vez.
 */
export class GrupoService {
  constructor(private readonly deps: GrupoServiceDeps) {}

  async list(): Promise<GrupoListItem[]> {
    return this.deps.grupos.list();
  }

  async create(
    actorId: string,
    input: { name: string; color?: string },
  ): Promise<FichaGrupoRecord> {
    const position = await this.deps.grupos.nextPosition();
    const grupo = await this.deps.grupos.create({
      id: randomUUID(),
      name: input.name.trim(),
      color: input.color,
      position,
    });

    await this.deps.audit.record({
      userId: actorId,
      action: 'grupo_create',
      entity: 'ficha_grupo',
      entityId: grupo.id,
      meta: { name: grupo.name },
    });

    return grupo;
  }

  async update(
    actorId: string,
    id: string,
    input: UpdateGrupoInput,
  ): Promise<FichaGrupoRecord> {
    const existing = await this.deps.grupos.findById(id);
    if (!existing) throw new NotFoundError('grupo_not_found', 'El grupo no existe.');

    const grupo = await this.deps.grupos.update(id, {
      ...input,
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    });

    await this.deps.audit.record({
      userId: actorId,
      action: 'grupo_update',
      entity: 'ficha_grupo',
      entityId: id,
      meta: { fields: Object.keys(input) },
    });

    return grupo;
  }

  async remove(actorId: string, id: string): Promise<void> {
    const removed = await this.deps.grupos.remove(id);
    if (!removed) throw new NotFoundError('grupo_not_found', 'El grupo no existe.');

    await this.deps.audit.record({
      userId: actorId,
      action: 'grupo_delete',
      entity: 'ficha_grupo',
      entityId: id,
    });
  }
}
