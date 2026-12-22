/**
 * Dominio de fichas tecnicas.
 *
 * El layout son tres zonas ordenadas (izquierda, derecha e inferior) con los
 * bloques de contenido. Es un modelo simple a proposito: cubre las fichas de
 * referencia (producto a un lado, info al otro, franja inferior) y se puede
 * editar con drag and drop sin posiciones libres en pixeles.
 */

import type { FichaGrupoSummary } from './grupo.js';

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
  /** Proporcion de las dos columnas: [izquierda, derecha]. */
  ratio: [number, number];
}

export interface FichaSpec {
  etiqueta: string;
  valor: string;
}

/**
 * Icono de ficha: o referencia a la biblioteca (`slug`) o un SVG subido
 * (`url`), con un titular editable. Se guarda como JSON en la base.
 */
export interface FichaIconRef {
  slug?: string;
  url?: string;
  label?: string;
}

/** Compatibilidad: las fichas viejas guardan solo el slug como string. */
export type FichaIconInput = string | FichaIconRef;

export interface FichaContent {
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
  /** Escala del obsequio: ancho en % del bloque producto (10..150). */
  obsequioScale: number;
  fondo: string;
}

export interface FichaRecord extends FichaContent {
  id: string;
  layout: FichaLayout;
  version: number;
  status: string;
  grupoId: string | null;
  /** Grupo con su presentacion (encabezado, pie y fondo compartidos). */
  grupo: FichaGrupoSummary | null;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_LAYOUT: FichaLayout = {
  left: ['titular', 'referencia', 'destacado', 'caracteristicas'],
  right: ['producto'],
  bottom: ['tag', 'iconosUno'],
  ratio: [52, 48],
};

export const FONDOS = ['acero', 'hielo', 'grafito'] as const;
export const FICHA_STATUS = ['borrador', 'publicado'] as const;

export function isFichaBlock(value: string): value is FichaBlock {
  return (FICHA_BLOCKS as readonly string[]).includes(value);
}

/**
 * Normaliza un layout recibido (de la API o de la base):
 * - descarta bloques desconocidos y repetidos,
 * - deja cada bloque exactamente una vez (los que falten no se inventan),
 * - acota la proporcion de columnas.
 */
export function normalizeLayout(input: unknown): FichaLayout {
  const raw = (input ?? {}) as Partial<Record<FichaZone | 'ratio', unknown>>;

  const seen = new Set<FichaBlock>();
  const zone = (value: unknown): FichaBlock[] => {
    if (!Array.isArray(value)) return [];
    const result: FichaBlock[] = [];
    for (const item of value) {
      if (typeof item !== 'string' || !isFichaBlock(item) || seen.has(item)) continue;
      seen.add(item);
      result.push(item);
    }
    return result;
  };

  const left = zone(raw.left);
  const right = zone(raw.right);
  const bottom = zone(raw.bottom);

  const ratioRaw = Array.isArray(raw.ratio) ? raw.ratio : [];
  const leftRatio = Number(ratioRaw[0]);
  const rightRatio = Number(ratioRaw[1]);
  const ratio: [number, number] =
    Number.isFinite(leftRatio) && Number.isFinite(rightRatio) && leftRatio + rightRatio > 0
      ? [clamp(leftRatio, 30, 70), clamp(rightRatio, 30, 70)]
      : DEFAULT_LAYOUT.ratio;

  return { left, right, bottom, ratio };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Todos los bloques que deben existir segun el layout. */
export function blocksOf(layout: FichaLayout): FichaBlock[] {
  return [...layout.left, ...layout.right, ...layout.bottom];
}
