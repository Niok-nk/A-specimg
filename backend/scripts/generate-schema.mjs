// Genera prisma/schema.prisma a partir de la plantilla, eligiendo el proveedor
// segun el esquema de DATABASE_URL. Asi el mismo modelo corre en SQLite (local)
// y MySQL (produccion) sin edicion manual.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile();
} catch {
  // .env es opcional (en Render/CI se usan variables de entorno reales)
}

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const databaseUrl = process.env.DATABASE_URL ?? '';

const provider = databaseUrl.startsWith('mysql') ? 'mysql' : 'sqlite';
const template = readFileSync(join(root, 'prisma', 'schema.template.prisma'), 'utf8');
const output = template.replace('__PROVIDER__', provider);

writeFileSync(join(root, 'prisma', 'schema.prisma'), output);
console.log(`[db:schema] proveedor "${provider}" -> prisma/schema.prisma`);
