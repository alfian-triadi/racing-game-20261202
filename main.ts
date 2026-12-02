// Ember Ridge Grand Prix — entry program (Node 22, standard library only).
// The game is plain static files under game/ plus screenshots/ of real renders.
// This program copies both into /output and writes /output/dossier.json with
// the vendored make.fun library, exactly as the kit's starter does.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: text_max_bytes shapes the dossier text; the rest refuse
// an entry the scorer would refuse (too many or too large screenshots, too
// many game files, game/ too large, a path under game/ too long).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(localRefusals(out));
  process.exitCode = 1;
}

// A short local pre-flight listing so a refused run says what is wrong
// before the grader ever sees it. Counts plain files under game/ and
// screenshots/ and flags the obvious cap breaches.
function localRefusals(dir: string): string {
  const lines: string[] = [];
  const walk = (root: string, rel: string): string[] => {
    const found: string[] = [];
    for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) found.push(...walk(root, path));
      else if (entry.isFile()) found.push(path);
      else found.push(`${path} (not a plain file)`);
    }
    return found;
  };
  try {
    const gameFiles = walk(join(dir, 'game'), '');
    const gameBytes = gameFiles.reduce((sum, f) => sum + statSync(join(dir, 'game', f)).size, 0);
    lines.push(`game/: ${gameFiles.length} files, ${gameBytes} bytes`);
    if (!gameFiles.includes('index.html')) lines.push('game/index.html is missing');
    const shots = existsSync(join(dir, 'screenshots'))
      ? readdirSync(join(dir, 'screenshots')).filter((n) => !n.startsWith('.'))
      : [];
    lines.push(`screenshots/: ${shots.join(', ') || '(none)'}`);
    for (const shot of shots) {
      const bytes = statSync(join(dir, 'screenshots', shot)).size;
      if (bytes > 262144) lines.push(`screenshots/${shot} is ${bytes} bytes (max 262144)`);
    }
  } catch (err) {
    lines.push(`could not list output: ${(err as Error).message}`);
  }
  return lines.map((line) => `  ${line}`).join('\n');
}
