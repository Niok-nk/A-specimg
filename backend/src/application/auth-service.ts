import { burnPasswordTime, hashPassword, needsRehash, verifyPassword } from '../domain/password.js';
import type { AuditLog, SessionRepository, UserRepository } from '../domain/ports.js';
import type { Permission } from '../domain/rbac.js';
import { permissionsForRoles } from '../domain/rbac.js';
import { UnauthorizedError } from '../domain/errors.js';
import { toPublicUser, toSessionUser, type PublicUser, type SessionUser } from '../domain/user.js';

export interface LoginInput {
  identifier: string;
  password: string;
  ip?: string | null;
  userAgent?: string | null;
}

export interface LoginResult {
  user: PublicUser;
  permissions: Permission[];
  session: { id: string; expiresAt: Date };
}

export interface AuthServiceDeps {
  users: UserRepository;
  sessions: SessionRepository;
  audit: AuditLog;
  ttlMs: number;
  maxAttempts: number;
  lockMs: number;
}

/**
 * Casos de uso de identidad: login, resolucion de sesion y logout.
 *
 * Reglas:
 *  - mismo error (401 `invalid_credentials`) para usuario inexistente, clave
 *    incorrecta o cuenta inactiva: no se filtra que identificadores existen;
 *  - bloqueo temporal progresivo por cuenta tras N fallos;
 *  - una sesion nueva invalida... no: las sesiones conviven (multi-dispositivo);
 *  - el hash legado con parametros viejos se actualiza en el login valido.
 */
export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  async login(input: LoginInput): Promise<LoginResult> {
    const now = new Date();
    const identifier = input.identifier.trim();
    const user = await this.deps.users.findByIdentifier(identifier);

    if (!user) {
      await burnPasswordTime(input.password);
      await this.deps.audit.record({
        action: 'login_failed',
        entity: 'user',
        meta: { identifier, reason: 'unknown_user' },
        ip: input.ip,
      });
      throw invalidCredentials();
    }

    if (user.lockedUntil && user.lockedUntil > now) {
      await this.deps.audit.record({
        userId: user.id,
        action: 'login_failed',
        entity: 'user',
        entityId: user.id,
        meta: { reason: 'locked', until: user.lockedUntil.toISOString() },
        ip: input.ip,
      });
      throw new UnauthorizedError(
        'account_locked',
        'Demasiados intentos fallidos. Intenta de nuevo en unos minutos.',
      );
    }

    const passwordOk = await verifyPassword(input.password, user.passwordHash);

    if (!passwordOk) {
      const failedAttempts = user.failedAttempts + 1;
      const lockedUntil =
        failedAttempts >= this.deps.maxAttempts ? new Date(now.getTime() + this.deps.lockMs) : null;

      await this.deps.users.registerLoginFailure(user.id, failedAttempts, lockedUntil);
      await this.deps.audit.record({
        userId: user.id,
        action: 'login_failed',
        entity: 'user',
        entityId: user.id,
        meta: { reason: 'bad_password', failedAttempts, locked: Boolean(lockedUntil) },
        ip: input.ip,
      });
      throw invalidCredentials();
    }

    if (!user.active) {
      await this.deps.audit.record({
        userId: user.id,
        action: 'login_failed',
        entity: 'user',
        entityId: user.id,
        meta: { reason: 'inactive' },
        ip: input.ip,
      });
      throw invalidCredentials();
    }

    // Migracion transparente de parametros de hash.
    if (needsRehash(user.passwordHash)) {
      const rehashed = await hashPassword(input.password);
      await this.deps.users.update(user.id, { passwordHash: rehashed });
    }

    await this.deps.users.registerLoginSuccess(user.id);
    await this.deps.sessions.pruneExpired(now);

    const session = await this.deps.sessions.create({
      userId: user.id,
      ttlMs: this.deps.ttlMs,
      ip: input.ip,
      userAgent: input.userAgent,
    });

    await this.deps.audit.record({
      userId: user.id,
      action: 'login',
      entity: 'session',
      entityId: session.id.slice(0, 8),
      ip: input.ip,
    });

    return {
      user: toPublicUser(user),
      permissions: permissionsForRoles(user.roles),
      session,
    };
  }

  /** Devuelve la identidad de la sesion o null si no es valida. */
  async resolve(sessionId: string): Promise<SessionUser | null> {
    const session = await this.deps.sessions.findValid(sessionId, new Date());
    if (!session) return null;

    const user = await this.deps.users.findById(session.userId);
    if (!user || !user.active) return null;

    return toSessionUser(user);
  }

  async logout(sessionId: string, userId: string | null): Promise<void> {
    await this.deps.sessions.delete(sessionId);
    await this.deps.audit.record({
      userId,
      action: 'logout',
      entity: 'session',
      entityId: sessionId.slice(0, 8),
    });
  }
}

function invalidCredentials(): UnauthorizedError {
  return new UnauthorizedError('invalid_credentials', 'Usuario o clave incorrectos.');
}
