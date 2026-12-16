#!/usr/bin/env node
// The CLAUDE.md "QONUN" as a code barrier (D-036, AIOS D128): every Claude Code session, and again after every
// compaction, reads the 12 root documents to the end before running a command or editing a file. Writing the rule
// down twice did not stop it from being skipped after a compaction, so Claude Code hooks enforce it
// (`.claude/settings.json`):
//   start — SessionStart (startup, resume, clear, compact): forget what was read and put the law into context;
//   read  — PostToolUse on Read: remember which law documents were read to their last line (chunks add up);
//   guard — PreToolUse on Bash/Edit/Write/NotebookEdit: exit 2 (block) while a document is still unread.
// Any failure lets the tool run (exit 0): a broken barrier must not lock the session out. Editing this file or the
// hook settings is always allowed, so the barrier can be fixed from inside a blocked session.
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The reading order from CLAUDE.md. */
export const LAW_FILES = [
  'CLAUDE.md',
  'MASTER_PROMPT.md',
  'AI_MEMORY.md',
  'next-session.md',
  'task.md',
  'qlindi.md',
  'architecture.md',
  'decisions.md',
  'bug-report.md',
  'changelog.md',
  'AGENTS.md',
  'AGY.md',
];

/** Files that may always be edited: the barrier itself. */
const FIX_PATHS = ['.claude/settings.json', '.claude/settings.local.json', 'scripts/hooks/doc-law.mjs'];
const GUARDED_TOOLS = ['Bash', 'Edit', 'Write', 'NotebookEdit'];

const SCRIPT = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(SCRIPT), '..', '..');
const DEFAULT_STATE_DIR = path.join(tmpdir(), 'claude-doc-law');

/**
 * @typedef {{ done: string[], ranges: Record<string, number[][]> }} LawState
 * @typedef {{ root: string, stateDir: string }} LawEnv
 * @typedef {{ code: number, stdout: string, stderr: string }} LawResult
 */

/** @returns {LawState} */
const freshState = () => ({ done: [], ranges: {} });

/** @param {string} text */
export const countLines = (text) => {
  if (text === '') return 0;
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines.length;
};

/**
 * The law document a path names, or null.
 * @param {string} root
 * @param {unknown} filePath
 */
export const lawFileName = (root, filePath) => {
  if (typeof filePath !== 'string' || filePath === '') return null;
  const resolved = path.resolve(root, filePath);
  return LAW_FILES.find((name) => path.join(root, name) === resolved) ?? null;
};

/**
 * Lines [start, end] that one Read returned, and the file's length. Prefers what the tool reported; falls back to the
 * requested offset/limit and the file on disk.
 * @param {Record<string, any>} input tool_input
 * @param {any} response tool_response
 * @param {number} diskLines
 */
export const readInterval = (input, response, diskLines) => {
  const file = response && typeof response === 'object' ? response.file : undefined;
  if (file && Number.isInteger(file.startLine) && Number.isInteger(file.numLines)) {
    const start = Math.max(1, file.startLine);
    const total = Number.isInteger(file.totalLines) ? file.totalLines : diskLines;
    return { start, end: start + file.numLines - 1, total };
  }
  const offset = Number(input.offset) > 0 ? Number(input.offset) : 1;
  const limit = Number(input.limit) > 0 ? Number(input.limit) : Number.POSITIVE_INFINITY;
  return { start: offset, end: offset + limit - 1, total: diskLines };
};

/**
 * Whether the ranges together cover lines 1…total.
 * @param {number[][]} ranges
 * @param {number} total
 */
export const covers = (ranges, total) => {
  let next = 1;
  for (const [start, end] of [...ranges].sort((a, b) => a[0] - b[0])) {
    if (start > next) break;
    next = Math.max(next, end + 1);
  }
  return next > total;
};

// The state is an append-only log, one line per Read: Claude Code runs the hooks of parallel Read calls at the same
// time, and a read-modify-write state file lost reads (S-006: 1-2 of 12 in every trial). O_APPEND writes of one short
// line do not interleave, and the guard replays the log in order.
const stateBase = (/** @type {LawEnv} */ env, /** @type {unknown} */ sessionId) =>
  path.join(env.stateDir, String(sessionId).replace(/[^\w.-]/g, '_'));
const logPath = (/** @type {LawEnv} */ env, /** @type {unknown} */ sessionId) => `${stateBase(env, sessionId)}.log`;
/** The first format (a JSON `done` list): still honoured for a session that started before the log; `start` removes it. */
const legacyPath = (/** @type {LawEnv} */ env, /** @type {unknown} */ sessionId) => `${stateBase(env, sessionId)}.json`;

/**
 * Which documents a log says were read to the end: entries are replayed in order, a document counts once its read
 * ranges cover the length it had at that read, and it stays read when it grows later.
 * @param {string} log
 * @returns {LawState}
 */
export const replayLog = (log) => {
  const state = freshState();
  for (const line of log.split('\n')) {
    /** @type {{ name?: unknown, start?: unknown, end?: unknown, total?: unknown }} */
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const { name, start, end, total } = entry;
    if (typeof name !== 'string' || typeof start !== 'number' || typeof total !== 'number') continue;
    if (state.done.includes(name)) continue;
    const ranges = [...(state.ranges[name] ?? []), [start, typeof end === 'number' ? end : Number.POSITIVE_INFINITY]];
    state.ranges[name] = ranges;
    if (covers(ranges, total)) {
      state.done.push(name);
      delete state.ranges[name];
    }
  }
  return state;
};

/** @returns {LawState} */
const loadState = (/** @type {LawEnv} */ env, /** @type {unknown} */ sessionId) => {
  let state = freshState();
  try {
    state = replayLog(readFileSync(logPath(env, sessionId), 'utf8'));
  } catch {
    // no log yet
  }
  try {
    const legacy = JSON.parse(readFileSync(legacyPath(env, sessionId), 'utf8'));
    for (const name of Array.isArray(legacy.done) ? legacy.done : []) {
      if (LAW_FILES.includes(name) && !state.done.includes(name)) state.done.push(name);
    }
  } catch {
    // no legacy state
  }
  return state;
};

/** @param {LawState} state */
export const missingFiles = (state) => LAW_FILES.filter((name) => !state.done.includes(name));

/** @type {LawResult} */
const PASS = { code: 0, stdout: '', stderr: '' };

const orderText = () => LAW_FILES.map((name, i) => `${i + 1}. ${name}`).join(', ');

/**
 * One hook call.
 * @param {string} mode start | read | guard
 * @param {Record<string, any>} input the hook's stdin JSON
 * @param {LawEnv} env
 * @returns {LawResult}
 */
export const runHook = (mode, input, env) => {
  const sessionId = input.session_id;
  if (typeof sessionId !== 'string' || sessionId === '') return PASS;

  if (mode === 'start') {
    mkdirSync(env.stateDir, { recursive: true });
    writeFileSync(logPath(env, sessionId), '');
    rmSync(legacyPath(env, sessionId), { force: true });
    const context =
      `QONUN (CLAUDE.md, D-036): sessiya boshlandi (${input.source ?? 'startup'}). Birorta kod yoki buyruqdan oldin ` +
      `quyidagilarni shu tartibda, Read bilan oxirigacha o'qing: ${orderText()}. Birinchi javobda ` +
      `"O'qildi: CLAUDE.md, MASTER_PROMPT.md, … (${LAW_FILES.length} ta fayl)" qatori bo'lsin. Kontekst xulosasidagi ` +
      `"davom et" bundan ozod qilmaydi. Bash/Edit/Write hammasi o'qilmaguncha hook bilan bloklanadi.`;
    return {
      code: 0,
      stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } }),
      stderr: '',
    };
  }

  if (mode === 'read') {
    if (input.tool_name !== 'Read') return PASS;
    const toolInput = input.tool_input ?? {};
    const name = lawFileName(env.root, toolInput.file_path);
    if (!name) return PASS;
    let diskLines = 0;
    try {
      diskLines = countLines(readFileSync(path.join(env.root, name), 'utf8'));
    } catch {
      return PASS;
    }
    const { start, end, total } = readInterval(toolInput, input.tool_response, diskLines);
    // JSON has no Infinity: an open end is written as null and replayed as "to the end".
    const entry = { name, start, end: Number.isFinite(end) ? end : null, total };
    mkdirSync(env.stateDir, { recursive: true });
    appendFileSync(logPath(env, sessionId), `${JSON.stringify(entry)}\n`);
    return PASS;
  }

  if (mode === 'guard') {
    const tool = input.tool_name;
    if (!GUARDED_TOOLS.includes(tool)) return PASS;
    if (tool !== 'Bash') {
      const toolInput = input.tool_input ?? {};
      const target = toolInput.file_path ?? toolInput.notebook_path;
      if (typeof target === 'string' && FIX_PATHS.some((p) => path.resolve(env.root, target) === path.join(env.root, p))) {
        return PASS;
      }
    }
    const missing = missingFiles(loadState(env, sessionId));
    if (missing.length === 0) return PASS;
    return {
      code: 2,
      stdout: '',
      stderr:
        `QONUN (CLAUDE.md, D-036): ${tool} bloklandi — bu sessiyada (yoki kontekst siqilgandan keyin) hali oxirigacha ` +
        `o'qilmagan: ${missing.join(', ')}. Avval ularni Read bilan to'liq o'qing (katta fayl — bo'laklab, oxirigacha). ` +
        `Tartib: ${orderText()}.`,
    };
  }

  return PASS;
};

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === SCRIPT;
if (isMain) {
  let result = PASS;
  try {
    const raw = readFileSync(0, 'utf8');
    result = runHook(process.argv[2] ?? '', raw.trim() === '' ? {} : JSON.parse(raw), {
      root: DEFAULT_ROOT,
      stateDir: DEFAULT_STATE_DIR,
    });
  } catch {
    result = PASS;
  }
  if (result.stdout) process.stdout.write(`${result.stdout}\n`);
  if (result.stderr) process.stderr.write(`${result.stderr}\n`);
  process.exit(result.code);
}
