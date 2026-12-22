import { randomUUID } from 'node:crypto';

import { ConflictError, NotFoundError } from '../domain/errors.js';
import { DEFAULT_LAYOUT, type FichaRecord } from '../domain/ficha.js';
import type { AuditLog, CreateFichaInput, FichaListFilter, UpdateFichaInput } from '../domain/ports.js';
import type { FichaRepository } from '../domain/ports.js';
import { usersRoutes } from '../http/routes/users.routes.js';

export interface FichaServiceDeps {
  fichas: FichaRepository;
  audit: AuditLog;
}

export interface FichaListPage {
  items: FichaRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface ImportRowResult {
  referencia: string;
  status: 'created' | 'updated' | 'error';
  error?: string;
}

export interface ImportFichaRow extends Partial<CreateFichaInput> {
  id?: string;
  referencia: string;
}

export interface ImportSummary {
  created: number;
  updated: number;
  failed: number;
  results: ImportRowResult[];
}

/**
 * Casos de uso de fichas.
 * La autorizacion (ver/editar/eliminar) vive en la capa HTTP; aqui quedan las
 * invariantes: referencia unica, version optimista y soft delete.
 */
export class FichaService {
  constructor(private readonly deps: FichaServiceDeps) {}

  async list(filter: FichaListFilter): Promise<FichaListPage> {
    const { items, total } = await this.deps.fichas.list(filter);
    return { items, total, limit: filter.limit, offset: filter.offset };
  }

  async get(id: string): Promise<FichaRecord> {
    const ficha = await this.deps.fichas.findById(id);
    if (!ficha) throw new NotFoundError('ficha_not_found', 'La ficha no existe.');
    return ficha;
  }

  async create(actorId: string, input: CreateFichaInput): Promise<FichaRecord> {
    const referencia = input.referencia.trim();
    const existing = await this.deps.fichas.findByReferencia(referencia);
    if (existing) {
      throw new ConflictError('duplicate_referencia', 'Ya existe una ficha con esa referencia.');
    }

    const ficha = await this.deps.fichas.create({
      ...input,
      id: randomUUID(),
      referencia,
      titular: input.titular.trim(),
      caracteristicas: input.caracteristicas ?? '',
      layout: input.layout ?? DEFAULT_LAYOUT,
      createdBy: actorId,
    });

    await this.deps.audit.record({
      userId: actorId,
      action: 'ficha_create',
      entity: 'ficha',
      entityId: ficha.id,
      meta: { referencia },
    });

    return ficha;
  }

  async update(
    actorId: string,
    id: string,
    expectedVersion: number,
    input: UpdateFichaInput,
  ): Promise<FichaRecord> {
    if (input.referencia !== undefined) {
      const referencia = input.referencia.trim();
      const other = await this.deps.fichas.findByReferencia(referencia);
      if (other && other.id !== id) {
        throw new ConflictError('duplicate_referencia', 'Esa referencia ya la usa otra ficha.');
      }
      input = { ...input, referencia };
    }

    const updated = await this.deps.fichas.update(id, expectedVersion, input);
    if (!updated) {
      const current = await this.deps.fichas.findById(id);
      if (!current) throw new NotFoundError('ficha_not_found', 'La ficha no existe.');
      throw new ConflictError(
        'version_conflict',
        'Otra persona guardo cambios en esta ficha. Recarga para ver la version mas reciente.',
      );
    }

    await this.deps.audit.record({
      userId: actorId,
      action: 'ficha_update',
      entity: 'ficha',
      entityId: id,
      meta: { version: updated.version },
    });

    return updated;
  }

  async archive(actorId: string, id: string): Promise<void> {
    const archived = await this.deps.fichas.archive(id);
    if (!archived) throw new NotFoundError('ficha_not_found', 'La ficha no existe.');

    await this.deps.audit.record({
      userId: actorId,
      action: 'ficha_archive',
      entity: 'ficha',
      entityId: id,
    });
  }

  /**
   * Importacion masiva (CSV): upsert por `referencia`.
   * Cada fila es independiente: una que falla no cancela las demas.
   */
  async importMany(actorId: string, rows: ImportFichaRow[]): Promise<ImportSummary> {
    const results: ImportRowResult[] = [];

    for (const row of rows) {
      const referencia = (row.referencia ?? '').trim();
      const titular = (row.titular ?? '').trim();

      if (!titular) {
        results.push({ referencia, status: 'error', error: 'Falta el titular.' });
        continue;
      }

      try {
        // Prioridad: id unico de ficha -> SKU -> referencia.
        const rowId = (row.id ?? '').trim();
        const rowSku = typeof row.sku === 'string' ? row.sku.trim() : '';

        let existing = rowId ? await this.deps.fichas.findById(rowId) : null;
        if (!existing && rowSku) existing = await this.deps.fichas.findBySku(rowSku);
        if (!existing) existing = await this.deps.fichas.findByReferencia(referencia);

        const { id: _ignoredId, ...changes } = row;

        if (existing) {
          await this.deps.fichas.update(existing.id, existing.version, {
            ...changes,
            referencia,
            titular,
          });
          await this.deps.audit.record({
            userId: actorId,
            action: 'ficha_update',
            entity: 'ficha',
            entityId: existing.id,
            meta: { source: 'csv' },
          });
          results.push({ referencia, status: 'updated' });
        } else {
          await this.create(actorId, { ...changes, referencia, titular });
          results.push({ referencia, status: 'created' });
        }
      } catch (error) {
        results.push({
          referencia,
          status: 'error',
          error: error instanceof Error ? error.message : 'Error inesperado',
        });
      }
    }

    return {
      created: results.filter((item) => item.status === 'created').length,
      updated: results.filter((item) => item.status === 'updated').length,
      failed: results.filter((item) => item.status === 'error').length,
      results,
    };
  }
}
