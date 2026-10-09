#!/usr/bin/env node
// Generates the test index so nobody has to guess which test file covers what.
//
// Counts are approximate by design (regex over `def test_` / `it(` / `test(`);
// they are a navigation aid, not a coverage claim. The file lists every test
// file in the repo, grouped by area — previously CODEMAP listed 35 of 330.
//
// Usage:
//   node scripts/generate-test-index.mjs           # write docs/TESTS.md
//   node scripts/generate-test-index.mjs --check   # fail if the committed index is stale
//   node scripts/generate-test-index.mjs --stdout

import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname, relative, resolve, extname, sep } from 'path';
import { fileURLToPath } from 'url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = join(ROOT, 'docs', 'TESTS.md');
const STDOUT = process.argv.includes('--stdout');
const CHECK = process.argv.includes('--check');

const SKIP_DIRS = new Set(['node_modules', '__pycache__', '.git', 'dist', 'out', '.pytest_cache']);

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function countTests(file) {
  let src;
  try {
    src = readFileSync(file, 'utf8');
  } catch {
    return 0;
  }
  const ext = extname(file);
  if (ext === '.py') {
    return (src.match(/^\s*(?:async\s+)?def\s+test_/gm) || []).length;
  }
  if (ext === '.ts' || ext === '.tsx') {
    const its = (src.match(/\b(?:it|test)\s*\(/g) || []).length;
    const describes = (src.match(/\bdescribe\s*\(/g) || []).length;
    return its || describes;
  }
  return 0;
}

function rel(file) {
  return relative(ROOT, file).split(sep).join('/');
}

// Group by the directory that owns the test, so related suites sit together.
function groupByArea(file) {
  const r = rel(file);
  if (r.startsWith('backend/tests/')) return 'backend/tests';
  if (r.startsWith('backend/')) {
    const m = r.match(/^backend\/([^/]+)\/(?:tests\/)?/);
    return m ? `backend/${m[1]}` : 'backend';
  }
  if (r.startsWith('src/renderer/features/')) {
    const m = r.match(/^src\/renderer\/features\/([^/]+)/);
    return m ? `features/${m[1]}` : 'features';
  }
  if (r.startsWith('src/renderer/')) {
    const m = r.match(/^src\/renderer\/([^/]+)/);
    return m ? `renderer/${m[1]}` : 'renderer';
  }
  if (r.startsWith('src/main/')) return 'main';
  if (r.startsWith('DesignerUX/')) return 'DesignerUX';
  return r.split('/').slice(0, 2).join('/');
}

function isTestFile(file) {
  const base = file.split(sep).pop();
  if (!base) return false;
  return (
    /^test_.*\.py$/.test(base) ||
    /.*\.(test|spec)\.(ts|tsx|js|jsx)$/.test(base)
  );
}

function collect() {
  const files = [...walk(join(ROOT, 'backend')), ...walk(join(ROOT, 'src')), ...walk(join(ROOT, 'DesignerUX'))];
  const tests = files.filter(isTestFile);
  const areas = new Map();
  for (const file of tests) {
    const area = groupByArea(file);
    if (!areas.has(area)) areas.set(area, []);
    areas.get(area).push({ file: rel(file), count: countTests(file) });
  }
  return areas;
}

function render(areas) {
  const totalFiles = [...areas.values()].reduce((n, v) => n + v.length, 0);
  const totalCases = [...areas.values()].reduce((n, v) => n + v.reduce((m, t) => m + t.count, 0), 0);

  const lines = [
    '# Test Index',
    '',
    '<!-- GENERATED FILE — do not edit by hand. Run:',
    '     node scripts/generate-test-index.mjs -->',
    '',
    `**${totalFiles} test files, ~${totalCases} test cases across ${areas.size} areas.**`,
    '',
    'Test counts are regex-derived and approximate; treat them as a size hint,',
    'not a coverage claim.',
    '',
    '## Canonical Commands',
    '',
    '```bash',
    'npm run test:frontend      # vitest run',
    'npm run test:backend       # pytest tests/ -q',
    'npm run test:backend:serial # pytest -n 0 (use when a test needs real threading)',
    'npm run test:full          # both stacks',
    '```',
    '',
    '## Areas',
    '',
    '| Area | Files | Cases |',
    '| --- | --- | --- |',
  ];

  const sorted = [...areas.entries()].sort((a, b) => {
    const ca = b[1].reduce((m, t) => m + t.count, 0) - a[1].reduce((m, t) => m + t.count, 0);
    return ca !== 0 ? ca : a[0].localeCompare(b[0]);
  });

  for (const [area, tests] of sorted) {
    const cases = tests.reduce((m, t) => m + t.count, 0);
    lines.push(`| \`${area}\` | ${tests.length} | ${cases} |`);
  }

  for (const [area, tests] of sorted) {
    lines.push('', `## ${area}`, '');
    for (const t of tests.sort((a, b) => a.file.localeCompare(b.file))) {
      lines.push(`- \`${t.file}\`${t.count ? ` — ${t.count}` : ''}`);
    }
  }

  lines.push('');
  return lines.join('\n');
}

const output = render(collect());

if (STDOUT) {
  console.log(output);
} else if (CHECK) {
  const current = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf8') : '';
  if (current !== output) {
    console.error('docs/TESTS.md is out of date. Run: node scripts/generate-test-index.mjs');
    process.exit(1);
  }
  console.log('docs/TESTS.md is up to date.');
} else {
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, output, 'utf8');
  console.log(`wrote docs/TESTS.md (${output.split('\n').length} lines)`);
}