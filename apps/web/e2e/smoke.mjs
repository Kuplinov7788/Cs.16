#!/usr/bin/env node
/**
 * Browser smoke test (D-014): starts `next start` on the production build, drives the game in the
 * system Google Chrome (headless, via playwright-core — no browser download) and checks real behaviour
 * through the read-only `?debug=1` hook. Screenshots go to <repo>/artifacts/e2e (git-ignored).
 *
 * Usage: npm run build && npm run test:e2e
 * Env: E2E_PORT (default 3107), E2E_HEADED=1 to watch the run,
 *      E2E_MODE=dev to test `next dev` instead (React StrictMode double mount, no build needed).
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const appDir = fileURLToPath(new URL('..', import.meta.url));
const artifactsDir = join(appDir, '..', '..', 'artifacts', 'e2e');
const PORT = Number(process.env.E2E_PORT ?? 3107);
const BASE = `http://127.0.0.1:${PORT}`;
const MODE = process.env.E2E_MODE === 'dev' ? 'dev' : 'start';

// Map layout facts the test relies on (Training Yard). Game configuration (speeds, eye heights, weapons,
// timings) is read from the running game through the debug hook instead of being copied here (BR-024).
const SOUTH_WALL_INNER_Z = 24;
const TARGET_AHEAD = 'target-mid'; // armor 100 + helmet (D-029)
const TARGET_AHEAD_NAME = "O'rta nishon";
/** A route point is passed within this distance (m) of it. */
const WAYPOINT_RADIUS = 0.8;
/**
 * Walking route from the spawn to bombsite A (TASK 011): round the west side of the crates and the cover wall,
 * then straight north to the site (its centre comes from the debug config).
 */
const BOMBSITE_ROUTE = [
  { x: -2.5, z: 4 },
  { x: -7, z: -3 },
];
/**
 * Sarob (TASK 014, D-039): from the attackers' spawn east along the market street, then north through the
 * caravanserai gate (`SAROB_LANDMARKS.marketRoute`); site B's centre comes from the debug config.
 */
const SAROB_MARKET_ROUTE = [
  { x: 24, z: 31 },
  { x: 24, z: 20 },
];
/**
 * Sohil (TASK 015): from the attackers' spawn up the mid street, across the plaza, then north through the east alley
 * into the harbour (`SOHIL_LANDMARKS.midToARoute`); site A's centre comes from the debug config.
 */
const SOHIL_MID_A_ROUTE = [
  { x: 2, z: 26 },
  { x: 2, z: -6 },
  { x: 18, z: -6 },
  { x: 18, z: -20 },
];
/**
 * Draw calls per frame at the spawn. TASK 015 merged the static map into one mesh per look: 0.10.0 drew one per box
 * (Training Yard 45, Sarob 89), 0.11.0 about 25–30 on every map. A map's draw calls must not grow with its boxes.
 */
const MAX_DRAW_CALLS_PER_FRAME = 50;

/**
 * Third-party warnings we cannot fix in our code. Every entry must reference bug-report.md.
 * Any other console warning or error fails the run.
 */
const KNOWN_WARNINGS = [
  // BR-004: @react-three/fiber 9.8.2 creates `new THREE.Clock()`; three r183+ deprecates Clock.
  /THREE\.Clock: This module has been deprecated/,
];

if (MODE === 'start' && !existsSync(join(appDir, '.next', 'BUILD_ID'))) {
  console.error('No production build found. Run `npm run build` first.');
  process.exit(1);
}
mkdirSync(artifactsDir, { recursive: true });

const results = [];
const check = (name, ok, details = '') => {
  results.push({ name, ok: Boolean(ok), details });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${details ? `  — ${details}` : ''}`);
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/**
 * UI that reacts to pointer lock changes renders a few frames later (React schedules the update and the
 * main thread is busy with software WebGL), so wait for it instead of reading the DOM immediately.
 */
const becomesVisible = (locator, timeout = 3_000) =>
  locator.waitFor({ state: 'visible', timeout }).then(
    () => true,
    () => false,
  );
const fmt = (n) => (typeof n === 'number' ? n.toFixed(3) : String(n));

const startServer = async () => {
  const nextBin = require.resolve('next/dist/bin/next');
  const server = spawn(process.execPath, [nextBin, MODE, '-p', String(PORT), '-H', '127.0.0.1'], {
    cwd: appDir,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  server.stdout.on('data', (d) => (output += d));
  server.stderr.on('data', (d) => (output += d));
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`next start exited early:\n${output}`);
    try {
      const res = await fetch(BASE);
      if (res.ok) return server;
    } catch {
      /* not up yet */
    }
    await sleep(300);
  }
  server.kill('SIGTERM');
  throw new Error(`next start did not answer within 60 s:\n${output}`);
};

const run = async () => {
  const server = await startServer();
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: process.env.E2E_HEADED !== '1',
    args: ['--enable-unsafe-swiftshader'],
  });
  const consoleErrors = [];
  const knownWarnings = [];
  const failedRequests = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    // Count WebGL draw calls (TASK 014: draw calls per frame on each map, the baseline for TASK 015).
    await context.addInitScript(() => {
      const w = /** @type {Window & { __e2eDraws?: number }} */ (window);
      w.__e2eDraws = 0;
      const proto = WebGL2RenderingContext.prototype;
      for (const name of /** @type {const} */ (['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements'])) {
        const original = proto[name];
        Object.defineProperty(proto, name, {
          configurable: true,
          writable: true,
          value: function countedDraw(...args) {
            w.__e2eDraws += 1;
            return original.apply(this, args);
          },
        });
      }
    });
    const page = await context.newPage();
    /** Average draw calls per rendered frame over one second (the game renders every frame while playing). */
    const drawCallsPerFrame = () =>
      page.evaluate(
        () =>
          new Promise((resolve) => {
            const w = /** @type {Window & { __e2eDraws?: number }} */ (window);
            const start = w.__e2eDraws ?? 0;
            const t0 = performance.now();
            let frames = 0;
            const step = () => {
              frames++;
              if (performance.now() - t0 < 1000) requestAnimationFrame(step);
              else resolve(Math.round(((w.__e2eDraws ?? 0) - start) / frames));
            };
            requestAnimationFrame(step);
          }),
      );
    page.on('console', (msg) => {
      if (msg.type() !== 'error' && msg.type() !== 'warning') return;
      const text = `[${msg.type()}] ${msg.text()}`;
      if (msg.type() === 'warning' && KNOWN_WARNINGS.some((re) => re.test(msg.text()))) knownWarnings.push(text);
      else consoleErrors.push(text);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
    });
    page.on('pageerror', (err) => consoleErrors.push(`[pageerror] ${err.message}`));
    // BR-007: a started game asks before the page is left. Accept, so navigations in this test continue.
    const dialogs = [];
    page.on('dialog', (dialog) => {
      dialogs.push(dialog.type());
      void dialog.accept();
    });

    // ---- Main menu -------------------------------------------------------------------------------
    const home = await page.goto(BASE);
    check('home page responds 200', home?.status() === 200, `status ${home?.status()}`);
    const headers = home?.headers() ?? {};
    check(
      'security headers present',
      headers['x-content-type-options'] === 'nosniff' && headers['x-frame-options'] === 'DENY' && !headers['x-powered-by'],
    );
    const csp = headers['content-security-policy'] ?? '';
    check(
      'CSP and HSTS headers present',
      csp.includes("frame-ancestors 'none'") && csp.includes("'wasm-unsafe-eval'") && Boolean(headers['strict-transport-security']),
      csp.slice(0, 80),
    );
    // BR-015: nonce-based CSP. Every <script> in the page carries this request's nonce, inline scripts
    // without it are not allowed, and the next request gets a new nonce.
    const scriptSrc = csp.split('; ').find((d) => d.startsWith('script-src ')) ?? '';
    const nonce = /'nonce-([^']+)'/.exec(scriptSrc)?.[1] ?? '';
    const html = (await home?.text()) ?? '';
    const scriptTags = html.match(/<script\b[^>]*>/g) ?? [];
    const nonced = scriptTags.filter((tag) => tag.includes(`nonce="${nonce}"`)).length;
    const nextNonce = /'nonce-([^']+)'/.exec((await fetch(BASE)).headers.get('content-security-policy') ?? '')?.[1];
    check(
      "CSP uses a fresh nonce per request, no 'unsafe-inline' scripts; every script carries the nonce",
      nonce.length > 0 &&
        !scriptSrc.includes("'unsafe-inline'") &&
        scriptTags.length > 0 &&
        nonced === scriptTags.length &&
        Boolean(nextNonce) &&
        nextNonce !== nonce,
      `${nonced}/${scriptTags.length} scripts`,
    );
    check('main menu title visible', await page.getByRole('heading', { name: 'TACTICAL FPS' }).isVisible());
    // Map choice (TASK 013, D-038): every map is listed, the default one pressed; both links start the chosen map.
    const trainingChoice = page.getByTestId('map-training');
    check(
      'main menu lists the maps, Training Yard chosen, with its description',
      (await trainingChoice.getAttribute('aria-pressed')) === 'true' &&
        (await trainingChoice.textContent()) === 'Mashq hovlisi' &&
        String(await page.getByTestId('map-hint').textContent()).includes('B'),
      String(await trainingChoice.textContent()),
    );
    const playLink = page.getByRole('link', { name: "Mashg'ulot maydoni" });
    const roundsLink = page.getByRole('link', { name: 'Raundlar' });
    check(
      'menu links start the chosen map: /play?map=training and /play?mode=rounds&map=training',
      (await playLink.getAttribute('href')) === '/play?map=training' && (await roundsLink.getAttribute('href')) === '/play?mode=rounds&map=training',
      `${await playLink.getAttribute('href')} · ${await roundsLink.getAttribute('href')}`,
    );
    await page.screenshot({ path: join(artifactsDir, '01-main-menu.png') });
    // Map 1 (TASK 014): choosing Sarob points both links at it and shows its description.
    const sarobChoice = page.getByTestId('map-sarob');
    await sarobChoice.click();
    const sarobChosen = await page
      .waitForFunction(() => document.querySelector('[data-testid="map-sarob"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 3_000 })
      .then(() => true, () => false);
    check(
      'choosing Sarob in the menu: its description, links /play?map=sarob and /play?mode=rounds&map=sarob',
      sarobChosen &&
        (await sarobChoice.textContent()) === 'Sarob' &&
        (await trainingChoice.getAttribute('aria-pressed')) === 'false' &&
        String(await page.getByTestId('map-hint').textContent()).includes('karvonsaroy') &&
        (await playLink.getAttribute('href')) === '/play?map=sarob' &&
        (await roundsLink.getAttribute('href')) === '/play?mode=rounds&map=sarob',
      `${await playLink.getAttribute('href')} · ${await roundsLink.getAttribute('href')}`,
    );
    await page.screenshot({ path: join(artifactsDir, '22-main-menu-sarob.png') });
    // Map 2 (TASK 015): Sohil, listed after Sarob.
    const sohilChoice = page.getByTestId('map-sohil');
    await sohilChoice.click();
    const sohilChosen = await page
      .waitForFunction(() => document.querySelector('[data-testid="map-sohil"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 3_000 })
      .then(() => true, () => false);
    check(
      'choosing Sohil in the menu: its description, links /play?map=sohil and /play?mode=rounds&map=sohil',
      sohilChosen &&
        (await sohilChoice.textContent()) === 'Sohil' &&
        (await sarobChoice.getAttribute('aria-pressed')) === 'false' &&
        String(await page.getByTestId('map-hint').textContent()).includes('bandargoh') &&
        (await playLink.getAttribute('href')) === '/play?map=sohil' &&
        (await roundsLink.getAttribute('href')) === '/play?mode=rounds&map=sohil',
      `${await playLink.getAttribute('href')} · ${await roundsLink.getAttribute('href')}`,
    );
    await page.screenshot({ path: join(artifactsDir, '25-main-menu-sohil.png') });

    // ---- Game page -------------------------------------------------------------------------------
    await page.goto(`${BASE}/play?debug=1`);
    await page.getByTestId('play-button').waitFor({ state: 'visible', timeout: 30_000 });
    check('game loads (Rapier WASM + map)', true);
    await page.waitForFunction(() => Boolean(window.__TACTICAL_DEBUG__), null, { timeout: 10_000 });
    const cfg = await page.evaluate(() => window.__TACTICAL_DEBUG__.config());
    const [rifleCfg, pistolCfg, knifeCfg] = cfg.loadout;
    const RIFLE = { name: rifleCfg.name, magazine: rifleCfg.magazineSize, reserve: rifleCfg.reserveAmmo, reloadMs: rifleCfg.reloadSeconds * 1000 };
    const PISTOL = { id: pistolCfg.id, name: pistolCfg.name, magazine: pistolCfg.magazineSize };
    const RADIUS = cfg.capsuleRadius;
    const WALK_SPEED = cfg.walkSpeed;
    const RUN_SPEED = cfg.runSpeed;
    const STAND_EYE = cfg.standingEyeHeight;
    const CROUCH_EYE = cfg.crouchingEyeHeight;
    const PITCH_LIMIT = (cfg.pitchLimitDeg * Math.PI) / 180;
    const TARGET_RESPAWN_MS = cfg.targetRespawnSeconds * 1000;
    const KILL_FEED_MS = cfg.killFeedSeconds * 1000;
    check(
      'debug config is exposed (loadout rifle + pistol + knife)',
      rifleCfg?.id === 'lochin_ar7' && pistolCfg?.id === 'qalqon_p9' && knifeCfg?.kind === 'melee' && WALK_SPEED > 0 && TARGET_RESPAWN_MS > 0 && KILL_FEED_MS > 0,
      JSON.stringify(cfg.loadout.map((w) => w.id)),
    );
    // No ?map= is the default map; both sides have spawns, the player starts on the first attackers' spawn (D-038).
    const attackSpawn = cfg.spawns.find((sp) => sp.team === 'attack');
    const startPos = (await page.evaluate(() => window.__TACTICAL_DEBUG__.snapshot())).position;
    check(
      '/play without ?map= plays Training Yard; the player starts on an attackers\' spawn',
      cfg.mapId === 'training' &&
        cfg.spawns.some((sp) => sp.team === 'defense') &&
        attackSpawn !== undefined &&
        Math.hypot(startPos.x - attackSpawn.position.x, startPos.z - attackSpawn.position.z) < 0.05,
      `${cfg.mapId} · ${JSON.stringify(startPos)}`,
    );
    check(
      'the menu names the map',
      String(await page.getByTestId('overlay-map').textContent()).includes('Mashq hovlisi'),
      String(await page.getByTestId('overlay-map').textContent()),
    );
    // R3F sizes the canvas after its first ResizeObserver callback (default canvas size is 300x150).
    await page
      .waitForFunction(() => (document.querySelector('[data-testid="game-canvas"]')?.querySelector('canvas')?.width ?? 0) > 300, null, {
        timeout: 5_000,
      })
      .catch(() => {});
    const webgl = await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid="game-canvas"]')?.querySelector('canvas');
      const gl = canvas?.getContext('webgl2');
      return canvas ? { w: canvas.width, h: canvas.height, webgl2: Boolean(gl) } : null;
    });
    check('WebGL2 canvas fills the viewport', webgl && webgl.webgl2 && webgl.w >= 1280 && webgl.h >= 720, JSON.stringify(webgl));
    await sleep(800);
    await page.screenshot({ path: join(artifactsDir, '02-play-overlay.png') });

    const snap = () => page.evaluate(() => window.__TACTICAL_DEBUG__.snapshot());
    const locked = () => page.evaluate(() => window.__TACTICAL_DEBUG__.pointerLocked());
    // Sound (TASK 016): the e2e browser plays it but cannot listen — the engine's counters say what was played.
    const audio = () => page.evaluate(() => window.__TACTICAL_DEBUG__.audio());
    check('no audio before the first click (browsers allow sound only after a gesture)', (await audio()).state === 'none', (await audio()).state);

    await page.getByTestId('play-button').click();
    await page.waitForFunction(() => window.__TACTICAL_DEBUG__?.pointerLocked(), null, { timeout: 5_000 }).catch(() => {});
    const isLocked = await locked();
    check('pointer lock acquired on click', isLocked);
    if (!isLocked) throw new Error('Pointer lock unavailable in this browser; remaining checks need it.');
    check('HUD visible while playing', await becomesVisible(page.getByTestId('hud')));
    // The crosshair container is 0x0 (centre anchor); its four lines are what is visible.
    check('crosshair visible', await becomesVisible(page.getByTestId('crosshair').locator('span').first()));
    const trainingDraws = await drawCallsPerFrame();
    check(`Training Yard: draw calls per frame at the spawn (< ${MAX_DRAW_CALLS_PER_FRAME}, merged map)`, trainingDraws > 0 && trainingDraws < MAX_DRAW_CALLS_PER_FRAME, String(trainingDraws));

    let s = await snap();
    check('player stands on the ground at spawn', s.grounded && Math.abs(s.position.y) < 0.03, `y=${fmt(s.position.y)}`);
    check('surface detected (sand)', s.surface === 'sand', String(s.surface));

    // Weapons (TASK 006): spawn looks straight at the middle training target.
    const text = (testId) => page.getByTestId(testId).textContent();
    const waitSnap = (predicate, arg, timeout = 3_000) =>
      page
        .waitForFunction(predicate, arg, { timeout })
        .then(() => true)
        .catch(() => false);
    check('the click that locks the pointer does not shoot', s.shotsFired === 0 && s.weapon?.magazine === RIFLE.magazine, `shots ${s.shotsFired}`);
    check(
      'HUD shows the rifle with full ammo',
      (await waitSnap(() => document.querySelector('[data-testid="hud-magazine"]')?.textContent === '30')) &&
        (await text('hud-reserve')) === String(RIFLE.reserve) &&
        (await text('hud-weapon-name'))?.includes(RIFLE.name),
      `${await text('hud-weapon-name')}: ${await text('hud-magazine')} / ${await text('hud-reserve')}`,
    );
    await page.mouse.down();
    await page.mouse.up();
    const hitAhead = await waitSnap((id) => (window.__TACTICAL_DEBUG__.snapshot().targetHits[id] ?? 0) === 1, TARGET_AHEAD);
    s = await snap();
    check('a click fires one shot and hits the target ahead', hitAhead && s.shotsFired === 1 && s.weapon?.magazine === 29, `shots ${s.shotsFired}, hits ${JSON.stringify(s.targetHits)}`);
    const marker = await waitSnap(() => Number(document.querySelector('[data-testid="hit-marker"]')?.getAttribute('data-seq') ?? 0) >= 1);
    const magazineHud = await waitSnap(() => document.querySelector('[data-testid="hud-magazine"]')?.textContent === '29');
    check('hit marker and HUD ammo react to the shot', marker && magazineHud, `last hit: ${await text('hud-last-hit')}`);
    const shotHeard = await waitSnap(() => (window.__TACTICAL_DEBUG__.audio().byKind.hit ?? 0) >= 1);
    let a = await audio();
    check(
      'the click starts the audio; the shot and the hit on the target are played (synthesised, no sound files)',
      a.state === 'running' && shotHeard && a.byKind.shot === 1 && a.master > 0 && (await snap()).sounds.shot === 1,
      `${a.state} · ${JSON.stringify(a.byKind)} · master ${fmt(a.master)}`,
    );

    // Damage model (TASK 007): eye height is head height; the helmet saves the target from the first headshot.
    s = await snap();
    const firstHit = s.targets[TARGET_AHEAD];
    const headHud = await waitSnap(() => (document.querySelector('[data-testid="hud-last-hit"]')?.textContent ?? '').includes('Bosh'));
    check(
      'the first shot hits the head; the helmet saves the target, armor drops',
      s.lastHitZone === 'head' && firstHit?.alive && firstHit.health > 0 && firstHit.health < 100 && firstHit.armor < 100,
      JSON.stringify(firstHit),
    );
    const targetHud = await waitSnap(
      ([name, hp]) => (document.querySelector('[data-testid="hud-target"]')?.textContent ?? '').includes(`${name} · ${hp} HP`),
      [TARGET_AHEAD_NAME, firstHit?.health],
    );
    const headMarker = (await page.getByTestId('hit-marker').getAttribute('data-kind')) === 'headshot';
    check('HUD shows the zone, the target health/armor and a headshot marker', headHud && targetHud && headMarker, `${await text('hud-last-hit')} | ${await text('hud-target')}`);

    await sleep(300); // recoil recovers before the next shot
    await page.mouse.down();
    await page.mouse.up();
    const killed = await waitSnap((id) => window.__TACTICAL_DEBUG__.snapshot().targets[id]?.alive === false, TARGET_AHEAD);
    const killedAt = Date.now();
    s = await snap();
    check('the second headshot kills the target', killed && s.kills === 1 && s.targets[TARGET_AHEAD]?.health === 0, JSON.stringify(s.targets[TARGET_AHEAD]));
    const feedEntry = page.getByTestId('kill-feed-entry').first();
    const feedShown = await becomesVisible(feedEntry);
    const feedText = feedShown ? ((await feedEntry.textContent()) ?? '') : '';
    check(
      'kill feed: "Siz · weapon · headshot · target"',
      feedShown &&
        feedText.includes('Siz') &&
        feedText.includes(RIFLE.name) &&
        feedText.includes(TARGET_AHEAD_NAME) &&
        (await feedEntry.getAttribute('data-headshot')) === 'true' &&
        (await page.getByTestId('kill-feed-headshot').count()) === 1,
      feedText,
    );
    const killMarker = (await page.getByTestId('hit-marker').getAttribute('data-kind')) === 'kill';
    const downHud = await waitSnap(() => (document.querySelector('[data-testid="hud-target"]')?.textContent ?? '').includes('yiqildi'));
    check('kill marker and HUD "yiqildi"', killMarker && downHud, String(await text('hud-target')));
    await sleep(500); // fall animation (0.35 s)
    await page.screenshot({ path: join(artifactsDir, '07-kill.png') });

    await page.mouse.down();
    let recoilPeak = 0;
    for (let i = 0; i < 5; i++) {
      await sleep(100);
      recoilPeak = Math.max(recoilPeak, (await snap()).recoilPitch);
    }
    await page.mouse.up();
    await sleep(150);
    s = await snap();
    const targetHitsTotal = Object.values(s.targetHits).reduce((a, b) => a + b, 0);
    check('holding fire sprays automatically with recoil', s.shotsFired >= 5 && recoilPeak > 0.01, `shots ${s.shotsFired}, recoil peak ${fmt(recoilPeak)} rad`);
    check('missed bullets leave impacts on the world', s.impacts - targetHitsTotal >= 1, `impacts ${s.impacts}, target hits ${targetHitsTotal}`);
    await page.screenshot({ path: join(artifactsDir, '06-weapons.png') });
    await sleep(800);
    check('recoil recovers after releasing fire', (await snap()).recoilPitch === 0);

    const beforeReload = (await snap()).weapon;
    await page.keyboard.press('KeyR');
    const reloadShown = await waitSnap(() => (document.querySelector('[data-testid="hud-reloading"]')?.textContent ?? '').length > 0);
    const reloaded = await waitSnap((full) => window.__TACTICAL_DEBUG__.snapshot().weapon?.magazine === full, RIFLE.magazine, RIFLE.reloadMs + 1_500);
    s = await snap();
    check(
      'R reloads from the reserve',
      reloadShown && reloaded && s.weapon.reserve === beforeReload.reserve - (RIFLE.magazine - beforeReload.magazine),
      `${beforeReload.magazine}/${beforeReload.reserve} → ${s.weapon.magazine}/${s.weapon.reserve}`,
    );

    await page.keyboard.press('Digit2');
    const pistolDrawn = await waitSnap((id) => window.__TACTICAL_DEBUG__.snapshot().weapon?.id === id, PISTOL.id);
    const pistolHud = await waitSnap((name) => (document.querySelector('[data-testid="hud-weapon-name"]')?.textContent ?? '').includes(name), PISTOL.name);
    check('2 draws the pistol (own magazine, HUD updates)', pistolDrawn && pistolHud && (await snap()).weapon.magazine === PISTOL.magazine);
    await page.keyboard.press('KeyQ');
    check('Q switches back to the rifle', await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().weapon?.id === 'lochin_ar7'));
    const respawned = await waitSnap(
      (id) => {
        const t = window.__TACTICAL_DEBUG__.snapshot().targets[id];
        return t?.alive && t.health === 100 && t.armor === 100;
      },
      TARGET_AHEAD,
      Math.max(500, killedAt + TARGET_RESPAWN_MS + 1_500 - Date.now()),
    );
    const respawnSeconds = (Date.now() - killedAt) / 1000;
    check(`the killed target stands up after ~${cfg.targetRespawnSeconds} s with full health and armor`, respawned && respawnSeconds >= cfg.targetRespawnSeconds - 0.5, `after ${respawnSeconds.toFixed(1)} s`);
    await sleep(900); // rifle deploy time
    s = await snap();

    // W — forward (-Z)
    const z0 = s.position.z;
    await page.keyboard.down('KeyW');
    let maxWalk = 0;
    for (let i = 0; i < 10; i++) {
      await sleep(100);
      const v = (await snap()).velocity;
      maxWalk = Math.max(maxWalk, Math.hypot(v.x, v.z));
    }
    await page.keyboard.up('KeyW');
    s = await snap();
    check('W moves forward', z0 - s.position.z > 2.5, `Δz=${fmt(z0 - s.position.z)} m in ~1 s`);
    await sleep(300); // stopped (no more steps) and the last frame has played what the runtime made
    const steps = (await snap()).sounds.footstep ?? 0;
    a = await audio();
    check(
      'walking makes footsteps on the sand (one per stride) and they are played',
      steps >= 2 && a.byKind.footstep === steps,
      `runtime ${steps} · played ${a.byKind.footstep}`,
    );
    const walkTarget = WALK_SPEED * s.speedScale; // the rifle slows the player down
    check('walk speed matches config × weapon', Math.abs(maxWalk - walkTarget) < 0.15, `max ${fmt(maxWalk)} m/s (target ${fmt(walkTarget)})`);
    await sleep(400);
    s = await snap();
    check('deceleration stops the player', Math.hypot(s.velocity.x, s.velocity.z) < 0.01);

    // A / D — strafe
    const x0 = s.position.x;
    await page.keyboard.down('KeyD');
    await sleep(500);
    await page.keyboard.up('KeyD');
    const xRight = (await snap()).position.x;
    await page.keyboard.down('KeyA');
    await sleep(500);
    await page.keyboard.up('KeyA');
    const xLeft = (await snap()).position.x;
    check('D strafes right (+X), A strafes left', xRight > x0 + 1 && xLeft < xRight - 1, `x: ${fmt(x0)} → ${fmt(xRight)} → ${fmt(xLeft)}`);

    // Shift — sprint
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    let maxRun = 0;
    for (let i = 0; i < 8; i++) {
      await sleep(100);
      const v = (await snap()).velocity;
      maxRun = Math.max(maxRun, Math.hypot(v.x, v.z));
    }
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    const runTarget = RUN_SPEED * s.speedScale;
    check('Shift sprints at run speed × weapon', Math.abs(maxRun - runTarget) < 0.15, `max ${fmt(maxRun)} m/s (target ${fmt(runTarget)})`);
    await sleep(400);

    // Space — jump
    await page.keyboard.press('Space');
    let apex = 0;
    for (let i = 0; i < 14; i++) {
      await sleep(60);
      apex = Math.max(apex, (await snap()).position.y);
    }
    await sleep(400);
    s = await snap();
    check('Space jumps (apex ≈ 1.05 m) and lands', apex > 0.8 && apex < 1.2 && s.grounded, `apex ${fmt(apex)} m`);
    const feedGone = await waitSnap(
      () => document.querySelectorAll('[data-testid="kill-feed-entry"]').length === 0,
      undefined,
      Math.max(500, killedAt + KILL_FEED_MS + 1_500 - Date.now()),
    );
    check(`the kill feed entry disappears after ~${cfg.killFeedSeconds} s`, feedGone && Date.now() - killedAt >= KILL_FEED_MS - 500, `after ${((Date.now() - killedAt) / 1000).toFixed(1)} s`);

    // Ctrl / C — crouch
    for (const key of ['ControlLeft', 'KeyC']) {
      await page.keyboard.down(key);
      await sleep(400);
      const c = await snap();
      await page.keyboard.up(key);
      await sleep(400);
      const st = await snap();
      check(
        `${key} crouches (camera ${CROUCH_EYE} m) and releases (${STAND_EYE} m)`,
        c.stance === 'crouching' && Math.abs(c.eyeHeight - CROUCH_EYE) < 0.01 && st.stance === 'standing' && Math.abs(st.eyeHeight - STAND_EYE) < 0.01,
        `crouch eye ${fmt(c.eyeHeight)}, stand eye ${fmt(st.eyeHeight)}`,
      );
    }

    // S — walk into the south wall: must not pass through
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyS');
    await sleep(6500);
    await page.keyboard.up('KeyS');
    await page.keyboard.up('ShiftLeft');
    s = await snap();
    check(
      'wall collision: cannot pass the south wall',
      s.position.z <= SOUTH_WALL_INNER_Z - RADIUS + 0.02 && s.position.z > SOUTH_WALL_INNER_Z - RADIUS - 0.1,
      `z=${fmt(s.position.z)} (wall face ${SOUTH_WALL_INNER_Z}, radius ${RADIUS})`,
    );
    check('never below the ground during the run', s.position.y > -0.03 && s.respawns === 0, `y=${fmt(s.position.y)}, respawns ${s.respawns}`);

    // Mouse look
    const yaw0 = (await snap()).yaw;
    await page.mouse.move(640, 360);
    for (let i = 1; i <= 10; i++) await page.mouse.move(640 + i * 20, 360);
    const yaw1 = (await snap()).yaw;
    check('mouse right turns right (yaw decreases)', yaw1 < yaw0 - 0.1, `yaw ${fmt(yaw0)} → ${fmt(yaw1)}`);
    for (let i = 1; i <= 40; i++) await page.mouse.move(840, 360 + i * 25);
    const pitchDown = (await snap()).pitch;
    check('pitch is clamped at -89°', Math.abs(pitchDown + PITCH_LIMIT) < 1e-3, `pitch ${fmt(pitchDown)} rad`);
    for (let i = 1; i <= 20; i++) await page.mouse.move(840, 1360 - i * 25);
    await sleep(300);
    await page.screenshot({ path: join(artifactsDir, '03-in-game.png') });

    // HUD values (10 Hz updates)
    const hudSpeed = await page.getByTestId('hud-speed').textContent();
    check('HUD shows speed', /m\/s/.test(hudSpeed ?? ''), String(hudSpeed));

    // ---- TASK 008: first-person weapon model, knife, primary weapon choice, sniper scope ----
    // Lower right of the view, left of the ammo panel: where the weapon model is drawn (the world there is static).
    const modelClip = { x: 700, y: 430, width: 340, height: 280 };
    await sleep(300);
    const rifleView = await page.screenshot({ clip: modelClip });
    await page.keyboard.press('Digit3');
    const knifeDrawn = await waitSnap((id) => window.__TACTICAL_DEBUG__.snapshot().weapon?.id === id, knifeCfg.id);
    const knifeHud = await waitSnap(
      (name) =>
        (document.querySelector('[data-testid="hud-weapon-name"]')?.textContent ?? '').includes(name) &&
        !document.querySelector('[data-testid="hud-magazine"]'),
      knifeCfg.name,
    );
    check('3 draws the knife (HUD shows no ammo)', knifeDrawn && knifeHud, String(await text('hud-weapon-name')));
    await sleep(700); // draw animation
    const knifeView = await page.screenshot({ clip: modelClip });
    check('the first-person weapon model is drawn and changes with the weapon', !rifleView.equals(knifeView));
    await page.screenshot({ path: join(artifactsDir, '08-knife.png') });
    const beforeStrike = await snap();
    await page.mouse.down();
    await page.mouse.up();
    const struck = await waitSnap((n) => window.__TACTICAL_DEBUG__.snapshot().strikes > n, beforeStrike.strikes);
    s = await snap();
    check('a click with the knife strikes instead of shooting', struck && s.shotsFired === beforeStrike.shotsFired, `strikes ${s.strikes}, shots ${s.shotsFired}`);

    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__TACTICAL_DEBUG__?.pointerLocked(), null, { timeout: 3_000 }).catch(() => {});
    await becomesVisible(page.getByTestId('primary-burgut_sr1'));
    const offered = await page.getByTestId('primary-weapon').locator('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('data-testid')));
    const slotOneGuns = (await page.evaluate(() => window.__TACTICAL_DEBUG__.config())).arsenal.filter((w) => w.kind === 'firearm' && w.slot === 1);
    check(
      `the pause menu offers every primary (${slotOneGuns.length} slot-1 guns) for practice`,
      offered.length === slotOneGuns.length && slotOneGuns.every((w) => offered.includes(`primary-${w.id}`)),
      offered.join(','),
    );
    await page.getByTestId('primary-burgut_sr1').click();
    const sniperActive = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().weapon?.id === 'burgut_sr1');
    const sniperCfg = (await page.evaluate(() => window.__TACTICAL_DEBUG__.config())).loadout[0];
    check(
      'the pause menu switches the primary weapon to the sniper rifle',
      sniperActive && sniperCfg.id === 'burgut_sr1' && (await page.getByTestId('primary-burgut_sr1').getAttribute('aria-pressed')) === 'true',
    );
    // Chrome refuses a new pointer lock right after Escape for about a second.
    let relocked = false;
    for (let attempt = 0; attempt < 4 && !relocked; attempt++) {
      await sleep(1_100);
      await page.getByTestId('play-button').click();
      relocked = await waitSnap(() => window.__TACTICAL_DEBUG__.pointerLocked(), undefined, 2_000);
    }
    check('pointer lock is acquired again after the menu', relocked);
    if (!relocked) throw new Error('Pointer lock could not be re-acquired; remaining checks need it.');
    await sleep(300);
    const fovOf = () => page.evaluate(() => window.__TACTICAL_DEBUG__.snapshot().fov);
    const rightClick = async () => {
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
    };
    await rightClick();
    const zoomed = await waitSnap((fov) => window.__TACTICAL_DEBUG__.snapshot().fov === fov, sniperCfg.scopeFovs[0]);
    const overlay = await becomesVisible(page.getByTestId('scope-overlay'));
    check('right click zooms the scope (FOV and scope overlay)', zoomed && overlay, `fov ${await fovOf()}`);
    await sleep(400); // the camera's zoom settles
    await page.screenshot({ path: join(artifactsDir, '09-scope.png') });
    const beforeShot = await snap();
    await page.mouse.down();
    await page.mouse.up();
    const fired = await waitSnap((n) => window.__TACTICAL_DEBUG__.snapshot().shotsFired > n, beforeShot.shotsFired);
    const dropped = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().weapon?.zoomLevel === 0, undefined, 1_000);
    const back = await waitSnap(
      () => window.__TACTICAL_DEBUG__.snapshot().weapon?.zoomLevel === 1,
      undefined,
      sniperCfg.fireIntervalSeconds * 1000 + 1_500,
    );
    check('a scoped sniper shot drops the scope for the bolt and it comes back', fired && dropped && back);
    await rightClick();
    const deeper = await waitSnap((fov) => window.__TACTICAL_DEBUG__.snapshot().fov === fov, sniperCfg.scopeFovs[1]);
    await rightClick();
    const unscoped = await waitSnap((fov) => window.__TACTICAL_DEBUG__.snapshot().fov === fov, cfg.baseFovDeg);
    const overlayGone = await page
      .getByTestId('scope-overlay')
      .waitFor({ state: 'detached', timeout: 2_000 })
      .then(() => true, () => false);
    check('right click cycles 2nd zoom level → unscoped', deeper && unscoped && overlayGone, `fov ${await fovOf()}`);

    // ---- TASK 009: grenades (explosive, flash, smoke) ----
    const grenadeOf = (effect) => cfg.loadout.find((w) => w.kind === 'grenade' && w.effect === effect);
    const [heCfg, flashCfg, smokeCfg] = [grenadeOf('explosive'), grenadeOf('flash'), grenadeOf('smoke')];
    /** Presses 4 until `id` is in the hand (4 again picks the next type), then waits for the draw. */
    const drawGrenade = async (id) => {
      for (let i = 0; i < 4; i++) {
        if ((await snap()).weapon?.id === id) break;
        await page.keyboard.press('Digit4');
        await waitSnap((want) => window.__TACTICAL_DEBUG__.snapshot().weapon?.slot === 4 && window.__TACTICAL_DEBUG__.snapshot().weapon?.id === want, id, 600);
      }
      await sleep(700);
      return (await snap()).weapon?.id === id;
    };
    // Look at the sand a few metres ahead: grenades land there, in view.
    await page.mouse.move(640, 360);
    for (let i = 1; i <= 6; i++) await page.mouse.move(640, 360 + i * 20);
    const heDrawn = await drawGrenade(heCfg.id);
    const countHud = await waitSnap(() => (document.querySelector('[data-testid="hud-grenade-count"]')?.textContent ?? '') === '×1');
    check('4 draws the explosive grenade (HUD shows ×1)', heDrawn && countHud, String(await text('hud-weapon-name')));
    let before = await snap();
    await rightClick(); // lob: lands a few metres ahead, so the explosion is in the screenshot
    const thrown = await waitSnap((n) => window.__TACTICAL_DEBUG__.snapshot().grenadesThrown > n, before.grenadesThrown);
    const exploded = await waitSnap(
      (n) => window.__TACTICAL_DEBUG__.snapshot().detonations.explosive > n,
      before.detonations.explosive,
      heCfg.fireIntervalSeconds * 1000 + 2_000,
    );
    await page.screenshot({ path: join(artifactsDir, '10-explosion.png') });
    check('the grenade is thrown and explodes after its fuse', thrown && exploded, JSON.stringify((await snap()).detonations));
    a = await audio();
    check(
      'grenade sounds: the pin, the throw, the blast',
      (a.byKind.pin ?? 0) >= 1 && (a.byKind.throw ?? 0) >= 1 && (a.byKind.detonation ?? 0) >= 1,
      JSON.stringify(a.byKind),
    );

    const flashDrawn = await drawGrenade(flashCfg.id);
    before = await snap();
    await rightClick(); // lob: lands a few metres ahead, in view
    const flashed = await waitSnap(
      () => Number(document.querySelector('[data-testid="flash-overlay"]')?.getAttribute('data-amount') ?? 0) > 0.9,
      undefined,
      flashCfg.fireIntervalSeconds * 1000 + 2_000,
    );
    await page.screenshot({ path: join(artifactsDir, '11-flash.png') });
    s = await snap();
    check('a flash grenade seen up close turns the screen white', flashDrawn && flashed && s.detonations.flash > before.detonations.flash, `amount ${fmt(s.flashAmount)}`);
    const recovered = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().flashAmount === 0, undefined, 6_000);
    check('the blindness wears off', recovered);

    const smokeDrawn = await drawGrenade(smokeCfg.id);
    before = await snap();
    await rightClick();
    const smoked = await waitSnap((n) => window.__TACTICAL_DEBUG__.snapshot().smokes > n, before.smokes, smokeCfg.fireIntervalSeconds * 1000 + 2_000);
    await sleep(1_500); // the cloud grows
    await page.screenshot({ path: join(artifactsDir, '12-smoke.png') });
    check('a smoke grenade makes a cloud once it stops', smokeDrawn && smoked, `smokes ${(await snap()).smokes}`);

    // Escape — menu
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__TACTICAL_DEBUG__?.pointerLocked(), null, { timeout: 3_000 }).catch(() => {});
    check('Escape releases pointer lock', !(await locked()));
    check('menu overlay shown after Escape', await becomesVisible(page.getByTestId('pause-overlay')));
    await becomesVisible(page.getByTestId('play-button'));
    const playText = await page.getByTestId('play-button').textContent();
    check('overlay offers "Davom etish" after the first start', playText?.includes('Davom etish'), String(playText));

    // Volume (TASK 016): the game goes on under the menu, quieter; the slider sets the level and plays a preview.
    const audioCfg = cfg.audio;
    // The duck follows the menu in a React effect, a few frames after the overlay shows (BR-019): wait for it.
    const ducked = await waitSnap(
      (want) => Math.abs(window.__TACTICAL_DEBUG__.audio().master - want) < 1e-6,
      audioCfg.defaultVolume * audioCfg.menuVolumeScale,
    );
    a = await audio();
    check(
      'menu open: the game sounds go on quieter',
      ducked && (await text('volume-value')) === `${Math.round(audioCfg.defaultVolume * 100)}%`,
      `master ${fmt(a.master)} · ${await text('volume-value')}`,
    );
    const previewsBefore = a.byKind.preview ?? 0;
    await page.getByTestId('volume-slider').click(); // middle of the track: about half, and the preview on release
    const previewed = await waitSnap((n) => (window.__TACTICAL_DEBUG__.audio().byKind.preview ?? 0) > n, previewsBefore);
    await page.getByTestId('volume-slider').fill('0.3');
    const volumeShown = await waitSnap(() => document.querySelector('[data-testid="volume-value"]')?.textContent === '30%');
    const followed = await waitSnap((want) => Math.abs(window.__TACTICAL_DEBUG__.audio().master - want) < 1e-6, 0.3 * audioCfg.menuVolumeScale);
    a = await audio();
    check(
      'the volume slider: a preview on release, 30% shown, the engine follows',
      previewed && volumeShown && followed,
      `${await text('volume-value')} · master ${fmt(a.master)} · previews ${a.byKind.preview}`,
    );

    // Settings: sensitivity persists across reloads (localStorage, Zod-validated)
    await page.getByTestId('sensitivity-slider').fill('2.5');
    // React re-renders after the input event; under software WebGL load that can land after an immediate read.
    const firstRead = await page.getByTestId('sensitivity-value').textContent();
    const shown = await page
      .waitForFunction(() => document.querySelector('[data-testid="sensitivity-value"]')?.textContent === '2.50', null, {
        timeout: 2_000,
      })
      .then(
        () => '2.50',
        () => page.getByTestId('sensitivity-value').textContent(),
      );
    check('sensitivity slider updates value', shown === '2.50', `${shown}${firstRead === shown ? '' : ` (first read ${firstRead})`}`);
    check('no leave-confirmation before the game started', dialogs.length === 0, dialogs.join(', '));
    await page.reload();
    await page.getByTestId('play-button').waitFor({ state: 'visible', timeout: 30_000 });
    check('leaving a started game asks for confirmation (beforeunload)', dialogs.includes('beforeunload'), dialogs.join(', ') || 'no dialog');
    const persisted = await page.getByTestId('sensitivity-value').textContent();
    check('sensitivity persists after reload', persisted === '2.50', String(persisted));
    check('volume persists after reload', (await text('volume-value')) === '30%', String(await text('volume-value')));
    check(
      'primary weapon choice persists after reload',
      (await page.getByTestId('primary-burgut_sr1').getAttribute('aria-pressed')) === 'true',
    );
    await page.evaluate(() => localStorage.setItem('tactical-fps.settings', JSON.stringify({ state: { mouseSensitivity: 1e9, invertY: 'x' }, version: 1 })));
    await page.reload();
    await page.getByTestId('play-button').waitFor({ state: 'visible', timeout: 30_000 });
    const sanitized = await page.getByTestId('sensitivity-value').textContent();
    check(
      'tampered settings fall back to defaults',
      sanitized === '1.00' && (await text('volume-value')) === `${Math.round(audioCfg.defaultVolume * 100)}%`,
      `${sanitized} · ${await text('volume-value')}`,
    );
    await page.screenshot({ path: join(artifactsDir, '04-menu-overlay.png') });

    // ---- Rounds against the targets (TASK 010, D-034) -------------------------------------------
    await page.goto(`${BASE}/play?mode=rounds&map=training&debug=1`);
    await page.getByTestId('play-button').waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForFunction(() => Boolean(window.__TACTICAL_DEBUG__), null, { timeout: 10_000 });
    const roundsCfg = await page.evaluate(() => window.__TACTICAL_DEBUG__.config());
    const rules = roundsCfg.rules;
    check('/play?mode=rounds&map=training runs the rounds mode', roundsCfg.mode === 'rounds' && roundsCfg.mapId === 'training' && rules !== null, JSON.stringify(rules));
    if (!rules) throw new Error('Rounds mode did not start.');
    check('no restart button before the game has started', (await page.getByTestId('restart-button').count()) === 0);
    // Rounds start with the pistol and the knife; the rest is bought (TASK 012, D-037). No training primary here.
    const economyCfg = roundsCfg.economy;
    check(
      'rounds: pistol + knife, start money, a buy zone; no training-primary choice in the menu',
      economyCfg !== null &&
        roundsCfg.loadout.map((w) => w.id).join(',') === 'qalqon_p9,tig_knife' &&
        economyCfg.buyZones.some((z) => z.team === 'attack') &&
        (await page.getByTestId('primary-weapon').count()) === 0,
      `${roundsCfg.loadout.map((w) => w.id)} · ${JSON.stringify(economyCfg?.buyZones)}`,
    );
    if (!economyCfg) throw new Error('No economy in rounds mode.');
    const econ = economyCfg.config;
    const priceOf = (id) => economyCfg.menu.find((item) => item.id === id)?.price ?? NaN;
    // A player reads the menu first: longer than the freeze time. The match must not have started without them.
    await sleep(rules.freezeSeconds * 1000 + 500);
    await page.getByTestId('play-button').click();
    await page.waitForFunction(() => window.__TACTICAL_DEBUG__?.pointerLocked(), null, { timeout: 5_000 }).catch(() => {});
    const matchOf = () => page.evaluate(() => window.__TACTICAL_DEBUG__.snapshot().match);
    let m = await matchOf();
    check(
      'entering the game starts round 1 with the freeze time',
      m?.phase === 'freeze' && m.round === 1 && m.secondsLeft > rules.freezeSeconds - 1.5,
      `${m?.phase} ${fmt(m?.secondsLeft)}`,
    );
    check('round panel and "get ready" banner shown', await becomesVisible(page.getByTestId('round-panel')) && (await becomesVisible(page.getByTestId('round-banner'))));
    const bannerText = await text('round-banner-title');
    check('banner names the round', String(bannerText).includes('Raund 1'), String(bannerText));
    check(
      'HUD: the start money and how long buying stays open ("B — xarid")',
      (await text('money')) === `$${econ.startMoney}` && String(await text('buy-hint')).includes('B — xarid'),
      `${await text('money')} · ${await text('buy-hint')}`,
    );
    await page.screenshot({ path: join(artifactsDir, '13-round-freeze.png') });
    const frozenAt = await snap();
    await page.keyboard.down('KeyW');
    await page.mouse.down();
    await page.mouse.up();
    await sleep(400);
    await page.keyboard.up('KeyW');
    s = await snap();
    const drift = Math.hypot(s.position.x - frozenAt.position.x, s.position.z - frozenAt.position.z);
    check('freeze time: W does not move, a click does not shoot', drift < 0.01 && s.shotsFired === frozenAt.shotsFired, `drift ${fmt(drift)} m, shots ${s.shotsFired}`);
    const live = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'live', undefined, rules.freezeSeconds * 1000 + 2_000);
    const clockText = await text('round-clock');
    check('the round goes live with the round clock', live && /^\d:\d\d$/.test(String(clockText)), String(clockText));

    // Aim with the mouse like a player (closed loop on the debug view angles) and shoot every head.
    let mouseX = 640;
    let mouseY = 360;
    /** Turns the view at `p` with the mouse, up to three corrections; `stop` ends it early. */
    const aimAtPoint = async (p, stop = () => false) => {
      for (let i = 0; i < 3 && !stop(); i++) {
        const v = await snap();
        const eye = { x: v.position.x, y: v.position.y + v.eyeHeight, z: v.position.z };
        const yaw = Math.atan2(-(p.x - eye.x), -(p.z - eye.z));
        const pitch = Math.atan2(p.y - eye.y, Math.hypot(p.x - eye.x, p.z - eye.z));
        const k = roundsCfg.lookRadiansPerPixel;
        const dx = Math.round(-(yaw - v.yaw) / k);
        const dy = Math.round(-(pitch - v.pitch) / k);
        if (dx === 0 && dy === 0) return;
        mouseX += dx;
        mouseY += dy;
        await page.mouse.move(mouseX, mouseY, { steps: 4 });
        await sleep(120);
      }
    };
    /** One aimed shot at a time (recoil settled) until every target is down; reloads an empty magazine. */
    const shootAllHeads = async (maxShots) => {
      for (const [id, head] of Object.entries(roundsCfg.targetHeads)) {
        for (let shot = 0; shot < maxShots && (await snap()).targets[id]?.alive; shot++) {
          if ((await snap()).weapon?.magazine === 0) {
            await page.keyboard.press('KeyR');
            await waitSnap(() => !window.__TACTICAL_DEBUG__.snapshot().weapon?.reloading, undefined, 4_000);
          }
          await aimAtPoint(head);
          await page.mouse.down();
          await page.mouse.up();
          await sleep(600);
        }
      }
    };
    // Round 1 is a pistol round: the P-9 needs more hits (three through the middle target's helmet).
    check('round 1 is played with the pistol', (await snap()).weapon?.id === 'qalqon_p9', String((await snap()).weapon?.id));
    await shootAllHeads(6);
    const roundWon = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'roundEnd');
    m = await matchOf();
    const wonTitle = await text('round-banner-title');
    check(
      'downing all three targets wins the round (score 1 : 0)',
      roundWon && m?.score[0] === 1 && m.lastResult?.reason === 'elimination' && String(wonTitle).includes('sizniki') && (await text('round-score')) === '1 : 0',
      `${JSON.stringify(m?.lastResult)} · ${wonTitle}`,
    );
    const afterRound1 = econ.startMoney + 3 * econ.killReward.pistol + econ.winReward.elimination;
    s = await snap();
    const moneyShown = await waitSnap((v) => document.querySelector('[data-testid="money"]')?.textContent === `$${v}`, afterRound1);
    check(
      'pistol kills and the round win are paid (HUD money and "+N")',
      s.economy?.money === afterRound1 && moneyShown && (await text('money-gain')) === `+${econ.winReward.elimination}`,
      `${s.economy?.money} · ${await text('money')} · ${await text('money-gain')}`,
    );
    await page.screenshot({ path: join(artifactsDir, '14-round-won.png') });
    const nextRound = await waitSnap(
      () => window.__TACTICAL_DEBUG__.snapshot().match?.round === 2,
      undefined,
      rules.roundEndSeconds * 1000 + 2_000,
    );
    s = await snap();
    check(
      'round 2: back on the spawn, every target up again',
      nextRound && s.match.phase === 'freeze' && Object.values(s.targets).every((t) => t.alive) && Math.abs(s.position.z - frozenAt.position.z) < 0.05,
      `z ${fmt(s.position.z)}`,
    );

    // ---- Buying (TASK 012, D-037, D-042): B opens the categories in the freeze time, then the rifles, then the rifle;
    // Tab shows the scoreboard. The keys come from the game's own menu (debug config), not copied here.
    const rifleEntry = economyCfg.menu.find((item) => item.id === 'lochin_ar7');
    const rifleKey = rifleEntry?.keys.attack ?? null;
    if (!rifleEntry || rifleKey === null) throw new Error('The rifle is not in the attackers\' buy menu.');
    const menu = page.getByTestId('buy-menu');
    const menuCategory = async () => menu.getAttribute('data-category');
    await page.keyboard.press('KeyB');
    const menuShown = await becomesVisible(menu);
    const riflesLine = page.getByTestId(`buy-category-${rifleEntry.categoryKey}`);
    check(
      `B opens the buy menu at its categories: ${rifleEntry.categoryKey} — rifles`,
      menuShown && (await menuCategory()) === '' && String(await riflesLine.textContent()).includes('Miltiqlar') &&
        (await page.getByTestId('buy-category-1').count()) === 1,
      String(await riflesLine.textContent()),
    );
    await page.screenshot({ path: join(artifactsDir, '28-buy-categories.png') });
    await page.keyboard.press(`Digit${rifleEntry.categoryKey}`);
    const rifleLine = page.getByTestId(`buy-item-${rifleKey}`);
    const inRifles = await page.waitForFunction(() => document.querySelector('[data-testid="buy-menu"]')?.getAttribute('data-category') === 'rifles', null, { timeout: 3_000 }).then(() => true, () => false);
    check(
      `${rifleEntry.categoryKey} opens the rifles: ${rifleKey} — Lochin AR-7 with its price, affordable; no weapon switch`,
      inRifles && String(await rifleLine.textContent()).includes('Lochin AR-7') && (await rifleLine.getAttribute('data-refusal')) === '' &&
        (await snap()).weapon?.id === 'qalqon_p9',
      String(await rifleLine.textContent()),
    );
    await page.screenshot({ path: join(artifactsDir, '19-buy-menu.png') });
    await page.keyboard.press(`Digit${rifleKey}`);
    const bought = await waitSnap(() => {
      const w = window.__TACTICAL_DEBUG__.snapshot().weapon;
      return w?.id === 'lochin_ar7' && !w.deploying;
    });
    s = await snap();
    const boughtAmmo = { magazine: s.weapon?.magazine, reserve: s.weapon?.reserve };
    check(
      `${rifleKey} buys the rifle: drawn, money down by its price, the menu back at its categories`,
      bought && s.economy?.money === afterRound1 - priceOf('lochin_ar7') && (await text('money')) === `$${afterRound1 - priceOf('lochin_ar7')}` &&
        s.economy?.menuCategory === null && (await menuCategory()) === '',
      `${s.weapon?.id} · ${s.economy?.money} · ${await text('money')} · ${s.economy?.menuCategory}`,
    );
    check('buying it again: already owned, nothing spent', await (async () => {
      await page.keyboard.press(`Digit${rifleEntry.categoryKey}`);
      await page.waitForFunction(() => document.querySelector('[data-testid="buy-menu"]')?.getAttribute('data-category') === 'rifles', null, { timeout: 3_000 }).catch(() => {});
      await page.keyboard.press(`Digit${rifleKey}`);
      await sleep(200);
      return (await snap()).economy?.purchases === 1 && (await rifleLine.getAttribute('data-refusal')) === 'owned';
    })());
    await page.keyboard.press('KeyB'); // back to the categories
    const backAtTop = await page.waitForFunction(() => document.querySelector('[data-testid="buy-menu"]')?.getAttribute('data-category') === '', null, { timeout: 3_000 }).then(() => true, () => false);
    await page.keyboard.press('KeyB'); // closes
    const menuClosed = await menu.waitFor({ state: 'hidden', timeout: 3_000 }).then(() => true, () => false);
    check('B in a category goes back, B at the top closes the menu', backAtTop && menuClosed && (await snap()).economy?.menuOpen === false);
    await page.keyboard.down('Tab');
    const boardShown = await becomesVisible(page.getByTestId('scoreboard'));
    const ownRow = await page.getByTestId('scoreboard-row-player').locator('td').allTextContents();
    const enemyRows = await page.getByTestId('scoreboard-enemy').locator('tbody tr').count();
    check(
      'Tab shows the scoreboard: you with 3 kills and your money, 3 targets on the other side',
      boardShown && ownRow.join('|') === `Siz|3|0|$${afterRound1 - priceOf('lochin_ar7')}` && enemyRows === 3 &&
        (await page.getByTestId('round-banner').count()) === 0, // the freeze banner does not show through it
      `${ownRow.join('|')} · enemy rows ${enemyRows}`,
    );
    await page.screenshot({ path: join(artifactsDir, '20-scoreboard.png') });
    await page.keyboard.up('Tab');
    const boardHidden = await page.getByTestId('scoreboard').waitFor({ state: 'hidden', timeout: 3_000 }).then(() => true, () => false);
    check('releasing Tab hides the scoreboard', boardHidden);
    // Round 2 with the bought rifle; it stays for round 3, loaded again.
    await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'live', undefined, rules.freezeSeconds * 1000 + 2_000);
    await shootAllHeads(4);
    const round2Won = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.score[0] === 2);
    s = await snap();
    const usedAmmo = s.weapon?.magazine ?? 0;
    const round3 = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.round === 3, undefined, rules.roundEndSeconds * 1000 + 2_000);
    s = await snap();
    check(
      'the bought rifle stays for round 3, magazine and reserve full again',
      round2Won && round3 && usedAmmo < (boughtAmmo.magazine ?? 0) && s.weapon?.id === 'lochin_ar7' &&
        s.weapon.magazine === boughtAmmo.magazine && s.weapon.reserve === boughtAmmo.reserve,
      `${s.weapon?.id} ${s.weapon?.magazine}/${s.weapon?.reserve} (bought ${boughtAmmo.magazine}/${boughtAmmo.reserve}, round 2 end ${usedAmmo})`,
    );

    await page.keyboard.press('Escape');
    await becomesVisible(page.getByTestId('restart-button'));
    await page.getByTestId('restart-button').click();
    const restarted = await waitSnap(() => {
      const match = window.__TACTICAL_DEBUG__.snapshot().match;
      return match?.round === 1 && match.score[0] === 0 && match.phase === 'freeze';
    });
    check('"Qaytadan boshlash" starts the match again at 0 : 0', restarted, JSON.stringify((await matchOf())?.score));
    s = await snap();
    check(
      'restart brings back the start money and the pistol',
      s.economy?.money === econ.startMoney && s.weapon?.id === 'qalqon_p9' && s.economy.matchKills === 0,
      `${s.economy?.money} · ${s.weapon?.id}`,
    );

    // ---- The bomb (TASK 011, D-035): walk to site A, drop and pick it up, plant it, let it go off ----------
    const bombCfg = roundsCfg.bomb;
    const site = roundsCfg.bombsites.find((b) => b.id === 'A');
    check(
      'rounds come with the bomb and bombsites A and B',
      bombCfg !== null && roundsCfg.bombsites.map((b) => b.id).join(',') === 'A,B' && site !== undefined,
      JSON.stringify(roundsCfg.bombsites),
    );
    if (!bombCfg || !site) throw new Error('No bomb in rounds mode.');
    s = await snap();
    check(
      'the player starts the round with the bomb (HUD: "Bomba sizda")',
      s.bomb?.status === 'carried' && (await becomesVisible(page.getByTestId('bomb-status'))) && String(await text('bomb-status')).includes('Bomba sizda'),
      `${s.bomb?.status} · ${await text('bomb-status')}`,
    );
    await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'live', undefined, rules.freezeSeconds * 1000 + 2_000);
    const onSiteNow = (v) => Math.abs(v.position.x - site.center.x) < site.size.x / 2 - 0.8 && Math.abs(v.position.z - site.center.z) < site.size.z / 2 - 0.8;
    /** Holds W (and Shift with `sprint`) and keeps turning towards `wp` (closed loop on the position) until `reached`. */
    const walkTo = async (wp, reached, timeoutMs = 20_000, sprint = false, stopTurning = () => false) => {
      const deadline = Date.now() + timeoutMs;
      if (sprint) await page.keyboard.down('ShiftLeft');
      await page.keyboard.down('KeyW');
      try {
        while (Date.now() < deadline) {
          const v = await snap();
          if (reached(v)) return true;
          await aimAtPoint({ x: wp.x, y: v.position.y + v.eyeHeight, z: wp.z }, stopTurning);
          await sleep(80);
        }
        return false;
      } finally {
        await page.keyboard.up('KeyW');
        if (sprint) await page.keyboard.up('ShiftLeft');
      }
    };
    /**
     * Walks through a route point (within `WAYPOINT_RADIUS`). The page checks the distance every frame: one look of the
     * driver (a snapshot, up to three mouse moves, sleeps) can take 0.8 s, longer than the player needs to cross the
     * circle, and the driver then kept circling the point ~1.4 m off on both sides, never inside it on its looks (BR-032).
     */
    const walkThrough = async (wp, timeoutMs = 20_000, sprint = false) => {
      let passed = false;
      const watch = page
        .waitForFunction(
          ([x, z, r]) => {
            const p = window.__TACTICAL_DEBUG__.snapshot().position;
            return Math.hypot(p.x - x, p.z - z) < r;
          },
          [wp.x, wp.z, WAYPOINT_RADIUS],
          { polling: 'raf', timeout: timeoutMs },
        )
        .then(
          () => {
            passed = true;
          },
          () => {},
        );
      await walkTo(wp, () => passed, timeoutMs, sprint, () => passed);
      await watch;
      return passed;
    };
    let walked = true;
    for (const wp of BOMBSITE_ROUTE) walked &&= await walkThrough(wp);
    s = await snap();
    await aimAtPoint({ x: site.center.x, y: s.position.y + s.eyeHeight - 0.8, z: site.center.z });
    await sleep(200);
    await page.screenshot({ path: join(artifactsDir, '15-bombsite-ahead.png') });
    walked &&= await walkTo(site.center, onSiteNow);
    await sleep(400); // come to a stop
    s = await snap();
    check('walked from the spawn onto site A with W and the mouse', walked && onSiteNow(s), `x ${fmt(s.position.x)} z ${fmt(s.position.z)}`);
    check('HUD tells the player how to plant on the site', String(await text('bomb-status')).includes('A saytidasiz'), String(await text('bomb-status')));
    // G drops it (looking straight down it lands at the feet); after the pickup delay the player takes it again.
    const drawBomb = async () => {
      await page.keyboard.press('Digit5');
      return waitSnap((id) => {
        const w = window.__TACTICAL_DEBUG__.snapshot().weapon;
        return w?.id === id && !w.deploying;
      }, bombCfg.id, 3_000);
    };
    check('5 draws the bomb', await drawBomb(), String((await snap()).weapon?.id));
    s = await snap();
    await aimAtPoint({ x: s.position.x, y: s.position.y - 5, z: s.position.z - 0.3 });
    await page.keyboard.press('KeyG');
    const bombDropped = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().bomb?.status === 'dropped', undefined, 1_000);
    check('G drops the bomb (the pistol comes back to the hands)', bombDropped && (await snap()).weapon?.id !== bombCfg.id, (await snap()).bomb?.status);
    const pickedUp = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().bomb?.status === 'carried', undefined, bombCfg.pickupDelaySeconds * 1000 + 2_000);
    check('standing on it picks it up again after the delay', pickedUp, (await snap()).bomb?.status);
    // Plant: draw it, hold the left button for plantSeconds.
    await drawBomb();
    await aimAtPoint({ x: site.center.x, y: 0, z: site.center.z - 2.5 });
    await page.mouse.down();
    await sleep((bombCfg.plantSeconds * 1000) / 2);
    s = await snap();
    const barShown = await becomesVisible(page.getByTestId('bomb-plant-bar'), 1_000);
    check('holding the button plants: progress bar half way', barShown && s.bomb.plantProgress > 0.25 && s.bomb.plantProgress < 0.75, `progress ${fmt(s.bomb?.plantProgress)}`);
    await page.screenshot({ path: join(artifactsDir, '16-bomb-planting.png') });
    await sleep((bombCfg.plantSeconds * 1000) / 2 + 500);
    await page.mouse.up();
    s = await snap();
    check(
      'the bomb is planted on site A; the fuse replaces the round clock',
      s.bomb?.status === 'planted' && s.bomb.siteId === 'A' && s.match?.phase === 'planted' && s.weapon?.id !== bombCfg.id,
      `${s.bomb?.status} ${s.match?.phase} ${fmt(s.match?.secondsLeft)}`,
    );
    check('the plant pays the planter', s.economy?.money === econ.startMoney + econ.plantReward, String(s.economy?.money));
    const plantedTitle = await text('round-banner-title');
    check(
      'HUD: "Bomba qo\'yildi" banner and the bomb clock',
      String(plantedTitle).includes("Bomba qo'yildi") && (await becomesVisible(page.getByTestId('round-bomb-label'))) && /^\d:\d\d$/.test(String(await text('round-clock'))),
      `${plantedTitle} · ${await text('round-clock')}`,
    );
    await aimAtPoint(s.bomb.position);
    await sleep(300);
    await page.screenshot({ path: join(artifactsDir, '17-bomb-planted.png') });
    // Step back and watch it go off: the blast downs every target and wins the round.
    await aimAtPoint({ x: site.center.x, y: 1.6, z: site.center.z + 10 });
    await page.keyboard.down('KeyW');
    await sleep(1_200);
    await page.keyboard.up('KeyW');
    s = await snap();
    await aimAtPoint({ x: s.bomb.position.x, y: s.bomb.position.y + 1, z: s.bomb.position.z });
    const bombExploded = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().bomb?.status === 'exploded', undefined, rules.bombSeconds * 1000 + 3_000);
    await sleep(250);
    await page.screenshot({ path: join(artifactsDir, '18-bomb-exploded.png') });
    s = await snap();
    const blastTitle = await text('round-banner-title');
    const blastDetail = await text('round-banner-detail');
    check(
      'the fuse runs out: the blast downs the targets and the round goes to the attackers',
      bombExploded && s.match?.lastResult?.reason === 'detonation' && s.match.score[0] === 1 && Object.values(s.targets).every((t) => !t.alive),
      `${JSON.stringify(s.match?.lastResult)} · ${blastTitle} · ${blastDetail}`,
    );
    check('banner: round won, "bomba portladi"', String(blastTitle).includes('sizniki') && String(blastDetail).includes('bomba portladi'), `${blastTitle} · ${blastDetail}`);
    const roundSounds = (await audio()).byKind;
    // 40 s fuse: a beep every second right after the plant, five a second at the end — dozens in all.
    check(
      'round sounds: start and go, the plant, the bomb beeping faster and faster, the blast, the round won',
      (roundSounds.roundStart ?? 0) >= 1 &&
        (roundSounds.roundLive ?? 0) >= 1 &&
        roundSounds.planted === 1 &&
        (roundSounds.beep ?? 0) > rules.bombSeconds &&
        (roundSounds.detonation ?? 0) >= 1 &&
        (roundSounds.roundEnd ?? 0) >= 2,
      JSON.stringify(roundSounds),
    );
    // Game time, not wall time: after the blast the software renderer draws slow frames (fireball, falling targets redraw
    // the shadow map) and the fixed timestep falls behind the clock (BR-031) — a generous limit, it only matters when slow.
    const bombBack = await waitSnap(
      () => {
        const v = window.__TACTICAL_DEBUG__.snapshot();
        return v.match?.round === 2 && v.bomb?.status === 'carried';
      },
      undefined,
      rules.roundEndSeconds * 1000 + 10_000,
    );
    check('round 2 gives the bomb back to the player', bombBack, JSON.stringify((await snap()).bomb));
    s = await snap();
    check(
      'a detonation win pays more than an elimination; bomb kills pay nothing',
      s.economy?.money === econ.startMoney + econ.plantReward + econ.winReward.detonation,
      String(s.economy?.money),
    );
    await page.keyboard.press('Escape');

    // ---- Map 1 "Sarob" (TASK 014, D-039): rounds, walk from the spawn along the market street to B, plant ----
    await page.goto(`${BASE}/play?mode=rounds&map=sarob&debug=1`);
    await page.getByTestId('play-button').waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForFunction(() => Boolean(window.__TACTICAL_DEBUG__), null, { timeout: 10_000 });
    const sarobCfg = await page.evaluate(() => window.__TACTICAL_DEBUG__.config());
    const siteB = sarobCfg.bombsites.find((b) => b.id === 'B');
    check(
      '/play?mode=rounds&map=sarob: five spawns a side, sites A and B, five targets, a buy zone each',
      sarobCfg.mapId === 'sarob' &&
        sarobCfg.mode === 'rounds' &&
        sarobCfg.spawns.filter((sp) => sp.team === 'attack').length === 5 &&
        sarobCfg.spawns.filter((sp) => sp.team === 'defense').length === 5 &&
        sarobCfg.bombsites.map((b) => b.id).join(',') === 'A,B' &&
        Object.keys(sarobCfg.targetHeads).length === 5 &&
        sarobCfg.economy?.buyZones.length === 2,
      `${sarobCfg.mapId} · ${sarobCfg.bombsites.map((b) => b.id)} · ${Object.keys(sarobCfg.targetHeads).length} targets`,
    );
    check('the menu names Sarob', String(await page.getByTestId('overlay-map').textContent()).includes('Sarob'), String(await page.getByTestId('overlay-map').textContent()));
    await page.getByTestId('play-button').click();
    await page.waitForFunction(() => window.__TACTICAL_DEBUG__?.pointerLocked(), null, { timeout: 5_000 }).catch(() => {});
    const sarobSpawn = sarobCfg.spawns.find((sp) => sp.team === 'attack');
    s = await snap();
    check(
      "Sarob: the player starts on the first attackers' spawn with the bomb",
      Math.hypot(s.position.x - sarobSpawn.position.x, s.position.z - sarobSpawn.position.z) < 0.05 && s.bomb?.status === 'carried',
      `${JSON.stringify(s.position)} · ${s.bomb?.status}`,
    );
    await sleep(500);
    const sarobDraws = await drawCallsPerFrame();
    check(`Sarob: draw calls per frame at the spawn (< ${MAX_DRAW_CALLS_PER_FRAME}, merged map)`, sarobDraws > 0 && sarobDraws < MAX_DRAW_CALLS_PER_FRAME, String(sarobDraws));
    await page.screenshot({ path: join(artifactsDir, '23-sarob-spawn.png') });
    await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'live', undefined, rules.freezeSeconds * 1000 + 2_000);
    const onSiteB = (v) => Math.abs(v.position.x - siteB.center.x) < siteB.size.x / 2 - 0.8 && Math.abs(v.position.z - siteB.center.z) < siteB.size.z / 2 - 0.8;
    const walkStart = Date.now();
    let sarobWalked = true;
    for (const wp of SAROB_MARKET_ROUTE) sarobWalked &&= await walkThrough(wp, 25_000, true);
    sarobWalked &&= await walkTo(siteB.center, onSiteB, 15_000, true);
    await sleep(400); // come to a stop
    s = await snap();
    check(
      'Sarob: walked from the spawn along the market street through the caravanserai gate onto site B',
      sarobWalked && onSiteB(s) && String(await text('bomb-status')).includes('B saytidasiz'),
      `x ${fmt(s.position.x)} z ${fmt(s.position.z)} · ${((Date.now() - walkStart) / 1000).toFixed(1)} s · ${await text('bomb-status')}`,
    );
    await page.keyboard.press('Digit5');
    await waitSnap((id) => {
      const w = window.__TACTICAL_DEBUG__.snapshot().weapon;
      return w?.id === id && !w.deploying;
    }, bombCfg.id, 3_000);
    await aimAtPoint({ x: siteB.center.x, y: 0, z: siteB.center.z + 2.5 });
    await page.mouse.down();
    await sleep(bombCfg.plantSeconds * 1000 + 500);
    await page.mouse.up();
    s = await snap();
    check(
      'Sarob: the bomb is planted on site B',
      s.bomb?.status === 'planted' && s.bomb.siteId === 'B' && s.match?.phase === 'planted',
      `${s.bomb?.status} ${s.bomb?.siteId} ${s.match?.phase}`,
    );
    await aimAtPoint({ x: siteB.center.x + 6, y: 2, z: siteB.center.z + 4 });
    await sleep(300);
    await page.screenshot({ path: join(artifactsDir, '24-sarob-site-b.png') });
    await page.keyboard.press('Escape');

    // ---- Map 2 "Sohil" (TASK 015): rounds, walk from the spawn through mid and the east alley to A, plant ----
    await page.goto(`${BASE}/play?mode=rounds&map=sohil&debug=1`);
    await page.getByTestId('play-button').waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForFunction(() => Boolean(window.__TACTICAL_DEBUG__), null, { timeout: 10_000 });
    const sohilCfg = await page.evaluate(() => window.__TACTICAL_DEBUG__.config());
    const sohilA = sohilCfg.bombsites.find((b) => b.id === 'A');
    check(
      '/play?mode=rounds&map=sohil: five spawns a side, sites A and B, five targets, a buy zone each',
      sohilCfg.mapId === 'sohil' &&
        sohilCfg.mode === 'rounds' &&
        sohilCfg.spawns.filter((sp) => sp.team === 'attack').length === 5 &&
        sohilCfg.spawns.filter((sp) => sp.team === 'defense').length === 5 &&
        sohilCfg.bombsites.map((b) => b.id).join(',') === 'A,B' &&
        Object.keys(sohilCfg.targetHeads).length === 5 &&
        sohilCfg.economy?.buyZones.length === 2,
      `${sohilCfg.mapId} · ${sohilCfg.bombsites.map((b) => b.id)} · ${Object.keys(sohilCfg.targetHeads).length} targets`,
    );
    check('the menu names Sohil', String(await page.getByTestId('overlay-map').textContent()).includes('Sohil'), String(await page.getByTestId('overlay-map').textContent()));
    await page.getByTestId('play-button').click();
    await page.waitForFunction(() => window.__TACTICAL_DEBUG__?.pointerLocked(), null, { timeout: 5_000 }).catch(() => {});
    const sohilSpawn = sohilCfg.spawns.find((sp) => sp.team === 'attack');
    // The match (re)starts when the player first enters (D-034): the ground probe reports after the next tick.
    const onCobbles = await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().surface === 'concrete', undefined, 2_000);
    s = await snap();
    check(
      "Sohil: the player starts on the first attackers' spawn with the bomb, on the cobbles",
      Math.hypot(s.position.x - sohilSpawn.position.x, s.position.z - sohilSpawn.position.z) < 0.05 && s.bomb?.status === 'carried' && onCobbles,
      `${JSON.stringify(s.position)} · ${s.bomb?.status} · ${s.surface}`,
    );
    await sleep(500);
    const sohilDraws = await drawCallsPerFrame();
    check(`Sohil: draw calls per frame at the spawn (< ${MAX_DRAW_CALLS_PER_FRAME}, merged map)`, sohilDraws > 0 && sohilDraws < MAX_DRAW_CALLS_PER_FRAME, String(sohilDraws));
    await page.screenshot({ path: join(artifactsDir, '26-sohil-spawn.png') });
    await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'live', undefined, rules.freezeSeconds * 1000 + 2_000);
    const onSohilA = (v) => Math.abs(v.position.x - sohilA.center.x) < sohilA.size.x / 2 - 0.8 && Math.abs(v.position.z - sohilA.center.z) < sohilA.size.z / 2 - 0.8;
    const sohilWalkStart = Date.now();
    let sohilWalked = true;
    for (const wp of SOHIL_MID_A_ROUTE) sohilWalked &&= await walkThrough(wp, 25_000, true);
    // Sprinting, the driver can run past a waypoint between two looks and reach it walking back south; the slide after
    // letting go then carries the player out of the site's inner part (seen at z −19.4). Walk in until stopped inside.
    for (let tries = 0; tries < 3 && sohilWalked; tries++) {
      sohilWalked = await walkTo(sohilA.center, onSohilA, 15_000, tries === 0);
      await sleep(400); // come to a stop
      if (onSohilA(await snap())) break;
    }
    s = await snap();
    check(
      'Sohil: walked from the spawn up the mid street, across the plaza and through the east alley onto site A',
      sohilWalked && onSohilA(s) && String(await text('bomb-status')).includes('A saytidasiz'),
      `x ${fmt(s.position.x)} z ${fmt(s.position.z)} · ${((Date.now() - sohilWalkStart) / 1000).toFixed(1)} s · ${await text('bomb-status')}`,
    );
    await page.keyboard.press('Digit5');
    await waitSnap((id) => {
      const w = window.__TACTICAL_DEBUG__.snapshot().weapon;
      return w?.id === id && !w.deploying;
    }, bombCfg.id, 3_000);
    await aimAtPoint({ x: sohilA.center.x, y: 0, z: sohilA.center.z - 2.5 });
    await page.mouse.down();
    await sleep(bombCfg.plantSeconds * 1000 + 500);
    await page.mouse.up();
    s = await snap();
    check(
      'Sohil: the bomb is planted on site A',
      s.bomb?.status === 'planted' && s.bomb.siteId === 'A' && s.match?.phase === 'planted',
      `${s.bomb?.status} ${s.bomb?.siteId} ${s.match?.phase}`,
    );
    await aimAtPoint({ x: sohilA.center.x + 10, y: 2, z: sohilA.center.z - 8 });
    await sleep(300);
    await page.screenshot({ path: join(artifactsDir, '27-sohil-site-a.png') });
    await page.keyboard.press('Escape');

    // ---- The arsenal (TASK 017, D-042): a weapon from every buy category; burst, pellets, automatic fire ----------
    // A fresh match: round 1 with the burst pistol (bought in the freeze time), round 2 with the heavy pistol, a grenade,
    // the shotgun and the submachine gun. Rounds, keys, prices, pellets and bursts all come from the game's own config.
    await page.goto(`${BASE}/play?mode=rounds&map=training&debug=1`);
    await page.getByTestId('play-button').waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForFunction(() => Boolean(window.__TACTICAL_DEBUG__), null, { timeout: 10_000 });
    const armsCfg = await page.evaluate(() => window.__TACTICAL_DEBUG__.config());
    const armsMenu = armsCfg.economy?.menu ?? [];
    const gunOf = (id) => armsCfg.arsenal.find((w) => w.id === id);
    const entryOf = (id) => armsMenu.find((item) => item.id === id);
    check(
      'the attackers\' menu has every category; the defenders\' rifle (M-4) has no key for them',
      new Set(armsMenu.filter((item) => item.keys.attack !== null).map((item) => item.category)).size === 5 &&
        entryOf('sunqor_m4')?.keys.attack === null && entryOf('sunqor_m4')?.keys.defense !== null,
      JSON.stringify(entryOf('sunqor_m4')?.keys),
    );
    /** B (if closed), the item's category, the item — as an attacker; true once the purchase is counted. */
    const buyFromMenu = async (id) => {
      const entry = entryOf(id);
      if (!entry || entry.keys.attack === null) return false;
      const before = (await snap()).economy?.purchases ?? 0;
      if (!(await snap()).economy?.menuOpen) await page.keyboard.press('KeyB');
      await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().economy?.menuOpen === true);
      await page.keyboard.press(`Digit${entry.categoryKey}`);
      await waitSnap((category) => window.__TACTICAL_DEBUG__.snapshot().economy?.menuCategory === category, entry.category);
      await page.keyboard.press(`Digit${entry.keys.attack}`);
      return waitSnap((n) => (window.__TACTICAL_DEBUG__.snapshot().economy?.purchases ?? 0) > n, before);
    };
    const closeBuyMenu = async () => {
      if ((await snap()).economy?.menuCategory) await page.keyboard.press('KeyB');
      if ((await snap()).economy?.menuOpen) await page.keyboard.press('KeyB');
      return waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().economy?.menuOpen === false);
    };
    const drawnWeapon = (id) =>
      waitSnap((wid) => {
        const w = window.__TACTICAL_DEBUG__.snapshot().weapon;
        return w?.id === wid && !w.deploying;
      }, id, 4_000);
    /** Aim at the sand a few metres ahead (nothing in the way), so every bullet and pellet leaves a mark. */
    const aimAtSand = async () => {
      const v = await snap();
      await aimAtPoint({ x: v.position.x - 5 * Math.sin(v.yaw), y: 0, z: v.position.z - 5 * Math.cos(v.yaw) });
    };
    await page.getByTestId('play-button').click();
    await page.waitForFunction(() => window.__TACTICAL_DEBUG__?.pointerLocked(), null, { timeout: 5_000 }).catch(() => {});
    const burstGun = gunOf('uchqun_p3');
    const armsStart = (await snap()).economy?.money ?? 0;
    const boughtBurst = (await buyFromMenu('uchqun_p3')) && (await drawnWeapon('uchqun_p3'));
    s = await snap();
    const burstMark = await page.getByTestId('hud-burst').textContent().catch(() => null);
    check(
      `pistols: the burst pistol is bought and drawn; the HUD marks its burst (×${burstGun?.burstShots})`,
      boughtBurst && s.weapon?.slot === 2 && s.economy?.money === armsStart - (entryOf('uchqun_p3')?.price ?? NaN) && burstMark === `×${burstGun?.burstShots}`,
      `${s.weapon?.id} · $${s.economy?.money} · ${burstMark}`,
    );
    await closeBuyMenu();
    await page.screenshot({ path: join(artifactsDir, '29-arsenal-burst-pistol.png') });
    await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'live', undefined, rules.freezeSeconds * 1000 + 2_000);
    await aimAtSand();
    let armsBefore = await snap();
    await page.mouse.down();
    await page.mouse.up();
    const burstDone = await waitSnap(
      ([n, shots]) => window.__TACTICAL_DEBUG__.snapshot().shotsFired >= n + shots,
      [armsBefore.shotsFired, burstGun?.burstShots ?? 0],
    );
    await sleep((burstGun?.fireIntervalSeconds ?? 0) * 1000 + 300);
    s = await snap();
    check(
      'one press of the burst pistol fires the whole burst — and no more',
      burstDone && s.shotsFired - armsBefore.shotsFired === burstGun?.burstShots && (armsBefore.weapon?.magazine ?? 0) - (s.weapon?.magazine ?? 0) === burstGun?.burstShots &&
        s.impacts - armsBefore.impacts === burstGun?.burstShots,
      `shots +${s.shotsFired - armsBefore.shotsFired}, marks +${s.impacts - armsBefore.impacts}, magazine ${s.weapon?.magazine}`,
    );
    await shootAllHeads(8);
    const armsRound2 = await waitSnap(
      () => {
        const match = window.__TACTICAL_DEBUG__.snapshot().match;
        return match?.round === 2 && match.phase === 'freeze' && match.score[0] === 1;
      },
      undefined,
      rules.roundEndSeconds * 1000 + 10_000,
    );
    check('the burst pistol wins round 1', armsRound2, JSON.stringify((await matchOf())?.score));
    const round2Money = (await snap()).economy?.money ?? 0;
    const boughtHeavyPistol = (await buyFromMenu('bars_d50')) && (await drawnWeapon('bars_d50'));
    const boughtGrenade = await buyFromMenu('guldurak_he');
    const boughtShotgun = (await buyFromMenu('tofon_d12')) && (await drawnWeapon('tofon_d12'));
    s = await snap();
    const spent = ['bars_d50', 'guldurak_he', 'tofon_d12'].reduce((sum, id) => sum + (entryOf(id)?.price ?? NaN), 0);
    check(
      'pistols, grenades, heavy: the heavy pistol replaces the burst pistol, a grenade, the shotgun drawn; each paid',
      boughtHeavyPistol && boughtGrenade && boughtShotgun && s.weapon?.slot === 1 && (s.grenades.guldurak_he ?? 0) >= 1 && s.economy?.money === round2Money - spent,
      `${s.weapon?.id} · HE ${s.grenades.guldurak_he} · $${s.economy?.money} (from $${round2Money}, spent ${spent})`,
    );
    await closeBuyMenu();
    await waitSnap(() => window.__TACTICAL_DEBUG__.snapshot().match?.phase === 'live', undefined, rules.freezeSeconds * 1000 + 2_000);
    await page.keyboard.press('Digit2');
    const heavyDrawn = await drawnWeapon('bars_d50');
    await aimAtSand();
    armsBefore = await snap();
    await page.mouse.down();
    await page.mouse.up();
    const heavyShot = await waitSnap((n) => window.__TACTICAL_DEBUG__.snapshot().impacts > n, armsBefore.impacts);
    s = await snap();
    check('the heavy pistol (slot 2) fires one round per click', heavyDrawn && heavyShot && s.shotsFired - armsBefore.shotsFired === 1, `shots +${s.shotsFired - armsBefore.shotsFired}`);
    await page.keyboard.press('Digit1');
    const shotgun = gunOf('tofon_d12');
    const shotgunDrawn = await drawnWeapon('tofon_d12');
    await aimAtSand();
    armsBefore = await snap();
    await page.mouse.down();
    await page.mouse.up();
    const pelletsLanded = await waitSnap(([n, pellets]) => window.__TACTICAL_DEBUG__.snapshot().impacts >= n + pellets, [armsBefore.impacts, shotgun?.pellets ?? 0]);
    await sleep(200);
    s = await snap();
    check(
      `the shotgun: one shell (one shot, one round) puts ${shotgun?.pellets} pellet marks in the sand`,
      shotgunDrawn && pelletsLanded && s.shotsFired - armsBefore.shotsFired === 1 && (armsBefore.weapon?.magazine ?? 0) - (s.weapon?.magazine ?? 0) === 1 &&
        s.impacts - armsBefore.impacts === shotgun?.pellets && (shotgun?.pellets ?? 0) > 1,
      `shots +${s.shotsFired - armsBefore.shotsFired}, marks +${s.impacts - armsBefore.impacts}`,
    );
    await page.screenshot({ path: join(artifactsDir, '30-arsenal-shotgun.png') });
    const boughtSmg = (await buyFromMenu('shamol_s5')) && (await drawnWeapon('shamol_s5'));
    await closeBuyMenu();
    const smg = gunOf('shamol_s5');
    await aimAtSand();
    armsBefore = await snap();
    await page.mouse.down();
    await sleep(500);
    await page.mouse.up();
    await sleep(200);
    s = await snap();
    const smgShots = s.shotsFired - armsBefore.shotsFired;
    check(
      'submachine guns: bought during the round, replaces the shotgun, fires while the button is held',
      boughtSmg && s.weapon?.slot === 1 && smgShots >= 4 && (armsBefore.weapon?.magazine ?? 0) - (s.weapon?.magazine ?? 0) === smgShots &&
        smgShots <= Math.ceil(0.7 / (smg?.fireIntervalSeconds ?? 1)) + 1,
      `${s.weapon?.id} · shots +${smgShots}, magazine ${s.weapon?.magazine}`,
    );
    await page.screenshot({ path: join(artifactsDir, '31-arsenal-smg.png') });
    await page.keyboard.press('Escape');

    // ---- An unknown map (TASK 013, D-038): the game's own error, nothing is loaded ----------------
    await page.goto(`${BASE}/play?map=nope&debug=1`);
    const mapAlert = page.getByTestId('pause-overlay').getByRole('alert');
    const mapAlertShown = await mapAlert.waitFor({ state: 'visible', timeout: 30_000 }).then(
      () => true,
      () => false,
    );
    const mapAlertText = mapAlertShown ? ((await mapAlert.textContent()) ?? '') : '';
    check(
      '/play?map=nope → "no such map" error, no game canvas',
      mapAlertText.includes("Bunday xarita yo'q") && (await page.getByTestId('game-canvas').count()) === 0,
      mapAlertText.slice(0, 120),
    );
    await page.screenshot({ path: join(artifactsDir, '21-unknown-map.png') });

    // ---- WebGL unavailable: the game's own error overlay, not Next's generic error page (BR-012) ----
    const noGl = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await noGl.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
        if (typeof type === 'string' && type.startsWith('webgl')) return null;
        return original.call(this, type, ...rest);
      };
    });
    const noGlPage = await noGl.newPage();
    await noGlPage.goto(`${BASE}/play`);
    const glAlert = noGlPage.getByTestId('pause-overlay').getByRole('alert');
    const glAlertShown = await glAlert.waitFor({ state: 'visible', timeout: 30_000 }).then(
      () => true,
      () => false,
    );
    const glAlertText = glAlertShown ? ((await glAlert.textContent()) ?? '') : '';
    check('WebGL unavailable → game error overlay', glAlertShown && glAlertText.includes("O'yinni yuklab bo'lmadi"), glAlertText.slice(0, 120));
    await noGlPage.screenshot({ path: join(artifactsDir, '05-webgl-error.png') });
    await noGl.close();

    check('no failed HTTP requests', failedRequests.length === 0, failedRequests.slice(0, 5).join(' | '));
    check('no console errors or unknown warnings', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | '));
    if (knownWarnings.length > 0) console.log(`INFO  known third-party warnings: ${knownWarnings.length} (see bug-report.md)`);
  } finally {
    await browser.close();
    server.kill('SIGTERM');
  }
};

try {
  await run();
} catch (error) {
  check('smoke run completed', false, error instanceof Error ? error.message : String(error));
}
const failed = results.filter((r) => !r.ok);
console.log(`\n[next ${MODE}] ${results.length - failed.length}/${results.length} checks passed. Screenshots: ${artifactsDir}`);
process.exit(failed.length === 0 ? 0 : 1);
