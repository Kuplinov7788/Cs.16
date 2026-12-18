#!/usr/bin/env node
/**
 * Architecture boundary check (architecture.md §3).
 * Scans import specifiers in each module and fails if a module imports something it must not.
 * Usage: node scripts/check-boundaries.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Each rule: directories to scan, the allowed bare (non-relative) import prefixes, and `relativeRoots`:
 * relative imports ('./', '../') must resolve inside one of these directories (BR-009).
 * `explicitTsImports`: relative imports must name an existing `.ts` file (no extensionless or directory
 * imports), because the packages run unbundled in plain Node (BR-008, D-031).
 */
const RULES = [
  {
    name: '@tactical/shared',
    explicitTsImports: true,
    dirs: ['packages/shared/src'],
    allow: ['zod'],
    relativeRoots: ['packages/shared'],
  },
  {
    name: '@tactical/shared (tests)',
    explicitTsImports: true,
    dirs: ['packages/shared/test'],
    allow: ['vitest', '@tactical/shared'],
    relativeRoots: ['packages/shared'],
  },
  {
    name: '@tactical/game-logic',
    explicitTsImports: true,
    dirs: ['packages/game-logic/src'],
    allow: ['@tactical/shared'],
    relativeRoots: ['packages/game-logic'],
  },
  {
    name: '@tactical/game-logic (tests)',
    explicitTsImports: true,
    dirs: ['packages/game-logic/test'],
    allow: ['vitest', '@tactical/shared'],
    relativeRoots: ['packages/game-logic'],
  },
  {
    name: '@tactical/game-physics',
    explicitTsImports: true,
    dirs: ['packages/game-physics/src'],
    allow: ['@tactical/shared', '@dimforge/rapier3d-compat'],
    relativeRoots: ['packages/game-physics'],
  },
  {
    name: '@tactical/game-physics (tests)',
    explicitTsImports: true,
    dirs: ['packages/game-physics/test'],
    allow: ['vitest', '@tactical/shared'],
    relativeRoots: ['packages/game-physics'],
  },
  {
    // React-independent game core inside the web app (TASK 002: controller independent of React UI).
    name: 'apps/web game core (runtime, input, audio)',
    // Audio (TASK 016): Web Audio is a browser API, not React/three — the engine stays outside the React tree too.
    dirs: ['apps/web/src/game/runtime', 'apps/web/src/game/input', 'apps/web/src/game/audio'],
    allow: ['@tactical/shared', '@tactical/game-logic', '@tactical/game-physics', 'vitest'],
    // '@/…' aliases are checked too: the core may only use other core folders (no stores/components).
    aliasAllow: ['@/game/runtime', '@/game/input', '@/game/audio'],
    relativeRoots: ['apps/web/src/game/runtime', 'apps/web/src/game/input', 'apps/web/src/game/audio'],
  },
  {
    name: 'apps/web',
    dirs: ['apps/web/src'],
    // Browser code: Node types come in through Next's own global.d.ts anyway, so Node modules are
    // blocked here instead (BR-016).
    deny: ['@tactical/game-server', 'apps/game-server', 'node:', 'fs', 'child_process', 'path', 'os', 'crypto', 'worker_threads'],
    relativeRoots: ['apps/web/src'],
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
        if (!spec) continue;
        if (spec.startsWith('.')) {
          const target = resolve(dirname(file), spec);
          const inside = (rule.relativeRoots ?? []).some((r) => {
            const rootDir = join(root, r);
            return target === rootDir || target.startsWith(rootDir + sep);
          });
          if (!inside) violations.push(`${relative(root, file)}: "${spec}" leaves ${rule.relativeRoots?.join(', ') ?? 'its module'} (${rule.name})`);
          if (rule.explicitTsImports && !(spec.endsWith('.ts') && existsSync(target) && statSync(target).isFile())) {
            violations.push(`${relative(root, file)}: "${spec}" must name an existing .ts file (plain Node, D-031)`);
          }
          continue;
        }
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
