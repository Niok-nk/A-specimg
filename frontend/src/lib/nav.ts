import type { Permission } from './api';

export type IconName =
  | 'grid'
  | 'layers'
  | 'upload'
  | 'download'
  | 'image'
  | 'users'
  | 'sliders'
  | 'logout'
  | 'menu'
  | 'plus'
  | 'check'
  | 'x'
  | 'alert'
  | 'lock'
  | 'eye'
  | 'eye-off'
  | 'arrow-right'
  | 'shield'
  | 'search'
  | 'drag';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Si falta, la entrada solo requiere sesion. */
  permission?: Permission;
  /** Modulo aun no implementado: se muestra deshabilitado. */
  soon?: boolean;
}

export const NAV: NavItem[] = [
  { href: '/', label: 'Panel', icon: 'grid' },
  { href: '/fichas', label: 'Fichas', icon: 'layers', permission: 'ver_ficha' },
  { href: '/importar', label: 'Importar CSV', icon: 'upload', permission: 'importar_csv', soon: true },
  {
    href: '/exportaciones',
    label: 'Exportaciones',
    icon: 'download',
    permission: 'exportar_masivo',
    soon: true,
  },
  { href: '/assets', label: 'Assets e iconos', icon: 'image', permission: 'gestionar_assets', soon: true },
  { href: '/usuarios', label: 'Usuarios', icon: 'users', permission: 'gestionar_usuarios' },
  {
    href: '/integraciones',
    label: 'Integraciones',
    icon: 'sliders',
    permission: 'configurar_integraciones',
    soon: true,
  },
];

export const ROLE_LABEL: Record<string, string> = {
  admin: 'Administrador',
  creador: 'Creador',
  visitante: 'Visitante',
};
