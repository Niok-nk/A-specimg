/**
 * Contrato de ficha (espejo de backend/src/domain/ficha.ts).
 * El backend valida; el frontend solo tipa y pinta.
 */

export const FICHA_BLOCKS = [
  'titular',
  'referencia',
  'tag',
  'destacado',
  'caracteristicas',
  'iconosUno',
  'especificaciones',
  'sello',
  'iconosDos',
  'producto',
] as const;

export type FichaBlock = (typeof FICHA_BLOCKS)[number];
export type FichaZone = 'left' | 'right' | 'bottom';

export interface FichaLayout {
  left: FichaBlock[];
  right: FichaBlock[];
  bottom: FichaBlock[];
  ratio: [number, number];
}

export interface FichaSpec {
  etiqueta: string;
  valor: string;
}

/** Icono: slug de la biblioteca o SVG subido, con titular editable. */
export interface FichaIconRef {
  slug?: string;
  url?: string;
  label?: string;
}

/** Compatibilidad con fichas antiguas que guardan solo el slug. */
export type FichaIconInput = string | FichaIconRef;

export function normalizeIcons(list: FichaIconInput[] | null | undefined): FichaIconRef[] {
  if (!list) return [];
  return list
    .map((item) => (typeof item === 'string' ? { slug: item } : item))
    .filter((item) => Boolean(item.slug || item.url));
}

export const GRUPO_COLORS = ['teal', 'navy', 'amber', 'rose', 'violet', 'slate'] as const;
export type GrupoColor = (typeof GRUPO_COLORS)[number];

/** Grupo = coleccion de fichas + tema visual compartido. */
export interface FichaGrupo {
  id: string;
  name: string;
  color: string;
  position: number;
  headerUrl: string | null;
  headerX: number;
  headerScale: number;
  footerUrl: string | null;
  footerX: number;
  footerScale: number;
  fondoUrl: string | null;
  fichas?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type FichaGrupoSummary = Pick<
  FichaGrupo,
  | 'id'
  | 'name'
  | 'color'
  | 'headerUrl'
  | 'headerX'
  | 'headerScale'
  | 'footerUrl'
  | 'footerX'
  | 'footerScale'
  | 'fondoUrl'
>;

export interface Ficha {
  id: string;
  referencia: string;
  /** Codigo unico de producto (opcional, distinto de la referencia). */
  sku: string | null;
  titular: string;
  subtitulo: string | null;
  tag: string | null;
  caracteristicas: string;
  destacadoValor: string | null;
  destacadoEtiqueta: string | null;
  sello: string | null;
  especificaciones: FichaSpec[];
  iconosUno: FichaIconInput[];
  iconosDos: FichaIconInput[];
  /** Columnas de la grilla de iconos; null = flujo automatico. */
  iconosUnoCols: number | null;
  iconosDosCols: number | null;
  productoUrl: string | null;
  /** Imagen de obsequio superpuesta al producto (opcional). */
  obsequioUrl: string | null;
  /** Posicion del obsequio dentro del bloque producto: 0..100 (%). */
  obsequioX: number;
  obsequioY: number;
  /** Ancho del obsequio en % del bloque producto: 10..150. */
  obsequioScale: number;
  fondo: string;
  layout: FichaLayout;
  version: number;
  status: 'borrador' | 'publicado';
  grupoId: string | null;
  grupo: FichaGrupoSummary | null;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_LAYOUT: FichaLayout = {
  left: ['titular', 'referencia', 'destacado', 'caracteristicas'],
  right: ['producto'],
  bottom: ['tag', 'iconosUno'],
  ratio: [52, 48],
};

export const BLOCK_LABEL: Record<FichaBlock, string> = {
  titular: 'Titular',
  referencia: 'Referencia',
  tag: 'Etiqueta',
  destacado: 'Dato destacado',
  caracteristicas: 'Características',
  iconosUno: 'Iconos 1',
  especificaciones: 'Especificaciones',
  sello: 'Sello',
  iconosDos: 'Iconos 2',
  producto: 'Producto',
};

export const ZONE_LABEL: Record<FichaZone, string> = {
  left: 'Columna izquierda',
  right: 'Columna derecha',
  bottom: 'Franja inferior',
};

export const FONDO_LABEL: Record<string, string> = {
  acero: 'Acero',
  hielo: 'Hielo',
  grafito: 'Grafito',
};

export function emptyFicha(referencia: string, titular: string): Omit<Ficha, 'id' | 'version' | 'createdAt' | 'updatedAt'> {
  return {
    referencia,
    sku: null,
    titular,
    subtitulo: null,
    tag: null,
    caracteristicas: '',
    destacadoValor: null,
    destacadoEtiqueta: null,
    sello: null,
    especificaciones: [],
    iconosUno: [],
    iconosDos: [],
    iconosUnoCols: null,
    iconosDosCols: null,
    productoUrl: null,
    obsequioUrl: null,
    obsequioX: 50,
    obsequioY: 50,
    obsequioScale: 50,
    fondo: 'acero',
    layout: DEFAULT_LAYOUT,
    status: 'borrador',
    grupoId: null,
    grupo: null,
  };
}
