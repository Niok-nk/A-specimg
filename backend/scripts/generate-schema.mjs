// Genera prisma/schema.prisma a partir de la plantilla, eligiendo el proveedor:
//   - PRISMA_PROVIDER=mysql|sqlite (explicito, gana siempre)
//   - DATABASE_URL que empiece por "file:" -> SQLite (local/CI)
//   - cualquier otro caso (incluido build sin DATABASE_URL) -> MySQL (produccion)
// Asi el mismo modelo corre en SQLite (local) y MySQL (produccion) sin edicion manual.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile();
} catch {
  // .env es opcional (en Render/CI/Hostinger se usan variables de entorno reales)
}

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const databaseUrl = process.env.DATABASE_URL ?? '';
const explicit = process.env.PRISMA_PROVIDER?.trim().toLowerCase();

let provider;
if (explicit === 'mysql' || explicit === 'sqlite') {
  provider = explicit;
} else if (databaseUrl.startsWith('file:')) {
  provider = 'sqlite';
} else {
  provider = 'mysql';
  if (!databaseUrl) {
    console.warn(
      '[db:schema] DATABASE_URL no estaba disponible en el build; se genera para "mysql" (produccion).',
    );
  }
}

if (provider === 'sqlite' && process.env.NODE_ENV === 'production') {
  throw new Error('[db:schema] En produccion DATABASE_URL debe ser MySQL (mysql://...), no SQLite.');
}

const template = readFileSync(join(root, 'prisma', 'schema.template.prisma'), 'utf8');
const output = template.replace('__PROVIDER__', provider);

writeFileSync(join(root, 'prisma', 'schema.prisma'), output);
console.log(`[db:schema] proveedor "${provider}" -> prisma/schema.prisma`);
