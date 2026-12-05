// main.ts — the entry's hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from this repository into the output
// directory and writes the dossier buildDossier derives from them.
// Run it twice and the two outputs are byte for byte identical.

import { chmodSync, cpSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The caps the bounty holds the dossier to: 160 KiB of source text,
// at most 4 screenshots of 256 KiB each, and the game's file limits.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

// Make a copied tree writable (cpSync keeps the read-only modes of the
// repo copy, so a later run could not delete it otherwise). Symlinks are
// left alone: unlinking one only needs write access on its parent.
function makeWritable(path) {
  const st = lstatSync(path);
  if (st.isSymbolicLink()) return;
  if (st.isDirectory()) {
    for (const child of readdirSync(path)) makeWritable(join(path, child));
    chmodSync(path, 0o755);
  } else {
    chmodSync(path, 0o644);
  }
}

// Clear the output directory's contents without touching the directory
// itself: the grader mounts /output (root-owned), so removing, renaming or
// chmod-ing it fails with EACCES, but deleting entries inside it is fine.
mkdirSync(outputDir, { recursive: true });
for (const entry of readdirSync(outputDir)) {
  const child = join(outputDir, entry);
  makeWritable(child);
  rmSync(child, { recursive: true, force: true });
}
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outputDir, CAPS);
writeFileSync(join(outputDir, 'dossier.json'), dossier);
