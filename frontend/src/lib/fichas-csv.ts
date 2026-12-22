import type { Ficha, FichaIconInput, FichaIconRef, FichaLayout, FichaSpec } from './fichas';

/**
 * Formato CSV de fichas (exportacion e importacion comparten estas reglas).
 *
 * Separador `;`, UTF-8 con BOM, comillas dobles para celdas con `;`, comillas
 * o saltos de linea. Columnas:
 *   id: ID unico de ficha (primera columna; el importador empareja por id ->
 *       SKU -> referencia, en ese orden)
 *   texto: referencia, sku, titular, subtitulo, tag, caracteristicas,
 *          destacado_valor, destacado_etiqueta, sello, producto_url,
 *          obsequio_url, fondo, status, grupo (nombre del grupo)
 *   obsequio: obsequio_x / obsequio_y (0..100, %), obsequio_scale (10..150, %)
 *   iconos: iconos_uno / iconos_dos
 *          - simple: slugs de biblioteca separados por `|` (bluetooth|usb)
 *          - completo (SVG subido o titular propio): JSON array
 *            [{"slug":"bluetooth","label":"BT"},{"url":"/api/media/x.svg","label":"Logo"}]
 *   numeros: iconos_uno_cols / iconos_dos_cols (1..8)
 *   JSON: especificaciones [{"etiqueta":"...","valor":"..."}], layout
 */
export const CSV_DELIMITER = ';';
export const BOM = '\uFEFF';

export const FICHA_CSV_COLUMNS = [
  'id',
  'referencia',
  'sku',
  'titular',
  'subtitulo',
  'tag',
  'caracteristicas',
  'destacado_valor',
  'destacado_etiqueta',
  'sello',
  'producto_url',
  'obsequio_url',
  'obsequio_x',
  'obsequio_y',
  'obsequio_scale',
  'fondo',
  'status',
  'iconos_uno',
  'iconos_dos',
  'iconos_uno_cols',
  'iconos_dos_cols',
  'especificaciones',
  'layout',
  'grupo',
] as const;

export type FichaCsvColumn = (typeof FICHA_CSV_COLUMNS)[number];

const LAYOUT_BLOCKS = new Set([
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
]);

export function csvEscape(value: string, delimiter = CSV_DELIMITER): string {
  if (value === '') return '';
  const needsQuotes =
    value.includes(delimiter) || /["\r\n]/.test(value) || /^\s|\s$/.test(value);
  return needsQuotes ? `"${value.replace(/"/g, '""')}"` : value;
}

export function csvLine(cells: readonly string[], delimiter = CSV_DELIMITER): string {
  return cells.map((cell) => csvEscape(cell, delimiter)).join(delimiter);
}

/** Documento CSV completo con BOM (Excel reconoce UTF-8). */
export function buildCsv(rows: readonly (readonly string[])[]): string {
  return BOM + rows.map((row) => csvLine(row)).join('\r\n') + '\r\n';
}

function iconsOf(list: FichaIconInput[] | null | undefined): FichaIconRef[] {
  if (!list) return [];
  return list
    .map((item) => (typeof item === 'string' ? { slug: item } : item))
    .filter((item) => Boolean(item.slug || item.url));
}

export function iconsToCell(icons: FichaIconInput[] | null | undefined): string {
  const refs = iconsOf(icons);
  if (refs.length === 0) return '';

  const simple = refs.every((icon) => Boolean(icon.slug) && !icon.url && !icon.label);
  if (simple) return refs.map((icon) => icon.slug).join('|');

  return JSON.stringify(
    refs.map((icon) => {
      const out: Record<string, string> = {};
      if (icon.slug) out.slug = icon.slug;
      if (icon.url) out.url = icon.url;
      if (icon.label) out.label = icon.label;
      return out;
    }),
  );
}

/** Acepta `slug|slug` (biblioteca) o JSON array con slug/url/label. */
export function parseIconsCell(raw: string): FichaIconInput[] {
  const value = raw.trim();
  if (!value) return [];

  if (value.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new Error('Iconos: JSON inválido.');
    }
    if (!Array.isArray(parsed)) throw new Error('Iconos: debe ser una lista JSON.');

    const result: FichaIconRef[] = [];
    for (const item of parsed) {
      if (typeof item === 'string') {
        const slug = item.trim();
        if (slug) result.push({ slug });
        continue;
      }
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error('Iconos: elemento inválido.');
      }
      const record = item as Record<string, unknown>;
      const icon: FichaIconRef = {};
      if (typeof record.slug === 'string' && record.slug.trim()) icon.slug = record.slug.trim();
      if (typeof record.url === 'string' && record.url.trim()) icon.url = record.url.trim();
      if (typeof record.label === 'string' && record.label.trim()) icon.label = record.label.trim();
      if (!icon.slug && !icon.url) throw new Error('Iconos: cada icono necesita slug o url.');
      result.push(icon);
    }
    return result;
  }

  return value
    .split('|')
    .map((slug) => slug.trim())
    .filter(Boolean);
}

export function specsToCell(specs: FichaSpec[] | null | undefined): string {
  if (!specs || specs.length === 0) return '';
  return JSON.stringify(specs.map((spec) => ({ etiqueta: spec.etiqueta, valor: spec.valor })));
}

export function parseSpecsCell(raw: string): FichaSpec[] {
  const value = raw.trim();
  if (!value) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('Especificaciones: JSON inválido.');
  }
  if (!Array.isArray(parsed)) {
    throw new Error('Especificaciones: debe ser una lista JSON.');
  }

  return parsed.map((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error('Especificaciones: elemento inválido.');
    }
    const record = item as Record<string, unknown>;
    const etiqueta = typeof record.etiqueta === 'string' ? record.etiqueta.trim() : '';
    const valor = typeof record.valor === 'string' ? record.valor.trim() : '';
    if (!etiqueta || !valor) {
      throw new Error('Especificaciones: cada fila necesita etiqueta y valor.');
    }
    return { etiqueta, valor };
  });
}

export function parseLayoutCell(raw: string): FichaLayout | undefined {
  const value = raw.trim();
  if (!value) return undefined;

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('Layout: JSON inválido.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Layout: debe ser un objeto JSON.');
  }

  const record = parsed as Record<string, unknown>;
  const zone = (key: string): string[] => {
    const value = record[key];
    if (!Array.isArray(value)) throw new Error(`Layout: "${key}" debe ser una lista.`);
    const blocks = value.map((item) => String(item));
    if (blocks.some((block) => !LAYOUT_BLOCKS.has(block))) {
      throw new Error(`Layout: bloque desconocido en "${key}".`);
    }
    return blocks;
  };

  const left = zone('left');
  const right = zone('right');
  const bottom = zone('bottom');
  const ratioRaw = record.ratio;
  if (
    !Array.isArray(ratioRaw) ||
    ratioRaw.length !== 2 ||
    !ratioRaw.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 30 && n <= 70)
  ) {
    throw new Error('Layout: "ratio" debe ser [numero, numero] entre 30 y 70.');
  }

  return {
    left: left as FichaLayout['left'],
    right: right as FichaLayout['right'],
    bottom: bottom as FichaLayout['bottom'],
    ratio: [ratioRaw[0] as number, ratioRaw[1] as number],
  };
}

/** Vacío -> undefined (no se envia); numero fuera de rango -> error. */
export function parseRangeIntCell(
  raw: string,
  min: number,
  max: number,
  label: string,
): number | undefined {
  const value = raw.trim();
  if (!value) return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${label}: debe ser un entero entre ${min} y ${max}.`);
  }
  return parsed;
}

export function parseColsCell(raw: string): number | undefined {
  return parseRangeIntCell(raw, 1, 8, 'Columnas de iconos');
}

export function fichaToCsvRow(ficha: Ficha): string[] {
  return [
    ficha.id ?? '',
    ficha.referencia ?? '',
    ficha.sku ?? '',
    ficha.titular ?? '',
    ficha.subtitulo ?? '',
    ficha.tag ?? '',
    ficha.caracteristicas ?? '',
    ficha.destacadoValor ?? '',
    ficha.destacadoEtiqueta ?? '',
    ficha.sello ?? '',
    ficha.productoUrl ?? '',
    ficha.obsequioUrl ?? '',
    ficha.obsequioX != null ? String(ficha.obsequioX) : '',
    ficha.obsequioY != null ? String(ficha.obsequioY) : '',
    ficha.obsequioScale != null ? String(ficha.obsequioScale) : '',
    ficha.fondo ?? '',
    ficha.status ?? '',
    iconsToCell(ficha.iconosUno),
    iconsToCell(ficha.iconosDos),
    ficha.iconosUnoCols != null ? String(ficha.iconosUnoCols) : '',
    ficha.iconosDosCols != null ? String(ficha.iconosDosCols) : '',
    specsToCell(ficha.especificaciones),
    JSON.stringify(ficha.layout),
    ficha.grupo?.name ?? '',
  ];
}

/** CSV completo (cabecera + filas) listo para descargar o reimportar. */
export function fichasToCsv(fichas: readonly Ficha[]): string {
  return buildCsv([[...FICHA_CSV_COLUMNS], ...fichas.map((ficha) => fichaToCsvRow(ficha))]);
}
