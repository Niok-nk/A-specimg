import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';

import type { FichaGrupoRecord } from '../../domain/grupo.js';
import type { CreateGrupoInput, GrupoListItem, GrupoRepository, UpdateGrupoInput } from '../../domain/ports.js';

type GrupoRow = Prisma.FichaGrupoGetPayload<object>;

function toRecord(row: GrupoRow): FichaGrupoRecord {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    position: row.position,
    headerUrl: row.headerUrl,
    headerX: row.headerX,
    headerScale: row.headerScale,
    footerUrl: row.footerUrl,
    footerX: row.footerX,
    footerScale: row.footerScale,
    fondoUrl: row.fondoUrl,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PrismaGrupoRepository implements GrupoRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async list(): Promise<GrupoListItem[]> {
    const [rows, counts] = await Promise.all([
      this.prisma.fichaGrupo.findMany({ orderBy: [{ position: 'asc' }, { name: 'asc' }] }),
      this.prisma.ficha.groupBy({
        by: ['grupoId'],
        where: { deletedAt: null },
        _count: { _all: true },
      }),
    ]);

    const byGroup = new Map<string, number>();
    for (const item of counts) {
      if (item.grupoId) byGroup.set(item.grupoId, item._count._all);
    }

    return rows.map((row) => ({ ...toRecord(row), fichas: byGroup.get(row.id) ?? 0 }));
  }

  async findById(id: string): Promise<FichaGrupoRecord | null> {
    const row = await this.prisma.fichaGrupo.findUnique({ where: { id } });
    return row ? toRecord(row) : null;
  }

  async create(input: CreateGrupoInput & { id: string; position: number }): Promise<FichaGrupoRecord> {
    const row = await this.prisma.fichaGrupo.create({
      data: {
        id: input.id || randomUUID(),
        name: input.name,
        color: input.color ?? 'teal',
        position: input.position,
        headerUrl: input.headerUrl ?? null,
        headerX: input.headerX ?? 0,
        headerScale: input.headerScale ?? 1,
        footerUrl: input.footerUrl ?? null,
        footerX: input.footerX ?? 0,
        footerScale: input.footerScale ?? 1,
        fondoUrl: input.fondoUrl ?? null,
      },
    });
    return toRecord(row);
  }

  async update(id: string, input: UpdateGrupoInput): Promise<FichaGrupoRecord> {
    const row = await this.prisma.fichaGrupo.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.position !== undefined ? { position: input.position } : {}),
        ...(input.headerUrl !== undefined ? { headerUrl: input.headerUrl } : {}),
        ...(input.headerX !== undefined ? { headerX: input.headerX } : {}),
        ...(input.headerScale !== undefined ? { headerScale: input.headerScale } : {}),
        ...(input.footerUrl !== undefined ? { footerUrl: input.footerUrl } : {}),
        ...(input.footerX !== undefined ? { footerX: input.footerX } : {}),
        ...(input.footerScale !== undefined ? { footerScale: input.footerScale } : {}),
        ...(input.fondoUrl !== undefined ? { fondoUrl: input.fondoUrl } : {}),
      },
    });
    return toRecord(row);
  }

  async remove(id: string): Promise<boolean> {
    const result = await this.prisma.fichaGrupo.deleteMany({ where: { id } });
    return result.count > 0;
  }

  async nextPosition(): Promise<number> {
    const last = await this.prisma.fichaGrupo.findFirst({
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    return (last?.position ?? -1) + 1;
  }
}
