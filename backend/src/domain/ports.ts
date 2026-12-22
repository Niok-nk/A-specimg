import type { Permission, RoleName } from './rbac.js';
import type { FichaRecord, FichaLayout, FichaIconInput } from './ficha.js';
import type { FichaGrupoRecord } from './grupo.js';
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

// ------------------------------------------------------------------- Fichas

export interface FichaListFilter {
  search?: string;
  status?: string;
  limit: number;
  offset: number;
}

export interface FichaListResult {
  items: FichaRecord[];
  total: number;
}

export interface CreateFichaInput {
  referencia: string;
  sku?: string | null;
  titular: string;
  subtitulo?: string | null;
  tag?: string | null;
  caracteristicas?: string;
  destacadoValor?: string | null;
  destacadoEtiqueta?: string | null;
  sello?: string | null;
  especificaciones?: { etiqueta: string; valor: string }[];
  iconosUno?: FichaIconInput[];
  iconosDos?: FichaIconInput[];
  iconosUnoCols?: number | null;
  iconosDosCols?: number | null;
  productoUrl?: string | null;
  obsequioUrl?: string | null;
  obsequioX?: number;
  obsequioY?: number;
  obsequioScale?: number;
  fondo?: string;
  layout?: FichaLayout;
  status?: string;
  grupoId?: string | null;
  createdBy?: string | null;
}

export type UpdateFichaInput = Partial<CreateFichaInput>;

export interface FichaRepository {
  list(filter: FichaListFilter): Promise<FichaListResult>;
  findById(id: string): Promise<FichaRecord | null>;
  findByReferencia(referencia: string): Promise<FichaRecord | null>;
  findBySku(sku: string): Promise<FichaRecord | null>;
  create(input: CreateFichaInput & { id: string }): Promise<FichaRecord>;
  update(id: string, expectedVersion: number, input: UpdateFichaInput): Promise<FichaRecord | null>;
  archive(id: string): Promise<boolean>;
  count(): Promise<number>;
}

// --------------------------------------------------------------- Grupos

export interface GrupoListItem extends FichaGrupoRecord {
  fichas: number;
}

export interface CreateGrupoInput {
  name: string;
  color?: string;
  headerUrl?: string | null;
  headerX?: number;
  headerScale?: number;
  footerUrl?: string | null;
  footerX?: number;
  footerScale?: number;
  fondoUrl?: string | null;
}

export type UpdateGrupoInput = Partial<CreateGrupoInput> & { position?: number };

export interface GrupoRepository {
  list(): Promise<GrupoListItem[]>;
  findById(id: string): Promise<FichaGrupoRecord | null>;
  create(input: CreateGrupoInput & { id: string; position: number }): Promise<FichaGrupoRecord>;
  update(id: string, input: UpdateGrupoInput): Promise<FichaGrupoRecord>;
  remove(id: string): Promise<boolean>;
  nextPosition(): Promise<number>;
}

// ------------------------------------------------------------ Configuracion

export interface SettingRepository {
  all(): Promise<Record<string, string>>;
  save(entries: Record<string, string>): Promise<void>;
}

// --------------------------------------------------------------- Archivos

export interface StoredFile {
  id: string;
  name: string;
  webViewLink: string | null;
}

export interface UploadFileInput {
  name: string;
  mimeType: string;
  data: Buffer;
}

/**
 * Destino de los archivos exportados (por ahora Google Drive).
 * `configured` indica si hay credenciales; `probe` valida el acceso real.
 */
export interface FileStorage {
  readonly configured: boolean;
  probe(folderId: string): Promise<void>;
  upload(folderId: string, input: UploadFileInput): Promise<StoredFile>;
}
