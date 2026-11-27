// Skyrunner's entry program (Node 22, standard library only). The game is the game/ folder: plain
// static files a desktop browser loads offline. This program checks that the folder and the
// screenshots meet the gate's limits, copies game/ and screenshots/ to /output, and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json), so a mistake here fails loudly in the build rather than in the grade.
const LIMITS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every file and folder under `directory`, as paths relative to it. */
function walk(directory: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const name of readdirSync(directory)) {
    const relative = prefix === '' ? name : `${prefix}/${name}`;
    found.push(relative);
    if (statSync(join(directory, name)).isDirectory()) found.push(...walk(join(directory, name), relative));
  }
  return found;
}

function check(): void {
  const gameDirectory = join(here, 'game');
  if (!existsSync(join(gameDirectory, 'index.html'))) throw new Error('game/index.html is missing');
  const entries = walk(gameDirectory);
  if (entries.length > LIMITS.game_max_files) throw new Error(`game/ holds ${entries.length} entries; the cap is ${LIMITS.game_max_files}`);
  let bytes = 0;
  for (const entry of entries) {
    if (Buffer.byteLength(`game/${entry}`) > LIMITS.game_path_max_bytes) throw new Error(`path too long: game/${entry}`);
    const stats = statSync(join(gameDirectory, entry));
    if (stats.isFile()) bytes += stats.size;
  }
  if (bytes > LIMITS.game_max_bytes) throw new Error(`game/ is ${bytes} bytes; the cap is ${LIMITS.game_max_bytes}`);
  const shotsDirectory = join(here, 'screenshots');
  const shots = existsSync(shotsDirectory) ? readdirSync(shotsDirectory).filter((name) => !name.startsWith('.')) : [];
  if (shots.length < 3 || shots.length > LIMITS.screenshots.max) throw new Error(`screenshots/ holds ${shots.length} images; the gate wants 3 or 4`);
  for (const name of shots) {
    const size = statSync(join(shotsDirectory, name)).size;
    if (size > LIMITS.screenshots.max_bytes) throw new Error(`${name} is ${size} bytes; the cap is ${LIMITS.screenshots.max_bytes}`);
  }
}

check();
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
writeFileSync(join(out, 'dossier.json'), buildDossier(out, LIMITS));
console.log(`skyrunner: wrote ${out}`);
