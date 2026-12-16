// node --test: the CLAUDE.md law barrier (D-036). Runs in `npm run test:hooks` (part of `verify`).
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { LAW_FILES, countLines, covers, runHook } from './doc-law.mjs';

/** @type {{ root: string, stateDir: string }} */
let env;
const SID = 'session-1';

beforeEach(() => {
  const base = mkdtempSync(path.join(tmpdir(), 'doc-law-test-'));
  env = { root: path.join(base, 'repo'), stateDir: path.join(base, 'state') };
  execFileSync('mkdir', ['-p', env.root]);
  for (const name of LAW_FILES) writeFileSync(path.join(env.root, name), 'a\nb\nc\nd\n');
});
afterEach(() => rmSync(path.dirname(env.root), { recursive: true, force: true }));

const read = (/** @type {string} */ name, extra = {}, response = undefined) =>
  runHook(
    'read',
    { session_id: SID, tool_name: 'Read', tool_input: { file_path: path.join(env.root, name), ...extra }, tool_response: response },
    env,
  );
/** @param {string} [tool] @param {Record<string, unknown>} [toolInput] */
const guard = (tool = 'Bash', toolInput = { command: 'ls' }) =>
  runHook('guard', { session_id: SID, tool_name: tool, tool_input: toolInput }, env);
const readAll = () => LAW_FILES.forEach((name) => read(name));

test('helpers', () => {
  assert.equal(countLines(''), 0);
  assert.equal(countLines('a\nb\n'), 2);
  assert.equal(countLines('a\nb'), 2);
  assert.equal(covers([[1, 2], [3, 4]], 4), true);
  assert.equal(covers([[3, 4], [1, 2]], 4), true);
  assert.equal(covers([[1, 2], [4, 4]], 4), false);
  assert.equal(covers([], 0), true);
});

test('start puts the law into context and the guard blocks until every document is read', () => {
  const start = runHook('start', { session_id: SID, source: 'compact' }, env);
  const out = JSON.parse(start.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
  assert.match(out.hookSpecificOutput.additionalContext, /compact/);
  assert.match(out.hookSpecificOutput.additionalContext, /12 ta fayl/);

  const blocked = guard();
  assert.equal(blocked.code, 2);
  assert.match(blocked.stderr, /CLAUDE\.md, MASTER_PROMPT\.md/);

  LAW_FILES.slice(0, -1).forEach((name) => read(name));
  const one = guard('Edit', { file_path: path.join(env.root, 'task.md') });
  assert.equal(one.code, 2);
  assert.match(one.stderr, /hali oxirigacha o'qilmagan: AGY\.md\./);

  read('AGY.md');
  assert.equal(guard().code, 0);
  assert.equal(guard('Write', { file_path: path.join(env.root, 'x.md') }).code, 0);
});

test('a compaction forgets what was read', () => {
  readAll();
  assert.equal(guard().code, 0);
  runHook('start', { session_id: SID, source: 'compact' }, env);
  assert.equal(guard().code, 2);
});

test('a partial read does not count; chunks that reach the end do', () => {
  readAll();
  runHook('start', { session_id: SID, source: 'compact' }, env);
  LAW_FILES.filter((n) => n !== 'qlindi.md').forEach((name) => read(name));
  read('qlindi.md', { limit: 2 });
  assert.match(guard().stderr, /qlindi\.md/);
  read('qlindi.md', { offset: 4, limit: 10 });
  assert.match(guard().stderr, /qlindi\.md/, 'line 3 is still unread');
  read('qlindi.md', { offset: 3, limit: 1 });
  assert.equal(guard().code, 0);
});

test('the tool response wins over the request (a first page is not the whole file)', () => {
  LAW_FILES.forEach((name) =>
    read(name, {}, { type: 'text', file: { startLine: 1, numLines: 2, totalLines: 4 } }),
  );
  assert.equal(guard().code, 2);
  LAW_FILES.forEach((name) => read(name, {}, { type: 'text', file: { startLine: 3, numLines: 2, totalLines: 4 } }));
  assert.equal(guard().code, 0);
});

test('a document that grows after it was read stays read', () => {
  readAll();
  appendFileSync(path.join(env.root, 'qlindi.md'), 'e\nf\n');
  assert.equal(guard().code, 0);
});

test('other files, other tools and other sessions', () => {
  runHook('read', { session_id: SID, tool_name: 'Read', tool_input: { file_path: path.join(env.root, 'README.md') } }, env);
  runHook('read', { session_id: SID, tool_name: 'Read', tool_input: { file_path: path.join(env.root, 'sub', 'task.md') } }, env);
  assert.equal(guard().code, 2);
  assert.equal(guard('Read', { file_path: path.join(env.root, 'task.md') }).code, 0, 'reading is never blocked');
  assert.equal(guard('Grep', { pattern: 'x' }).code, 0);
  readAll();
  assert.equal(runHook('guard', { session_id: 'other', tool_name: 'Bash', tool_input: { command: 'ls' } }, env).code, 2);
});

test('the barrier itself can always be fixed, and it fails open', () => {
  assert.equal(guard('Edit', { file_path: path.join(env.root, 'scripts/hooks/doc-law.mjs') }).code, 0);
  assert.equal(guard('Write', { file_path: path.join(env.root, '.claude/settings.json') }).code, 0);
  assert.equal(guard('Bash', { command: 'vim .claude/settings.json' }).code, 2, 'not through Bash');
  assert.equal(runHook('guard', { tool_name: 'Bash', tool_input: { command: 'ls' } }, env).code, 0, 'no session id');
});

test('the command line: stdin JSON in, exit code out', () => {
  const script = fileURLToPath(new URL('./doc-law.mjs', import.meta.url));
  const sid = `cli-${process.pid}-${Date.now()}`;
  const start = spawnSync('node', [script, 'start'], { input: JSON.stringify({ session_id: sid, source: 'startup' }) });
  assert.equal(start.status, 0);
  assert.match(String(start.stdout), /additionalContext/);
  const blocked = spawnSync('node', [script, 'guard'], {
    input: JSON.stringify({ session_id: sid, tool_name: 'Bash', tool_input: { command: 'ls' } }),
  });
  assert.equal(blocked.status, 2);
  assert.match(String(blocked.stderr), /QONUN/);
  assert.equal(spawnSync('node', [script, 'guard'], { input: 'not json' }).status, 0, 'broken input fails open');
  rmSync(path.join(tmpdir(), 'claude-doc-law', `${sid}.log`), { force: true });
});

test('parallel Read calls run their hooks at the same time: no read is lost', async () => {
  // Claude Code runs the PostToolUse hooks of parallel Read calls concurrently. A read-modify-write state file lost
  // 1-2 of 12 reads in every trial (S-006), and the guard then blocked a session that had read everything.
  const script = fileURLToPath(new URL('./doc-law.mjs', import.meta.url));
  const root = path.resolve(path.dirname(script), '..', '..');
  const run = (/** @type {string} */ mode, /** @type {object} */ input) =>
    new Promise((resolve) => {
      const child = spawn('node', [script, mode]);
      child.on('exit', (code) => resolve(code));
      child.stdin.end(JSON.stringify(input));
    });
  for (let trial = 0; trial < 3; trial++) {
    const sid = `parallel-${process.pid}-${Date.now()}-${trial}`;
    await run('start', { session_id: sid });
    await Promise.all(
      LAW_FILES.map((name) =>
        run('read', { session_id: sid, tool_name: 'Read', tool_input: { file_path: path.join(root, name) } }),
      ),
    );
    const code = await run('guard', { session_id: sid, tool_name: 'Bash', tool_input: { command: 'ls' } });
    rmSync(path.join(tmpdir(), 'claude-doc-law', `${sid}.json`), { force: true });
    rmSync(path.join(tmpdir(), 'claude-doc-law', `${sid}.log`), { force: true });
    assert.equal(code, 0, `trial ${trial}: a parallel read was lost`);
  }
});

test('a session that started on the first state format keeps its reads; the next start drops them', () => {
  execFileSync('mkdir', ['-p', env.stateDir]);
  writeFileSync(path.join(env.stateDir, `${SID}.json`), JSON.stringify({ done: LAW_FILES, ranges: {} }));
  assert.equal(guard().code, 0);
  runHook('start', { session_id: SID, source: 'compact' }, env);
  assert.equal(guard().code, 2);
});
