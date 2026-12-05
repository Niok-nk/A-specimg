import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';

import type { AuditEntry, AuditLog } from '../../domain/ports.js';

/** Auditoria en base: login, alta/baja de usuarios y cambios de rol. */
export class PrismaAuditLog implements AuditLog {
  constructor(private readonly prisma: PrismaClient) {}

  async record(entry: AuditEntry): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          id: randomUUID(),
          userId: entry.userId ?? null,
          action: entry.action,
          entity: entry.entity ?? null,
          entityId: entry.entityId ?? null,
          meta: entry.meta ? JSON.stringify(entry.meta) : null,
          ip: entry.ip ?? null,
        },
      });
    } catch (error) {
      // La auditoria nunca debe tumbar la peticion del usuario.
      console.error(JSON.stringify({ level: 'error', msg: 'audit_failed', action: entry.action, error: String(error) }));
    }
  }
}
