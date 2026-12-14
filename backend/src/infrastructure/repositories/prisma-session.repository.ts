import { createHash, randomBytes } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

import type { SessionRepository } from '../../domain/ports.js';

/** 32 bytes aleatorios en hex: este valor viaja en la cookie. */
function newSessionToken(): string {
  return randomBytes(32).toString('hex');
}

/**
 * En la base solo se guarda el SHA-256 del token. Si alguien lee la tabla
 * `Session`, no obtiene cookies utilizables.
 */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: {
    userId: string;
    ttlMs: number;
    ip?: string | null;
    userAgent?: string | null;
  }): Promise<{ id: string; expiresAt: Date }> {
    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + input.ttlMs);

    await this.prisma.session.create({
      data: {
        id: hashToken(token),
        userId: input.userId,
        expiresAt,
        ip: input.ip ?? null,
        userAgent: input.userAgent ?? null,
      },
    });

    return { id: token, expiresAt };
  }

  async findValid(token: string, now: Date): Promise<{ userId: string; expiresAt: Date } | null> {
    const row = await this.prisma.session.findFirst({
      where: { id: hashToken(token), expiresAt: { gt: now } },
      select: { userId: true, expiresAt: true },
    });
    return row ?? null;
  }

  async delete(token: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { id: hashToken(token) } });
  }

  async deleteByUser(userId: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { userId } });
  }

  async pruneExpired(now: Date): Promise<void> {
    await this.prisma.session.deleteMany({ where: { expiresAt: { lte: now } } });
  }
}
