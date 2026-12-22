#!/usr/bin/env node
/**
 * Empaqueta el backend (HEAD:backend) en un ZIP incremental dentro de deploy/.
 *
 * Nombre: <tipo>-<AAAAMMDD>.zip  ->  fix-20261222.zip
 *   - tipo: se toma del prefijo del ultimo commit (feat, fix, chore, ...) o
 *     del argumento opcional: `node scripts/package-backend.mjs feat`
 *   - si ya existe ese nombre para el dia, agrega -2, -3, ...
 *
 * deploy/ esta en .gitignore: los ZIP son artefactos locales para subir a Hostinger.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const deployDir = join(root, 'deploy');
mkdirSync(deployDir, { recursive: true });

const lastCommit = execFileSync('git', ['log', '-1', '--pretty=%s'], {
  cwd: root,
  encoding: 'utf8',
}).trim();
const conventionalType = /^([a-z]+)(?:\([^)]*\))?!?:/i.exec(lastCommit)?.[1]?.toLowerCase();
const requestedType = process.argv[2]?.trim().toLowerCase();
const type = (requestedType || conventionalType || 'build').replace(/[^a-z0-9-]/g, '') || 'build';

const now = new Date();
const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
  now.getDate(),
).padStart(2, '0')}`;

let name = `${type}-${date}`;
let target = join(deployDir, `${name}.zip`);
let sequence = 2;
while (existsSync(target)) {
  name = `${type}-${date}-${sequence}`;
  target = join(deployDir, `${name}.zip`);
  sequence += 1;
}

execFileSync('git', ['archive', '--format=zip', '-o', target, 'HEAD:backend'], {
  cwd: root,
  stdio: 'inherit',
});

console.log(`[deploy] ${name}.zip creado en ${target}`);
console.log(`[deploy] commit: ${lastCommit}`);
