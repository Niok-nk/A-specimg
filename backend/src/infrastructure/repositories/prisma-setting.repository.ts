import type { PrismaClient } from '@prisma/client';

import type { SettingRepository } from '../../domain/ports.js';

/** Ajustes clave/valor (integraciones). Sin secretos: solo configuracion. */
export class PrismaSettingRepository implements SettingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async all(): Promise<Record<string, string>> {
    const rows = await this.prisma.setting.findMany();
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  }

  async save(entries: Record<string, string>): Promise<void> {
    await this.prisma.$transaction(
      Object.entries(entries).map(([key, value]) =>
        this.prisma.setting.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        }),
      ),
    );
  }
}
