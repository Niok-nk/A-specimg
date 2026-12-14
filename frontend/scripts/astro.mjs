#!/usr/bin/env node
/**
 * Arranca Astro con un Node compatible (>= 22.23.4).
 *
 * Si el Node del sistema no cumple, busca uno en:
 *   1. ASTRO_NODE (ruta explícita a un node.exe)
 *   2. el Node instalado por pnpm (`pnpm env use --global 22.23.5`)
 *   3. el Node portátil en %LOCALAPPDATA%\nodejs\22.23.5
 *
 * Uso: node scripts/astro.mjs dev|build|preview
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MIN = [22, 23, 4];

function isSupported(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  const [rMajor, rMinor, rPatch] = MIN;
  if (major !== rMajor) return major > rMajor;
  if (minor !== rMinor) return minor > rMinor;
  return patch >= rPatch;
}

function astroBin() {
  const pkgPath = join(process.cwd(), 'node_modules', 'astro', 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.astro;
  return join(process.cwd(), 'node_modules', 'astro', bin);
}

const localAppData = process.env.LOCALAPPDATA ?? '';
const candidates = [
  process.env.ASTRO_NODE,
  localAppData && join(localAppData, 'pnpm', 'bin', 'node.exe'),
  localAppData && join(localAppData, 'nodejs', '22.23.5', 'node-v22.23.5-win-x64', 'node.exe'),
].filter(Boolean);

let node = process.execPath;

if (!isSupported(process.versions.node)) {
  node = candidates.find((candidate) => existsSync(candidate)) ?? '';

  if (!node) {
    console.error(
      `Astro 7 necesita Node >= ${MIN.join('.')} y tienes ${process.versions.node}.\n` +
        'Instala Node 22.23.4+ o define ASTRO_NODE con la ruta a un node compatible.',
    );
    process.exit(1);
  }
}

const result = spawnSync(node, [astroBin(), ...process.argv.slice(2)], { stdio: 'inherit' });

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
