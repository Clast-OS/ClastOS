#!/usr/bin/env node
// Fails when documentation references a file path that no longer exists.
//
// Agent sessions lose real time chasing stale paths in docs/CODEMAP.md and
// AGENTS.md, so path drift is treated as a build error rather than a smell.
//
// Usage:
//   node scripts/check-doc-refs.mjs            # check, exit 1 on drift
//   node scripts/check-doc-refs.mjs --verbose  # also list skipped globs
//
// Suppress an intentional reference with an inline marker on the same line:
//   see backend/thing.py <!-- docref-ignore -->

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, dirname, resolve, relative, sep } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERBOSE = process.argv.includes('--verbose');

// Point-in-time records describe the codebase as it was when written. Their
// dead paths are the point, not drift, so they are never gated.
const HISTORICAL_DOCS = [
  'HANDOFF.md',
  'docs/AUDIT_CROSSPLOT.md',
  'docs/AUDIT_CROSSPLOT_V2.md',
  'docs/superpowers/',
  'docs/Phase1Tasks.md',
  'docs/UNRESOLVED_MNEMONICS_REVIEW.md',
];

// Only these top-level prefixes are treated as repo paths. Anything else
// (URLs, prose, glob examples) is ignored, which keeps false positives near zero.
const PATH_PREFIXES = ['src/', 'backend/', 'docs/', 'scripts/', 'DesignerUX/', 'electron/'];
const ROOT_FILES = ['AGENTS.md', 'README.md', 'package.json', 'tsconfig.json', 'vite.config.ts'];
const EXTENSIONS = 'ts|tsx|py|md|json|css|html|mjs|cjs|sh|yml|yaml|toml|txt|sql|lock';

// The filename segment must start alphanumeric so dotfiles such as
// backend/.python-version are not truncated to "backend/.py". The trailing
// lookahead stops "App.ts" matching inside "App.tsx".
const REF_RE = new RegExp(
  String.raw`(?:${PATH_PREFIXES.join('|')}|/?(?:${ROOT_FILES.map((f) => f.replace('.', '\\.')).join('|')}))` +
    String.raw`(?:[A-Za-z0-9_\-]+[/])*[A-Za-z0-9_\-][A-Za-z0-9_.\-]*\.(?:${EXTENSIONS})(?::\d+)?(?![A-Za-z0-9_\-.])`,
  'g',
);

const IGNORE_MARKER = 'docref-ignore';

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.md')) out.push(full);
  }
  return out;
}

function isHistorical(relPath) {
  return HISTORICAL_DOCS.some((h) => relPath === h || relPath.startsWith(h));
}

function collectDocs() {
  const candidates = [join(ROOT, 'AGENTS.md'), join(ROOT, 'README.md')];
  candidates.push(...walk(join(ROOT, 'docs')));
  const seen = new Set();
  const live = [];
  let skipped = 0;
  for (const doc of candidates) {
    if (!existsSync(doc) || seen.has(doc)) continue;
    seen.add(doc);
    const rel = relative(ROOT, doc).split(sep).join('/');
    if (isHistorical(rel)) skipped++;
    else live.push(doc);
  }
  return { live, skipped };
}

function stripCodeFences(text) {
  return text.replace(/```[\s\S]*?```/g, (block) => block.replace(/[^\n]/g, ' '));
}

function checkFile(docPath) {
  const raw = readFileSync(docPath, 'utf8');
  const lines = stripCodeFences(raw).split('\n');
  const relDoc = relative(ROOT, docPath);
  const broken = [];
  const skippedGlobs = [];

  lines.forEach((line, i) => {
    if (line.includes(IGNORE_MARKER)) return;
    for (const match of line.matchAll(REF_RE)) {
      const token = match[0];
      // Globs describe a shape, not a file; they cannot be existence-checked.
      if (token.includes('*')) {
        skippedGlobs.push(token);
        continue;
      }
      const clean = token.replace(/:\d+$/, '');
      if (!existsSync(resolve(ROOT, clean))) {
        broken.push({ line: i + 1, ref: clean });
      }
    }
  });

  return { relDoc, broken, skippedGlobs };
}

const { live, skipped } = collectDocs();
const results = live.map(checkFile);
const totalBroken = results.reduce((n, r) => n + r.broken.length, 0);

for (const { relDoc, broken } of results.filter((r) => r.broken.length)) {
  console.error(`\n${relDoc}`);
  for (const { line, ref } of broken) {
    console.error(`  ${relDoc}:${line}  ->  ${ref}`);
  }
}

if (totalBroken === 0) {
  console.log(
    `check-doc-refs: ${results.length} live doc(s) scanned, no broken path references` +
      `${skipped ? `, ${skipped} historical doc(s) skipped` : ''}.`,
  );
  if (VERBOSE) {
    const globs = results.flatMap((r) => r.skippedGlobs);
    console.log(`  ${globs.length} glob pattern(s) skipped: ${[...new Set(globs)].slice(0, 10).join(', ')}${globs.length > 10 ? ', ...' : ''}`);
  }
  process.exit(0);
}

console.error(
  `\ncheck-doc-refs: ${totalBroken} broken path reference(s) across ${results.filter((r) => r.broken.length).length} live doc(s).`,
);
console.error('Fix the paths, or mark intentional forward references with <!-- docref-ignore -->.');
process.exit(1);