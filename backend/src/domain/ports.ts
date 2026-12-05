import type { Permission, RoleName } from './rbac.js';
import type { UserRecord } from './user.js';

// ---------------------------------------------------------------------------
// Puertos. El dominio y la aplicacion dependen de estas interfaces; la capa
// `infrastructure` provee los adaptadores (Prisma, scrypt, Drive, render...).
// ---------------------------------------------------------------------------

export interface CreateUserInput {
  coduser: string;
  email: string;
  name: string;
  passwordHash: string;
  role: RoleName;
}

export interface UpdateUserInput {
  name?: string;
  active?: boolean;
  passwordHash?: string;
}

export interface UserRepository {
  findByIdentifier(identifier: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  findByCoduser(coduser: string): Promise<UserRecord | null>;
  findByEmail(email: string): Promise<UserRecord | null>;
  list(limit: number): Promise<UserRecord[]>;
  create(input: CreateUserInput): Promise<UserRecord>;
  update(id: string, input: UpdateUserInput): Promise<UserRecord>;
  /** Reemplaza todos los roles del usuario por uno solo. */
  setRole(userId: string, role: RoleName): Promise<void>;
  registerLoginSuccess(id: string): Promise<void>;
  registerLoginFailure(id: string, failedAttempts: number, lockedUntil: Date | null): Promise<void>;
  countByRole(role: RoleName): Promise<number>;
}

export interface SessionRepository {
  create(input: {
    userId: string;
    ttlMs: number;
    ip?: string | null;
    userAgent?: string | null;
  }): Promise<{ id: string; expiresAt: Date }>;
  findValid(id: string, now: Date): Promise<{ userId: string; expiresAt: Date } | null>;
  delete(id: string): Promise<void>;
  deleteByUser(userId: string): Promise<void>;
  pruneExpired(now: Date): Promise<void>;
}

export interface AuditEntry {
  userId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  meta?: Record<string, unknown>;
  ip?: string | null;
}

export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
}

export interface PermissionResolver {
  permissionsFor(userId: string): Promise<ReadonlySet<Permission>>;
}
