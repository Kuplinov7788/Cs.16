# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/), versiyalash: SemVer (`0.x` — prototip davri).

## [Unreleased]
- TASK 005 (audit tuzatishlari) — foydalanuvchi tasdig'ini kutmoqda. Ro'yxat: `bug-report.md`.

## [0.1.0] — 2026-12-14
### Added
- **Monorepo** (npm workspaces): `apps/web`, `packages/shared`, `packages/game-logic`, `packages/game-physics`;
  `apps/game-server` va `prisma` — reja (README). `scripts/check-boundaries.mjs` — import chegaralari tekshiruvi.
- **packages/shared:** `Vec3`/quaternion math, config (movement, physics, controls, mouse), Zod `userSettingsSchema`,
  `CharacterCollider` interfeysi, map tiplari (`collision`/`visible` flag'lari bilan).
- **packages/game-logic:** `stepMovement` (acceleration/deceleration, air control, walk/run/crouch, coyote time, jump buffer),
  `applyLookDelta` (yaw 360°, pitch ±89°, sensitivity, invert Y), "Training Yard" xaritasi, `validateMapDefinition`.
- **packages/game-physics:** `PhysicsWorld` (Rapier 0.21), `CharacterBody` (KCC), `FixedTimestep` (64 Hz),
  collision groups, `raycast` / `createProjectile` (CCD) / `createSensorBox`, `refreshQueries`.
- **apps/web:** Next.js 16 — bosh menyu (`/`) va o'yin (`/play`); R3F sahna (protsedural retro teksturalar, soyalar, sky, fog);
  React'siz `GameRuntime` va `InputManager` (Pointer Lock, raw mouse fallback); HUD (10 Hz); menyu overlay
  (sensitivity, invert Y, standart sozlamalar, fullscreen + Keyboard Lock); security header'lar; favicon.
- **Testlar:** 88 ta Vitest (unit + real Rapier integration) va 32 bandli brauzer smoke e2e (`next start` va `next dev`).

### Fixed (implementatsiya davomida, `qlindi.md` Q-006)
- Xarita yuklangach scene query'lar geometriyani ko'rmasligi (zero-dt step).
- Yerga tegib spawn bo'lganda KCC harakatni bloklashi (skin offset).
- KCC micro-stutter: 3.6% tick'da harakat yo'qolishi (yerda gravity push olib tashlandi).
- `trigger` ↔ `player` collision group xatosi; HUD 8.6 Hz → 10 Hz; three r187 shadow map warning; favicon 404.

### Known issues
- `bug-report.md` ga qarang (audit natijalari va ma'lum cheklovlar).

## [0.0.1] — 2026-12-14
### Added
- Loyiha hujjatlari: AI memory fayllari (12 ta), `docs/protocol.md`, game-server va prisma rejalari.
