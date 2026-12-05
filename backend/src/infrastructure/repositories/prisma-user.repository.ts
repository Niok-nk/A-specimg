import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';

import type { CreateUserInput, UpdateUserInput, UserRepository } from '../../domain/ports.js';
import { isRoleName, type RoleName } from '../../domain/rbac.js';
import type { UserRecord } from '../../domain/user.js';

const userSelect = {
  id: true,
  coduser: true,
  email: true,
  name: true,
  passwordHash: true,
  active: true,
  failedAttempts: true,
  lockedUntil: true,
  roles: { select: { role: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    coduser: row.coduser,
    email: row.email,
    name: row.name,
    passwordHash: row.passwordHash,
    active: row.active,
    failedAttempts: row.failedAttempts,
    lockedUntil: row.lockedUntil,
    roles: row.roles.map((r) => r.role.name).filter(isRoleName),
  };
}

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByIdentifier(identifier: string): Promise<UserRecord | null> {
    const value = identifier.trim();
    const row = await this.prisma.user.findFirst({
      where: { OR: [{ coduser: value }, { email: value.toLowerCase() }] },
      select: userSelect,
    });
    return row ? toRecord(row) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id }, select: userSelect });
    return row ? toRecord(row) : null;
  }

  async findByCoduser(coduser: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { coduser }, select: userSelect });
    return row ? toRecord(row) : null;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: userSelect,
    });
    return row ? toRecord(row) : null;
  }

  async list(limit: number): Promise<UserRecord[]> {
    const rows = await this.prisma.user.findMany({
      select: userSelect,
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map(toRecord);
  }

  async create(input: CreateUserInput): Promise<UserRecord> {
    const row = await this.prisma.user.create({
      data: {
        id: randomUUID(),
        coduser: input.coduser,
        email: input.email.toLowerCase(),
        name: input.name,
        passwordHash: input.passwordHash,
        roles: { create: [{ role: { connect: { name: input.role } } }] },
      },
      select: userSelect,
    });
    return toRecord(row);
  }

  async update(id: string, input: UpdateUserInput): Promise<UserRecord> {
    const row = await this.prisma.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.active !== undefined ? { active: input.active } : {}),
        ...(input.passwordHash !== undefined ? { passwordHash: input.passwordHash } : {}),
      },
      select: userSelect,
    });
    return toRecord(row);
  }

  async setRole(userId: string, role: RoleName): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const target = await tx.role.findUniqueOrThrow({ where: { name: role } });
      await tx.roleUser.deleteMany({ where: { userId } });
      await tx.roleUser.create({ data: { userId, roleId: target.id } });
    });
  }

  async registerLoginSuccess(id: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
  }

  async registerLoginFailure(
    id: string,
    failedAttempts: number,
    lockedUntil: Date | null,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { failedAttempts, lockedUntil },
    });
  }

  async countByRole(role: RoleName): Promise<number> {
    return this.prisma.roleUser.count({ where: { role: { name: role } } });
  }
}
