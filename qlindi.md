# Qilindi — bajarilgan ishlar jurnali

> Faqat **haqiqatan bajarilgan va tekshirilgan** ishlar yoziladi. Har yozuvda: nima qilindi, fayllar, dalil (buyruq → natija).
> Yangi yozuv yuqoriga emas, **pastga** qo'shiladi. Eski yozuvlar o'chirilmaydi.

---

## S-001 · 2026-12-14 · Planning & Initialization

### Q-001 — Loyiha hujjatlari
- **Qilindi:** 12 ta hujjat yaratildi: `AI_MEMORY.md`, `MASTER_PROMPT.md`, `CLAUDE.md`, `AGY.md`, `AGENTS.md`, `task.md`,
  `qlindi.md`, `changelog.md`, `architecture.md`, `decisions.md`, `bug-report.md`, `next-session.md`.
  Qo'shimcha: `docs/protocol.md`, `apps/game-server/README.md`, `prisma/README.md`.
- **Mazmun:** stek (D-001), monorepo rejasi, import yo'nalishlari, protokol rejasi, task ro'yxati (Phase 0–9), qarorlar D-001…D-019.
- **Dalil:** fayllar repo'da; `MASTER_PROMPT.md` yagona asosiy manba, `CLAUDE.md`/`AGENTS.md`/`AGY.md` unga havola qiladi.
- **Gameplay:** hech qanday gameplay funksiyasi hali bajarilmagan.

### Q-002 — Monorepo arxitekturasi va dependency compatibility
- **Qilindi:** npm workspaces (`apps/web`, `packages/shared`, `packages/game-logic`, `packages/game-physics`);
  `apps/game-server` va `prisma` — faqat README reja (D-015). `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`,
  `verbatimModuleSyntax`). `docs/protocol.md` — client ↔ server protokol rejasi. `scripts/check-boundaries.mjs`.
- **Dependency:** barcha paketlar peer konfliktsiz o'rnatildi (`npm install`: 448 paket). TypeScript 6.0.3 tanlandi
  (`latest` = 7.0.2 native; `eslint-config-next@16.5.1` peer: `typescript <6.1.0` — D-003 tasdiqlandi).
  Prisma `latest` = 8.0.0-rc → 7.10.x rejalashtirildi. Colyseus 0.18 Node ≥22 talab qiladi (lokal Node 26.11.1).
- **Dalil:** `npm run check:boundaries` → "passed: 69 files, 8 rules"; ataylab qo'yilgan 3 ta buzilish (game-logic → game-physics,
  runtime → react, runtime → `@/stores`) skript tomonidan ushlandi (exit 1), keyin o'chirildi.

### Q-003 — TASK 001: Initial 3D FPS prototype
- **Qilindi:** Next.js 16 app: `/` (bosh menyu, Framer Motion), `/play` (o'yin). R3F sahna: "Training Yard" xaritasi
  (yer, perimetr devorlari, yashiklar, ustun, L-devor, beton maydoncha, ramp va zinapoyali platformalar, cho'kib o'tiladigan tunnel),
  protsedural retro teksturalar (D-016), hemisphere + directional (soya) yorug'lik, drei `Sky`, fog. First-person kamera,
  spawn nuqta, Pointer Lock (bosish → lock, Esc → menyu), HUD (crosshair, tezlik, holat, sirt, FPS).
- **Fayllar:** `apps/web/src/app/*`, `src/components/{game,hud,menu}/*`, `src/game/render/*`, `packages/game-logic/src/maps/*`.
- **Dalil:** `npm run build` → ✓ (routes `/`, `/play`, `/icon.svg`); e2e: WebGL2 canvas 1280×720, pointer lock olindi,
  HUD va crosshair ko'rinadi, skrinshot vizual tekshirildi (`artifacts/e2e/03-in-game.png`: teksturalar, soyalar, 60 FPS).

### Q-004 — TASK 002: Player controller
- **Qilindi:** controller React'dan mustaqil: `game-logic/movement/stepMovement.ts` (sof funksiya) + `apps/web/src/game/runtime/GameRuntime.ts`
  + `src/game/input/InputManager.ts`. Acceleration 45 m/s², deceleration 35 m/s², air control 12 m/s² (momentum saqlanadi),
  walk 4.2 / run 6.4 / crouch 2.0 m/s, crouch'da collider 1.8 → 1.2 m va kamera 1.62 → 1.02 m silliq (9/s), ship ostida turib bo'lmaydi,
  coyote time 0.1 s, jump buffer 0.12 s, yaw 360° erkin, pitch ±89°, sensitivity 0.1–5 (UI slider, localStorage, Zod validatsiya),
  invert Y, key binding'lar `shared/config/controls.ts` da (Crouch: Ctrl + C, D-010), fullscreen + Keyboard Lock tugmasi.
- **Dalil:** game-logic unit testlari (28) — tezliklar, diagonal normalizatsiya, decel, wall, jump balandligi, no double jump,
  coyote, buffer, fall cap, crouch ceiling, look clamp/sensitivity/invert. E2E (real Chrome): walk max **4.200 m/s**, sprint **6.400 m/s**,
  W → Δz 4.30 m/~1 s, A/D strafe, decel → 0, Ctrl va C → ko'z 1.020 m / qaytib 1.620 m, sichqoncha 200 px → yaw −0.440 rad
  (= 200 × 0.0022), pitch −1.553 rad (−89°) da to'xtadi, sensitivity 2.50 reload'dan keyin saqlandi, buzilgan localStorage → 1.00.
- **Avtomatik tekshirilmagan:** real sichqoncha "hissi" (DPI, macOS acceleration), `unadjustedMovement` qo'llab-quvvatlanishi
  har brauzerda, Keyboard Lock (headless'da fullscreen tekshirilmadi).

### Q-005 — TASK 003: Physics system (Rapier)
- **Qilindi:** `packages/game-physics`: `initPhysics` (idempotent), `PhysicsWorld` (map → static colliderlar, surface materiallar,
  `raycast`, `createProjectile` (CCD), `createSensorBox`, `refreshQueries`, `dispose`), `CharacterBody` (KCC: slope 46°/30°,
  autostep 0.4 m, snap 0.3 m, ceiling/wall aniqlash, ground probe → surface), `FixedTimestep` (64 Hz, max 8 sub-step,
  0.25 s clamp), `collisionGroups` (6 layer + preset'lar). Safety net: `killY` dan pastda → respawn. Barcha qiymatlar `shared/config`.
- **Dalil:** game-physics testlari (34, real Rapier, Node): yerdan o'tmaydi (5 s), 80 m/s tushishda tunneling yo'q, devor to'xtatadi va
  sirpanish, 1 m yashik bloklaydi, 0.3 m pog'ona, 18° ramp chiqiladi / 60° chiqilmaydi, ceiling, crouch tunnel, stance oyoqni saqlaydi,
  surface (sand → concrete), replay, teleport, dispose, granata sakraydi va to'xtaydi, CCD (120 m/s, 10 sm devor), sensor,
  timestep FPS'dan mustaqil (30/60/75/144/240), groups matritsasi. Runtime integration (13): zinapoya/ramp → 2 m platforma,
  tunnel, perimetr devori, killY respawn, kamera ko'z balandligi, 10 Hz HUD, dispose.

### Q-006 — Implementatsiya paytida topilgan va tuzatilgan xatolar (o'lchov bilan)
| # | Muammo | Dalil | Yechim |
|---|---|---|---|
| 1 | Xarita yuklangach raycast `null` | test: "raycast sees map geometry…" yiqildi | zero-dt step `refreshQueries()` (D-022) |
| 2 | Yerga tegib spawn → harakat bloklandi | debug: y = −0.032, applied Δz = 0 | `skinWidth` offset (D-021) |
| 3 | KCC micro-stutter | 14/384 tick (3.6%) harakat yo'qoldi | yerda gravity push yo'q (D-020) → 0/384, regression test |
| 4 | Zinapoyada qotish | runtime: 3 s da max y 1.635 / 2.0 m | clip ramp (D-023), BR-003 ochiq |
| 5 | `trigger` ↔ `player` group ta'sir qilmasdi | test: groups matritsasi yiqildi | player filter'ga `TRIGGER` qo'shildi |
| 6 | HUD 10 Hz o'rniga ~8.6 Hz | test: 60 kadrda 8 snapshot | timer epsilon + qoldiqni saqlash |
| 7 | Lint: hook qaytargan `camera` mutatsiyasi | `react-hooks/immutability` | kamera `useFrame` state'idan olinadi |
| 8 | three r187: `PCFSoftShadowMap` olib tashlangan | manba: `WebGLShadowMap.js:101` | `shadows="percentage"` (D-024) |
| 9 | Favicon 404 | e2e konsol | `src/app/icon.svg` |

### Q-007 — Yakuniy tekshiruv natijalari (2026-12-14)
| Buyruq | Natija |
|---|---|
| `npm run check:boundaries` | ✅ 69 fayl, 8 qoida |
| `npm run typecheck` | ✅ 4 workspace, 0 xato |
| `npm run test` | ✅ 88/88 (shared 13, game-logic 28, game-physics 34, web 13) |
| `npm run lint` | ✅ 0 xato, 0 warning |
| `npm run build` | ✅ Next.js 16.5.1 (Turbopack) |
| `npm run test:e2e` (next start) | ✅ 32/32 |
| `npm run test:e2e:dev` (next dev, StrictMode) | ✅ 32/32 |
| Konsol | 0 error; faqat ma'lum uchinchi tomon warning: `THREE.Clock` (BR-004) |

### Q-008 — TASK 004: Mustaqil audit (Senior Code Review)
- **Qilindi:** mustaqil reviewer agent (faqat o'qish) 14 soha bo'yicha audit qildi; kod o'zgartirilmadi (MASTER_PROMPT §4.12).
  Agent `check:boundaries`, `typecheck`, `test` (88), `lint` ni qayta ishga tushirdi — hammasi o'tdi.
- **Natija:** Critical 0 · High 1 · Medium 6 · Low 11 → `bug-report.md` (BR-001 … BR-018).
- **Asosiy sessiya qayta tekshirdi (2026-12-14):**
  - BR-008: `node -e "import('@tactical/shared')"` → `ERR_UNSUPPORTED_DIR_IMPORT`; `@tactical/game-physics` → `ERR_MODULE_NOT_FOUND` ✅ tasdiqlandi.
  - BR-002: 60° qiyalik probe → state tezligi 4.20 m/s, haqiqiy 0.002 m/s ✅; 1 m yashik bilan takrorlanmadi (tezlik 0).
  - BR-005: ship 1.835 m → turdi, 1 s da 0.033 m siljidi (qotdi); 1.845 m → 4.037 m ✅.
  - BR-010: respawn kadrida alpha = −1, keyingi kadr 0 tick ✅.
  - BR-009: `check-boundaries.mjs:90` relative importni o'tkazib yuboradi ✅ (kod o'qildi).
  - BR-001, BR-013: **plausible** — real sichqoncha / brauzer bilan tasdiqlash kerak.
- **Tuzatishlar:** TASK 005 (`task.md` 005.1–005.12) — **foydalanuvchi tasdig'ini kutmoqda**, hali hech biri bajarilmagan.
