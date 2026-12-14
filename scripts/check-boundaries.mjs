#!/usr/bin/env node
/**
 * Architecture boundary check (architecture.md §3).
 * Scans import specifiers in each module and fails if a module imports something it must not.
 * Usage: node scripts/check-boundaries.mjs
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Each rule: directories to scan and the allowed bare (non-relative) import prefixes. */
const RULES = [
  {
    name: '@tactical/shared',
    dirs: ['packages/shared/src'],
    allow: ['zod'],
  },
  {
    name: '@tactical/shared (tests)',
    dirs: ['packages/shared/test'],
    allow: ['vitest', '@tactical/shared'],
  },
  {
    name: '@tactical/game-logic',
    dirs: ['packages/game-logic/src'],
    allow: ['@tactical/shared'],
  },
  {
    name: '@tactical/game-logic (tests)',
    dirs: ['packages/game-logic/test'],
    allow: ['vitest', '@tactical/shared'],
  },
  {
    name: '@tactical/game-physics',
    dirs: ['packages/game-physics/src'],
    allow: ['@tactical/shared', '@dimforge/rapier3d-compat'],
  },
  {
    name: '@tactical/game-physics (tests)',
    dirs: ['packages/game-physics/test'],
    allow: ['vitest', '@tactical/shared'],
  },
  {
    // React-independent game core inside the web app (TASK 002: controller independent of React UI).
    name: 'apps/web game core (runtime, input)',
    dirs: ['apps/web/src/game/runtime', 'apps/web/src/game/input'],
    allow: ['@tactical/shared', '@tactical/game-logic', '@tactical/game-physics', 'vitest'],
    // '@/…' aliases are checked too: the core may only use other core folders (no stores/components).
    aliasAllow: ['@/game/runtime', '@/game/input'],
  },
  {
    name: 'apps/web',
    dirs: ['apps/web/src'],
    deny: ['@tactical/game-server', 'apps/game-server', 'node:', 'fs', 'child_process'],
  },
];

const SOURCE_EXT = /\.(ts|tsx|mts|cts|js|mjs|jsx)$/;
const IMPORT_RE =
  /(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)/g;

const walk = (dir) => {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const full = join(dir, entry);
    if (entry === 'node_modules' || entry.startsWith('.')) return [];
    return statSync(full).isDirectory() ? walk(full) : SOURCE_EXT.test(entry) ? [full] : [];
  });
};

const matches = (spec, prefix) => spec === prefix || spec.startsWith(`${prefix}/`) || (prefix.endsWith(':') && spec.startsWith(prefix));

const violations = [];
let filesChecked = 0;

for (const rule of RULES) {
  for (const dir of rule.dirs) {
    for (const file of walk(join(root, dir))) {
      filesChecked++;
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(IMPORT_RE)) {
        const spec = match[1] ?? match[2] ?? match[3];
        if (!spec || spec.startsWith('.')) continue;
        if (spec.startsWith('@/')) {
          if (rule.aliasAllow && !rule.aliasAllow.some((prefix) => matches(spec, prefix))) {
            violations.push(`${relative(root, file)}: "${spec}" is not allowed in ${rule.name}`);
          }
          continue;
        }
        if (rule.allow && !rule.allow.some((prefix) => matches(spec, prefix))) {
          violations.push(`${relative(root, file)}: "${spec}" is not allowed in ${rule.name}`);
        }
        if (rule.deny && rule.deny.some((prefix) => matches(spec, prefix))) {
          violations.push(`${relative(root, file)}: "${spec}" is forbidden in ${rule.name}`);
        }
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`Boundary check failed (${violations.length} violation(s)):`);
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log(`Boundary check passed: ${filesChecked} files, ${RULES.length} rules.`);
