/**
 * Fuente unica de verdad de roles y permisos.
 *
 * - Los roles son fijos (3) y viven en el seed; no se crean por API.
 * - El backend autoriza con `Authorizer`; el frontend solo recibe el set
 *   efectivo de permisos en `GET /me/permissions` y oculta acciones con el.
 */

export const ROLES = ['admin', 'creador', 'visitante'] as const;
export type RoleName = (typeof ROLES)[number];

export const PERMISSIONS = [
  'ver_ficha',
  'descargar_ficha',
  'editar_ficha',
  'eliminar_ficha',
  'gestionar_assets',
  'importar_csv',
  'exportar_masivo',
  'gestionar_usuarios',
  'configurar_integraciones',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const PERMISSION_DESCRIPTIONS: Record<Permission, string> = {
  ver_ficha: 'Ver el listado y el detalle de las fichas',
  descargar_ficha: 'Descargar una ficha en PNG o PDF',
  editar_ficha: 'Crear y editar fichas, incluido el editor de layout',
  eliminar_ficha: 'Archivar fichas',
  gestionar_assets: 'Subir fondos, imagenes de producto e iconos',
  importar_csv: 'Actualizar fichas de forma masiva por CSV',
  exportar_masivo: 'Lanzar exportaciones masivas y subirlas a Drive',
  gestionar_usuarios: 'Administrar usuarios y sus roles',
  configurar_integraciones: 'Configurar credenciales de Drive y otras integraciones',
};

export const ROLE_INFO: Record<RoleName, { label: string; description: string }> = {
  admin: {
    label: 'Administrador',
    description: 'Acceso total: fichas, assets, importaciones, exportaciones e integraciones.',
  },
  creador: {
    label: 'Creador',
    description: 'Disena fichas, gestiona assets, importa CSV y exporta.',
  },
  visitante: {
    label: 'Visitante',
    description: 'Solo consulta y descarga las fichas existentes.',
  },
};

export const ROLE_PERMISSIONS: Record<RoleName, readonly Permission[]> = {
  admin: PERMISSIONS,
  creador: [
    'ver_ficha',
    'descargar_ficha',
    'editar_ficha',
    'eliminar_ficha',
    'gestionar_assets',
    'importar_csv',
    'exportar_masivo',
  ],
  visitante: ['ver_ficha', 'descargar_ficha'],
};

export function isRoleName(value: string): value is RoleName {
  return (ROLES as readonly string[]).includes(value);
}

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/** Permisos efectivos de un conjunto de roles (union, sin duplicados). */
export function permissionsForRoles(roles: readonly RoleName[]): Permission[] {
  const result = new Set<Permission>();
  for (const role of roles) {
    for (const permission of ROLE_PERMISSIONS[role] ?? []) result.add(permission);
  }
  return [...result];
}
