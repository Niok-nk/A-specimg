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

export interface Ficha {
  id: string;
  referencia: string;
  titular: string;
  subtitulo: string | null;
  tag: string | null;
  caracteristicas: string;
  destacadoValor: string | null;
  destacadoEtiqueta: string | null;
  sello: string | null;
  especificaciones: FichaSpec[];
  iconosUno: string[];
  iconosDos: string[];
  productoUrl: string | null;
  /** SVG del encabezado; reemplaza la banda navy y la marca. */
  headerUrl: string | null;
  /** SVG del pie; reemplaza la banda y el CTA. */
  footerUrl: string | null;
  /** Imagen WebP de fondo a sangre. */
  fondoUrl: string | null;
  fondo: string;
  layout: FichaLayout;
  version: number;
  status: 'borrador' | 'publicado';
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
    productoUrl: null,
    headerUrl: null,
    footerUrl: null,
    fondoUrl: null,
    fondo: 'acero',
    layout: DEFAULT_LAYOUT,
    status: 'borrador',
  };
}
