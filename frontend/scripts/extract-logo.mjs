// Genera src/components/brand/logo-jlyrb-markup.ts a partir de public/logo-JLYRB.svg
// Ejecutar: node scripts/extract-logo.mjs  (one-off, no entra en el build)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const svg = readFileSync(join(here, '..', 'public', 'logo-JLYRB.svg'), 'utf8');

const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1] ?? '0 0 453.54 211.89';
const paths = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);

if (paths.length === 0) throw new Error('No se encontraron paths en el SVG');

const markup = `<g fill="currentColor">\n${paths.map((d) => `  <path d="${d}"/>`).join('\n')}\n</g>`;

const out = `/**
 * Marca JLYRB Accessories, extraida de public/logo-JLYRB.svg.
 * Se genera con \`node scripts/extract-logo.mjs\`; no editar a mano.
 * Sin ids ni clases para poder usar el componente varias veces en una pagina.
 */
export const LOGO_VIEWBOX = '${viewBox}';

export const LOGO_MARKUP = \`${markup}\`;
`;

writeFileSync(join(here, '..', 'src', 'components', 'brand', 'logo-jlyrb-markup.ts'), out);
console.log(`[logo] ${paths.length} paths, viewBox ${viewBox}`);
