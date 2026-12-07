// Monsoon Derby — hand-in program. One job: copy this repo's game/ and
// screenshots/ into /output (or MAKEFUN_OUTPUT_DIR locally) and write
// /output/dossier.json with the kit's buildDossier, so the judge reads
// exactly what the browser plays. Run it: mkdir -p out &&
// MAKEFUN_OUTPUT_DIR=out node main.ts
//
// This is my own program, written for this entry: it does the same hand-in
// the kit's starter does, in its own shape — a short pre-flight walk that
// names the cap a file breaks before buildDossier is asked, then the copy
// and the dossier write.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const SHOT_MAX = 4;
const SHOT_MAX_BYTES = 262144;

const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Walk a directory the way the dossier counts it: every entry, files
// summed, paths measured in bytes. Returns the problems it finds.
function preflight(): string[] {
  const problems: string[] = [];
  const gameDir = join(HERE, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing (the page a browser opens)');
  }
  let entries = 0;
  let bytes = 0;
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = rel ? `${rel}/${entry.name}` : entry.name;
      if (Buffer.byteLength(path) > CAPS.game_path_max_bytes) {
        problems.push(`game/${path} is a path of ${Buffer.byteLength(path)} bytes (max ${CAPS.game_path_max_bytes})`);
      }
      entries++;
      if (entry.isDirectory()) walk(join(dir, entry.name), path);
      else if (entry.isFile()) bytes += lstatSync(join(dir, entry.name)).size;
      else problems.push(`game/${path} is not a plain file`);
    }
  };
  if (existsSync(gameDir)) walk(gameDir, '');
  if (entries > CAPS.game_max_files) problems.push(`game/ has ${entries} entries (max ${CAPS.game_max_files})`);
  if (bytes > CAPS.game_max_bytes) problems.push(`game/ is ${bytes} bytes (max ${CAPS.game_max_bytes})`);

  const shotsDir = join(HERE, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing (it holds the game screenshots)');
  } else {
    const shots = readdirSync(shotsDir)
      .filter((n) => !n.startsWith('.') && lstatSync(join(shotsDir, n)).isFile())
      .sort();
    if (shots.length < 3) problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
    if (shots.length > SHOT_MAX) problems.push(`screenshots/ holds ${shots.length} images (max ${SHOT_MAX})`);
    for (const name of shots) {
      const file = join(shotsDir, name);
      const size = lstatSync(file).size;
      if (size > SHOT_MAX_BYTES) problems.push(`screenshots/${name} is ${size} bytes (max ${SHOT_MAX_BYTES})`);
      const head = readFileSync(file).subarray(0, 8);
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      const isPng = head.equals(png);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems;
}

const found = preflight();
if (found.length > 0) {
  fail(`refused before copying (${found.length}):\n${found.map((p) => `  ${p}`).join('\n')}`);
}

mkdirSync(OUT, { recursive: true });
cpSync(join(HERE, 'game'), join(OUT, 'game'), { recursive: true });
mkdirSync(join(OUT, 'screenshots'), { recursive: true });
if (existsSync(join(HERE, 'screenshots'))) {
  cpSync(join(HERE, 'screenshots'), join(OUT, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(OUT, CAPS);
  writeFileSync(join(OUT, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(OUT, 'dossier.json')} (${dossier.length} bytes)`);
} catch (err) {
  if (err instanceof DossierError) fail(`buildDossier refused: ${err.message}`);
  throw err;
}
