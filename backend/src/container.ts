import { config as appConfig, type AppConfig } from './config/env.js';
import { AuthService } from './application/auth-service.js';
import { FichaService } from './application/ficha-service.js';
import { DriveService } from './application/drive-service.js';
import { GrupoService } from './application/grupo-service.js';
import { SettingService } from './application/setting-service.js';
import { UserService } from './application/user-service.js';
import { Authorizer } from './domain/authorizer.js';
import { createPrismaClient } from './infrastructure/db/prisma.js';
import { PrismaPermissionResolver } from './infrastructure/authz/prisma-permission-resolver.js';
import { PrismaAuditLog } from './infrastructure/audit/prisma-audit-log.js';
import { PrismaFichaRepository } from './infrastructure/repositories/prisma-ficha.repository.js';
import { PrismaGrupoRepository } from './infrastructure/repositories/prisma-grupo.repository.js';
import { PrismaSessionRepository } from './infrastructure/repositories/prisma-session.repository.js';
import { PrismaSettingRepository } from './infrastructure/repositories/prisma-setting.repository.js';
import { GoogleDriveStorage } from './infrastructure/storage/google-drive.storage.js';
import { PrismaUserRepository } from './infrastructure/repositories/prisma-user.repository.js';

export interface Container {
  config: AppConfig;
  prisma: ReturnType<typeof createPrismaClient>;
  users: PrismaUserRepository;
  sessions: PrismaSessionRepository;
  fichas: PrismaFichaRepository;
  grupos: PrismaGrupoRepository;
  audit: PrismaAuditLog;
  authorizer: Authorizer;
  auth: AuthService;
  userService: UserService;
  fichaService: FichaService;
  grupoService: GrupoService;
  settingService: SettingService;
  driveService: DriveService;
}

/**
 * Composicion de dependencias en un solo lugar.
 * Cambiar un adaptador (Prisma, Drive, render) no toca ni dominio ni rutas.
 */
export function createContainer(): Container {
  const prisma = createPrismaClient();
  const users = new PrismaUserRepository(prisma);
  const sessions = new PrismaSessionRepository(prisma);
  const fichas = new PrismaFichaRepository(prisma);
  const grupos = new PrismaGrupoRepository(prisma);
  const settingsRepo = new PrismaSettingRepository(prisma);
  const audit = new PrismaAuditLog(prisma);
  const authorizer = new Authorizer(new PrismaPermissionResolver(prisma));

  const auth = new AuthService({
    users,
    sessions,
    audit,
    ttlMs: appConfig.session.ttlMs,
    maxAttempts: appConfig.login.maxAttempts,
    lockMs: appConfig.login.lockMs,
  });

  const userService = new UserService({ users, sessions, audit });
  const fichaService = new FichaService({ fichas, audit });
  const grupoService = new GrupoService({ grupos, audit });
  const settingService = new SettingService({ settings: settingsRepo, audit });
  const driveService = new DriveService({
    storage: new GoogleDriveStorage(appConfig.drive.credentials),
    settings: settingsRepo,
    audit,
  });

  return {
    config: appConfig,
    prisma,
    users,
    sessions,
    fichas,
    grupos,
    audit,
    authorizer,
    auth,
    userService,
    fichaService,
    grupoService,
    settingService,
    driveService,
  };
}
