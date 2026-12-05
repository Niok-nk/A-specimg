import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

import type { SessionRepository } from '../../domain/ports.js';

/** 32 bytes aleatorios en hex: el id ES el valor de la cookie. */
function newSessionId(): string {
  return randomBytes(32).toString('hex');
}

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: {
    userId: string;
    ttlMs: number;
    ip?: string | null;
    userAgent?: string | null;
  }): Promise<{ id: string; expiresAt: Date }> {
    const id = newSessionId();
    const expiresAt = new Date(Date.now() + input.ttlMs);

    await this.prisma.session.create({
      data: {
        id,
        userId: input.userId,
        expiresAt,
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
      },
    });

    return { id, expiresAt };
  }

  async findValid(id: string, now: Date): Promise<{ userId: string; expiresAt: Date } | null> {
    const row = await this.prisma.session.findFirst({
      where: { id, expiresAt: { gt: now } },
      select: { userId: true, expiresAt: true },
    });
    return row ?? null;
  }

  async delete(id: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id } });
  }

  async deleteByUser(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  async pruneExpired(now: Date): Promise<void> {
    await this.prisma.session.deleteMany({ where: { expiresAt: { lte: now } } });
  }
}
