import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';

import { DEFAULT_LAYOUT, normalizeLayout, type FichaRecord } from '../../domain/ficha.js';
import type {
  CreateFichaInput,
  FichaListFilter,
  FichaListResult,
  FichaRepository,
  UpdateFichaInput,
} from '../../domain/ports.js';

const grupoSelect = {
  id: true,
  name: true,
  color: true,
  headerUrl: true,
  headerX: true,
  headerScale: true,
  footerUrl: true,
  footerX: true,
  footerScale: true,
  fondoUrl: true,
} as const;

const withGrupo = { grupo: { select: grupoSelect } } as const;

function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function toRecord(row: Prisma.FichaGetPayload<{ include: typeof withGrupo }>): FichaRecord {
  return {
    id: row.id,
    referencia: row.referencia,
    sku: row.sku,
    titular: row.titular,
    subtitulo: row.subtitulo,
    tag: row.tag,
    caracteristicas: row.caracteristicas,
    destacadoValor: row.destacadoValor,
    destacadoEtiqueta: row.destacadoEtiqueta,
    sello: row.sello,
    especificaciones: parseJson(row.especificaciones, []),
    iconosUno: parseJson(row.iconosUno, []),
    iconosDos: parseJson(row.iconosDos, []),
    iconosUnoCols: row.iconosUnoCols,
    iconosDosCols: row.iconosDosCols,
    productoUrl: row.productoUrl,
    obsequioUrl: row.obsequioUrl,
    obsequioX: row.obsequioX,
    obsequioY: row.obsequioY,
    obsequioScale: row.obsequioScale,
    fondo: row.fondo,
    layout: normalizeLayout(parseJson(row.layout, DEFAULT_LAYOUT)),
    version: row.version,
    status: row.status,
    grupoId: row.grupoId,
    grupo: row.grupo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Payload de escritura: convierte los campos compuestos a JSON serializado. */
function toData(input: CreateFichaInput | UpdateFichaInput): Prisma.FichaUncheckedUpdateInput {
  const data: Prisma.FichaUncheckedUpdateInput = {};

  if (input.referencia !== undefined) data.referencia = input.referencia;
  if (input.sku !== undefined) data.sku = input.sku;
  if (input.titular !== undefined) data.titular = input.titular;
  if (input.subtitulo !== undefined) data.subtitulo = input.subtitulo;
  if (input.tag !== undefined) data.tag = input.tag;
  if (input.caracteristicas !== undefined) data.caracteristicas = input.caracteristicas;
  if (input.destacadoValor !== undefined) data.destacadoValor = input.destacadoValor;
  if (input.destacadoEtiqueta !== undefined) data.destacadoEtiqueta = input.destacadoEtiqueta;
  if (input.sello !== undefined) data.sello = input.sello;
  if (input.especificaciones !== undefined) data.especificaciones = JSON.stringify(input.especificaciones);
  if (input.iconosUno !== undefined) data.iconosUno = JSON.stringify(input.iconosUno);
  if (input.iconosDos !== undefined) data.iconosDos = JSON.stringify(input.iconosDos);
  if (input.iconosUnoCols !== undefined) data.iconosUnoCols = input.iconosUnoCols;
  if (input.iconosDosCols !== undefined) data.iconosDosCols = input.iconosDosCols;
  if (input.productoUrl !== undefined) data.productoUrl = input.productoUrl;
  if (input.obsequioUrl !== undefined) data.obsequioUrl = input.obsequioUrl;
  if (input.obsequioX !== undefined) data.obsequioX = input.obsequioX;
  if (input.obsequioY !== undefined) data.obsequioY = input.obsequioY;
  if (input.obsequioScale !== undefined) data.obsequioScale = input.obsequioScale;
  if (input.grupoId !== undefined) data.grupoId = input.grupoId;
  if (input.fondo !== undefined) data.fondo = input.fondo;
  if (input.layout !== undefined) data.layout = JSON.stringify(input.layout);
  if (input.status !== undefined) data.status = input.status;
  if (input.createdBy !== undefined) data.createdBy = input.createdBy;

  return data;
}

export class PrismaFichaRepository implements FichaRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(filter: FichaListFilter): Promise<FichaListResult> {
    const where: Prisma.FichaWhereInput = {
      deletedAt: null,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.search
        ? {
            OR: [
              { titular: { contains: filter.search } },
              { referencia: { contains: filter.search } },
              { tag: { contains: filter.search } },
            ],
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.ficha.findMany({
        where,
        include: withGrupo,
        orderBy: { updatedAt: 'desc' },
        take: filter.limit,
        skip: filter.offset,
      }),
      this.prisma.ficha.count({ where }),
    ]);

    return { items: rows.map(toRecord), total };
  }

  async findById(id: string): Promise<FichaRecord | null> {
    const row = await this.prisma.ficha.findFirst({
      where: { id, deletedAt: null },
      include: withGrupo,
    });
    return row ? toRecord(row) : null;
  }

  async findByReferencia(referencia: string): Promise<FichaRecord | null> {
    const row = await this.prisma.ficha.findFirst({
      where: { referencia, deletedAt: null },
      include: withGrupo,
    });
    return row ? toRecord(row) : null;
  }

  async findBySku(sku: string): Promise<FichaRecord | null> {
    const row = await this.prisma.ficha.findFirst({
      where: { sku, deletedAt: null },
      include: withGrupo,
    });
    return row ? toRecord(row) : null;
  }

  /**
   * Las fichas archivadas conservan la fila (soft delete), pero sus columnas
   * unicas (`referencia`, `sku`) no deben bloquear a una ficha nueva.
   * Antes de crear/actualizar, se renombran las archivadas que colisionen.
   */
  private async releaseArchivedConflicts(input: {
    referencia?: string;
    sku?: string | null;
    excludeId?: string;
  }): Promise<void> {
    const conditions: Prisma.FichaWhereInput[] = [];
    if (input.referencia) conditions.push({ referencia: input.referencia });
    if (typeof input.sku === 'string' && input.sku !== '') conditions.push({ sku: input.sku });
    if (conditions.length === 0) return;

    const conflicts = await this.prisma.ficha.findMany({
      where: {
        deletedAt: { not: null },
        ...(input.excludeId ? { id: { not: input.excludeId } } : {}),
        OR: conditions,
      },
      select: { id: true, referencia: true },
    });

    for (const conflict of conflicts) {
      await this.prisma.ficha.update({
        where: { id: conflict.id },
        data: {
          referencia: `${conflict.referencia}__del__${conflict.id}`.slice(0, 191),
          sku: null,
        },
      });
    }
  }

  async create(input: CreateFichaInput & { id: string }): Promise<FichaRecord> {
    await this.releaseArchivedConflicts({
      referencia: input.referencia,
      sku: input.sku ?? null,
    });

    const row = await this.prisma.ficha.create({
      data: {
        id: input.id || randomUUID(),
        referencia: input.referencia,
        sku: input.sku ?? null,
        titular: input.titular,
        subtitulo: input.subtitulo ?? null,
        tag: input.tag ?? null,
        caracteristicas: input.caracteristicas ?? '',
        destacadoValor: input.destacadoValor ?? null,
        destacadoEtiqueta: input.destacadoEtiqueta ?? null,
        sello: input.sello ?? null,
        especificaciones: JSON.stringify(input.especificaciones ?? []),
        iconosUno: JSON.stringify(input.iconosUno ?? []),
        iconosDos: JSON.stringify(input.iconosDos ?? []),
        iconosUnoCols: input.iconosUnoCols ?? null,
        iconosDosCols: input.iconosDosCols ?? null,
        productoUrl: input.productoUrl ?? null,
        obsequioUrl: input.obsequioUrl ?? null,
        obsequioX: input.obsequioX ?? 50,
        obsequioY: input.obsequioY ?? 50,
        obsequioScale: input.obsequioScale ?? 50,
        fondo: input.fondo ?? 'acero',
        layout: JSON.stringify(input.layout ?? DEFAULT_LAYOUT),
        status: input.status ?? 'borrador',
        grupoId: input.grupoId ?? null,
        createdBy: input.createdBy ?? null,
      },
      include: withGrupo,
    });
    return toRecord(row);
  }

  async update(
    id: string,
    expectedVersion: number,
    input: UpdateFichaInput,
  ): Promise<FichaRecord | null> {
    if (input.referencia !== undefined || input.sku !== undefined) {
      await this.releaseArchivedConflicts({
        referencia: input.referencia,
        sku: input.sku === undefined ? undefined : input.sku,
        excludeId: id,
      });
    }

    const result = await this.prisma.ficha.updateMany({
      where: { id, version: expectedVersion, deletedAt: null },
      data: { ...toData(input), version: { increment: 1 } },
    });

    if (result.count === 0) return null;
    return this.findById(id);
  }

  async archive(id: string): Promise<boolean> {
    const current = await this.prisma.ficha.findFirst({
      where: { id, deletedAt: null },
      select: { referencia: true },
    });
    if (!current) return false;

    await this.prisma.ficha.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        // Libera las restricciones unicas para poder reutilizar referencia/SKU.
        referencia: `${current.referencia}__del__${id}`.slice(0, 191),
        sku: null,
      },
    });
    return true;
  }

  async count(): Promise<number> {
    return this.prisma.ficha.count({ where: { deletedAt: null } });
  }
}
