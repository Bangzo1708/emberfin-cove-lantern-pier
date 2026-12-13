// Emberfin Cove — Lantern Pier Fishing (make.fun entry, Node 22, standard library only).
//
// The game itself is the static site in game/ beside this file: one self-contained
// game/index.html (canvas art, procedural WebAudio, zero network requests) that a
// desktop browser plays offline. This program is the hand-in step: it copies game/
// and screenshots/ into the output directory and writes dossier.json there with the
// vendored make.fun library, so the judge sees the screenshots and a source outline.
//
// Local check (outside the grader):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally with any static server over game/, e.g. `npx serve game`.
// Screenshot scenes baked into the game for reproducible renders:
//   game/index.html?shot=cover | ?shot=reel | ?shot=shop | ?shot=log   (seed=7)

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

/** Preflight: fail loudly here, where the message is visible, not inside the grader. */
function preflight(): string[] {
  const problems: string[] = [];
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    problems.push('game/index.html is missing — the browser would have nothing to open');
  } else {
    const html = readFileSync(indexPath, 'utf8');
    // The game must play offline: no remote script/style/image/font references.
    const remote = html.match(/(?:src|href)\s*=\s*["']https?:\/\/[^"']+/gi) ?? [];
    for (const ref of remote) problems.push(`game/index.html loads a remote resource (${ref}) — everything must live under game/ or be a data: URI`);
    if (!html.includes('Emberfin Cove')) problems.push('game/index.html does not look like Emberfin Cove (title text missing)');
  }
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing — the judge needs 3 or 4 real renders');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => /\.(png|jpe?g)$/i.test(n)).sort();
    if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images — the bounty wants 3 or 4`);
    for (const name of shots) {
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > 262_144) problems.push(`screenshots/${name} is ${bytes} bytes — over the 256 KiB cap`);
      if (bytes < 4_096) problems.push(`screenshots/${name} is only ${bytes} bytes — suspiciously small for a real render`);
    }
  }
  return problems;
}

const problems = preflight();
if (problems.length > 0) {
  for (const p of problems) console.error(`preflight: ${p}`);
  process.exitCode = 1;
} else {
  // Hand in: copy the playable game and its screenshots, then build the dossier.
  // The output directory itself is never removed or re-permissioned — in the grader
  // it is a mounted volume owned by another user; only its contents are ours.
  mkdirSync(outDir, { recursive: true });
  cpSync(gameDir, join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

  // The scorer's caps for this bounty (reference/gate.json in the kit).
  const caps: DossierCaps = {
    text_max_bytes: 163_840,
    screenshots: { max: 4, max_bytes: 262_144 },
    game_max_files: 993,
    game_max_bytes: 50_331_648,
    game_path_max_bytes: 1000,
  };
  try {
    const dossier = buildDossier(outDir, caps);
    writeFileSync(join(outDir, 'dossier.json'), dossier);
    const shots = readdirSync(shotsDir).filter((n) => /\.(png|jpe?g)$/i.test(n)).sort();
    console.log(`Emberfin Cove handed in: game/ + ${shots.length} screenshots (${shots.join(', ')}) + dossier.json (${dossier.length} bytes) -> ${outDir}`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`dossier refused: ${err.message}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}
