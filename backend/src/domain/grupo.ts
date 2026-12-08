/**
 * Grupos de fichas.
 *
 * Un grupo es a la vez una coleccion (como una seccion de Notion) y el "tema"
 * visual de las fichas que contiene: encabezado SVG, pie SVG y fondo WebP.
 * Cambiar la presentacion del grupo aplica a todas sus fichas.
 */

export interface FichaGrupoRecord {
  id: string;
  name: string;
  color: string;
  position: number;
  headerUrl: string | null;
  /** Desplazamiento horizontal del logo del encabezado (px sobre 1080). */
  headerX: number;
  headerScale: number;
  footerUrl: string | null;
  footerX: number;
  footerScale: number;
  fondoUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Resumen que viaja dentro de cada ficha para poder renderizarla. */
export type FichaGrupoSummary = Pick<
  FichaGrupoRecord,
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

export const GRUPO_COLORS = ['teal', 'navy', 'amber', 'rose', 'violet', 'slate'] as const;
export type GrupoColor = (typeof GRUPO_COLORS)[number];

export function isGrupoColor(value: string): value is GrupoColor {
  return (GRUPO_COLORS as readonly string[]).includes(value);
}

export function toGrupoSummary(record: FichaGrupoRecord): FichaGrupoSummary {
  return {
    id: record.id,
    name: record.name,
    color: record.color,
    headerUrl: record.headerUrl,
    headerX: record.headerX,
    headerScale: record.headerScale,
    footerUrl: record.footerUrl,
    footerX: record.footerX,
    footerScale: record.footerScale,
    fondoUrl: record.fondoUrl,
  };
}
