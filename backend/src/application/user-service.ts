import { hashPassword, assertPasswordPolicy } from '../domain/password.js';
import { ConflictError, NotFoundError } from '../domain/errors.js';
import type { AuditLog, SessionRepository, UserRepository } from '../domain/ports.js';
import { isRoleName, type RoleName } from '../domain/rbac.js';
import { toPublicUser, type PublicUser } from '../domain/user.js';

export interface CreateUserRequest {
  coduser: string;
  email: string;
  name: string;
  password: string;
  role: RoleName;
}

export interface UpdateUserRequest {
  name?: string;
  active?: boolean;
  role?: RoleName;
  password?: string;
}

export interface UserServiceDeps {
  users: UserRepository;
  sessions: SessionRepository;
  audit: AuditLog;
}

/**
 * Casos de uso de administracion de usuarios.
 * La autorizacion (permiso `gestionar_usuarios`) vive en la capa HTTP; aqui
 * quedan solo las invariantes del negocio.
 */
export class UserService {
  constructor(private readonly deps: UserServiceDeps) {}

  async list(limit = 200): Promise<PublicUser[]> {
    const users = await this.deps.users.list(Math.min(Math.max(limit, 1), 200));
    return users.map(toPublicUser);
  }

  async create(actorId: string, input: CreateUserRequest): Promise<PublicUser> {
    const coduser = input.coduser.trim();
    const email = input.email.trim().toLowerCase();
    const name = input.name.trim();

    if (!isRoleName(input.role)) {
      throw new ConflictError('invalid_role', 'El rol indicado no existe.');
    }
    if (await this.deps.users.findByCoduser(coduser)) {
      throw new ConflictError('duplicate_coduser', 'Ese usuario ya existe.');
    }
    if (await this.deps.users.findByEmail(email)) {
      throw new ConflictError('duplicate_email', 'Ese correo ya existe.');
    }

    assertPasswordPolicy(input.password, { coduser, email });
    const passwordHash = await hashPassword(input.password);

    const user = await this.deps.users.create({
      coduser,
      email,
      name,
      passwordHash,
      role: input.role,
    });

    await this.deps.audit.record({
      userId: actorId,
      action: 'user_create',
      entity: 'user',
      entityId: user.id,
      meta: { coduser, role: input.role },
    });

    return toPublicUser(user);
  }

  async update(actorId: string, targetId: string, input: UpdateUserRequest): Promise<PublicUser> {
    const target = await this.deps.users.findById(targetId);
    if (!target) throw new NotFoundError('user_not_found', 'El usuario no existe.');

    const isSelf = target.id === actorId;
    if (isSelf && (input.active === false || (input.role && input.role !== target.roles[0]))) {
      throw new ConflictError(
        'cannot_modify_self',
        'No puedes desactivarte ni cambiarte el rol a ti mismo.',
      );
    }

    if (input.active === false && target.roles.includes('admin')) {
      const admins = await this.deps.users.countByRole('admin');
      if (admins <= 1) {
        throw new ConflictError('last_admin', 'Debe quedar al menos un administrador activo.');
      }
    }

    const changed: string[] = [];

    const patch: { name?: string; active?: boolean; passwordHash?: string } = {};
    if (input.name !== undefined) {
      patch.name = input.name.trim();
      changed.push('name');
    }
    if (input.active !== undefined) {
      patch.active = input.active;
      changed.push('active');
    }
    if (input.password !== undefined) {
      assertPasswordPolicy(input.password, { coduser: target.coduser, email: target.email });
      patch.passwordHash = await hashPassword(input.password);
      changed.push('password');
    }

    if (input.role !== undefined && input.role !== target.roles[0]) {
      if (!isRoleName(input.role)) {
        throw new ConflictError('invalid_role', 'El rol indicado no existe.');
      }
      await this.deps.users.setRole(target.id, input.role);
      changed.push('role');
    }

    const updated = await this.deps.users.update(target.id, patch);

    // Corte inmediato: sin sesiones vivas no hay acceso con la cookie vieja.
    if (input.active === false || input.password !== undefined) {
      await this.deps.sessions.deleteByUser(target.id);
    }

    await this.deps.audit.record({
      userId: actorId,
      action: 'user_update',
      entity: 'user',
      entityId: target.id,
      meta: { changed },
    });

    return toPublicUser(updated);
  }
}
