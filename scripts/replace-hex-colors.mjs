#!/usr/bin/env node
import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs';
import { join, extname } from 'path';

const HEX_TO_TOKEN = {
  '#0F1117': 'base', '#161B22': 'surface', '#1E2530': 'elevated',
  '#374151': 'hover', '#2D3748': 'borderColor',
  '#F0F4F8': 'text-primary', '#94A3B8': 'text-secondary',
  '#64748B': 'text-muted', '#4A5568': 'text-disabled',
  '#3B82F6': 'accentColor', '#2563EB': 'accent-hover',
  '#10B981': 'success', '#F59E0B': 'warning', '#EF4444': 'error',
  '#8B5CF6': 'agent', '#334155': 'scrollbar-thumb',
  '#475569': 'scrollbar-thumb-hover',

  '#30363D': 'borderColor', '#0D1117': 'base', '#21262D': 'elevated',
  '#2a3440': 'elevated', '#11161d': 'base', '#111827': 'base',
  '#0F172A': 'base', '#1A1D27': 'surface', '#1E293B': 'elevated',
  '#1a1d23': 'surface', '#1b1e26': 'surface', '#1c2128': 'surface',
  '#1F242F': 'elevated', '#233042': 'elevated', '#232832': 'elevated',
  '#242936': 'elevated', '#2D323E': 'elevated', '#2D333B': 'elevated',

  '#CBD5E1': 'text-primary', '#E2E8F0': 'text-primary',
  '#E5E7EB': 'text-primary', '#D1D5DB': 'text-muted',
  '#9CA3AF': 'text-muted', '#4B5563': 'text-disabled',
  '#484F58': 'text-disabled', '#6B7280': 'text-disabled',
  '#475569': 'text-disabled', '#60A5FA': 'accentColor',
  '#93C5FD': 'accentColor', '#3b82f6': 'accentColor',
  '#1E2A38': 'elevated', '#1E2A3A': 'elevated',
  '#84CC16': 'success', '#22C55E': 'success',
  '#A855F7': 'agent', '#7C3AED': 'agent',
  '#06B6D4': 'info', '#0891B2': 'info',
  '#14B8A6': 'info', '#0EA5E9': 'info',
  '#EC4899': 'error', '#F97316': 'warning',
  '#FBBF24': 'warning', '#FCD34D': 'warning',
  '#EAB308': 'warning', '#D97706': 'warning',
  '#B45309': 'warning', '#A16207': 'warning',
  '#6B7280': 'text-disabled', '#4B5563': 'text-disabled',
  '#0a0e17': 'base', '#0A0E17': 'base',
  '#1A1130': 'elevated', '#1A0A0A': 'elevated',
  '#1B2921': 'surface', '#2D1B4E': 'elevated',
  '#1E1C1A': 'surface',
};

const ALL_HEX = new Set(Object.keys(HEX_TO_TOKEN));
for (const h of Object.keys(HEX_TO_TOKEN)) {
  ALL_HEX.add(h.toUpperCase());
  ALL_HEX.add(h.toLowerCase());
}

const TAILWIND_PREFIXES = [
  'bg', 'text', 'border', 'from', 'via', 'to', 'ring', 'outline',
  'divide', 'placeholder', 'shadow', 'caret', 'accent', 'fill', 'stroke',
  'decoration',
];

const TAILWIND_RE = new RegExp(
  `(${TAILWIND_PREFIXES.join('|')})-\\[(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})(?:/[0-9]+)?\\]`,
  'g'
);

function replaceTailwind(line) {
  return line.replace(TAILWIND_RE, (match, prefix, hex) => {
    const token = HEX_TO_TOKEN[hex] || HEX_TO_TOKEN[hex.toUpperCase()] || HEX_TO_TOKEN[hex.toLowerCase()];
    if (!token) return match;
    return `${prefix}-${token}`;
  });
}

const HEX_STRING_RE = /(['"])#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\1/g;

function replaceInlineHex(line) {
  return line.replace(HEX_STRING_RE, (match, quote, hex) => {
    const token = HEX_TO_TOKEN['#' + hex] || HEX_TO_TOKEN['#' + hex.toUpperCase()] || HEX_TO_TOKEN['#' + hex.toLowerCase()];
    if (!token) return match;
    return `${quote}var(--color-${token})${quote}`;
  });
}

function collectFiles(dir, ignoreDirs = ['node_modules', 'themes']) {
  const results = [];
  try {
    const entries = readdirSync(dir);
    for (const entry of entries) {
      if (ignoreDirs.includes(entry)) continue;
      const full = join(dir, entry);
      const stat = statSync(full);
      if (stat.isDirectory()) {
        results.push(...collectFiles(full, ignoreDirs));
      } else if (extname(full) === '.ts' || extname(full) === '.tsx') {
        if (!full.endsWith('.d.ts') && !full.endsWith('.test.ts') && !full.endsWith('.test.tsx') && !full.includes('tokens')) {
          results.push(full);
        }
      }
    }
  } catch { /* skip */ }
  return results;
}

const root = join(process.cwd(), 'src/renderer');
const files = collectFiles(root);

let totalChanges = 0;
let totalFiles = 0;

for (const file of files) {
  const original = readFileSync(file, 'utf-8');
  let content = original;

  content = replaceTailwind(content);
  content = replaceInlineHex(content);

  if (content !== original) {
    writeFileSync(file, content, 'utf-8');
    const changes = content.split('\n').filter((l, i) => l !== original.split('\n')[i]).length;
    totalChanges += changes;
    totalFiles++;
    console.log(`  ${file.replace(root, '').replace(/^\//, '')}`);
  }
}

console.log(`\nDone: ${totalFiles} files modified, ${totalChanges} replacements.`);