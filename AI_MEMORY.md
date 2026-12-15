# AI_MEMORY — CS Tactical FPS

> Loyihaning **hozirgi holati** uchun yagona manba. Har sessiya oxirida yangilanadi.
> Eski sessiyalar tarixi pastdagi "Sessiyalar tarixi" bo'limida saqlanadi (o'chirilmaydi).

## Hozirgi holat (2026-12-15, S-003 yakuni)

- **Versiya:** 0.2.0 — single-player harakat/fizika + qurollar (otish, ammo, reload, almashtirish, mashq nishonlari).
- **Faza:** Phase 2 (Weapons & combat). Bo'linish tasdiqlangan (2026-12-15): TASK 006 ✅ · 007 hitbox/HP/armor/o'lim/kill feed ·
  008 scope/pichoq/qurol modeli · 009 granatalar.
- **Ochiq (TASK 005 qoldig'i):** BR-003 (autostep hitch), BR-008 (server uchun packages yuklash — qaror), BR-015 (nonce'li CSP),
  BR-016 (tooling). Tafsilot: `bug-report.md` → "Ochiq".
- **Keyingi:** TASK 007 (`next-session.md`).
- **Repo:** `~/Desktop/counter 1.6`, git `main`, remote yo'q.

### Nima ishlaydi (dalil: `qlindi.md` Q-003…Q-007)
- `/` bosh menyu, `/play` — "Training Yard" xaritasi: devorlar, yashiklar, ramp, zinapoya (clip ramp), crouch tunnel, beton maydoncha.
- WASD, Shift (yugurish), Ctrl yoki C (cho'kish), Space (sakrash), sichqoncha (Pointer Lock), Esc (menyu).
- Acceleration/deceleration, air control, coyote time, jump buffer, crouch'da kamera balandligi silliq, ship ostida turib bo'lmaydi.
- Rapier KCC: devor/yashik/yer collision, slope, snap-to-ground, surface detection, killY respawn.
- Menyu: sensitivity (0.1–5), invert Y, standart sozlamalar, fullscreen + Keyboard Lock; sozlamalar localStorage'da (Zod).
- O'yin boshlangach sahifadan chiqishda tasdiq (`beforeunload`, Ctrl+W himoyasi); WebGL bo'lmasa o'yinning o'z xato oynasi.
- Xavfsizlik header'lari: CSP (nonce'siz), HSTS, nosniff, X-Frame-Options; debug hook faqat `?debug=1`.
- Render: shadow map bir marta; menyu ochiqligida 10 FPS (D-027).
- HUD: crosshair (hit marker), tezlik, holat, sirt, oxirgi zarba, qurol/ammo paneli, FPS (10 Hz).
- **Qurollar (D-028):** Lochin AR-7 (avtomat, slot 1) va Qalqon P-9 (to'pponcha, slot 2); chap tugma — otish, R — reload, 1–5 — slot,
  Q — oldingi qurol; spread (harakat/havo/cho'kish), recoil pattern + tiklanish, deploy vaqti, qurol bilan sekinroq yurish.
- 3 ta mashq nishoni (hitbox + player clip, tekkanda chaqnaydi), devor/yerdagi o'q izlari.
- Physics API: `castBullet` (hitscan), `createHitbox`, `createPlayerClip`, `createProjectile` (granata, CCD), `createSensorBox` (bombsite/buy zone).

### Nima YO'Q (hali qilinmagan)
Bosh/tana/oyoq hitbox'lari, HP/armor/o'lim, kill feed, scope, pichoq, first-person qurol modeli, granatalar, bomba, raundlar, iqtisod, jamoalar, bot AI, multiplayer (game-server), DB/Prisma,
akkaunt, private room, do'stlar, ovoz, ikkinchi/uchinchi xaritalar, key rebinding UI, crouch-jump.

### Tekshiruv (oxirgi ishga tushirish: 2026-12-15)
`check:boundaries` ✅ (90 fayl) · `typecheck` ✅ · `test` ✅ 143/143 · `lint` ✅ · `build` ✅ · `test:e2e` ✅ 46/46 · `test:e2e:dev` ✅ 46/46.

## Loyiha qisqacha
- Brauzerda ishlaydigan 3D tactical FPS, 5v5, bomba qo'yish/zararsizlantirish, pul iqtisodi, 15 raund, bot AI,
  internet multiplayer, private xonalar, do'st taklifi.
- Stek: Next.js 16 + TS 6, R3F 9 + three r187 + drei 10, Rapier 0.21 (`-compat`), Zustand 5, Tailwind 4, Framer Motion,
  Zod 4; reja: Colyseus 0.18, PostgreSQL + Prisma 7.10.
- Kontent original (D-009): jamoalar — Hujumchilar / Himoyachilar; xaritalar — original layout; o'yin ichidagi nom "TACTICAL FPS".

## Kod xaritasi (qayerda nima)
| Joy | Mazmun |
|---|---|
| `packages/shared/src/config/` | **Barcha** tuning qiymatlari: movement, physics, controls, mouse, render, weapons, targets, settings (Zod) |
| `packages/game-logic/src/movement/stepMovement.ts` | Harakat modeli (sof funksiya, client + kelajakda server) |
| `packages/game-logic/src/weapons/` | `stepWeapons` (otish/ammo/reload/almashtirish/recoil), `resolveShot`, spread, deterministik hash |
| `packages/game-logic/src/maps/trainingGround.ts` | Xarita ma'lumoti + `TRAINING_GROUND_LANDMARKS` (testlar uchun) |
| `packages/game-physics/src/PhysicsWorld.ts` | Rapier world, map colliderlar, query/projectile/sensor API |
| `packages/game-physics/src/CharacterBody.ts` | KCC capsule, stance, surface probe |
| `apps/web/src/game/runtime/GameRuntime.ts` | O'yin sikli (fixed 64 Hz), qurollar, nishonlar, o'q izlari, kamera (interpolatsiya + recoil), HUD snapshot |
| `apps/web/src/game/input/InputManager.ts` | Klaviatura/sichqoncha (tugmalar `Mouse<n>`), edge'lar, Pointer Lock |
| `apps/web/src/components/game/` | R3F: `GameShell`, `GameCanvas`, `MapView`, `Lighting`, `FirstPersonCamera`, `TargetsView`, `ImpactMarks` |
| `apps/web/src/game/runtime/movementPhysics.test.ts` | game-logic + real Rapier integratsiya testlari (qiyalik, ship) |
| `apps/web/e2e/smoke.mjs` | Brauzer smoke test (`?debug=1` hook orqali), 46 tekshiruv |

## Muhim tuzoqlar (keyingi AI uchun)
- **Rapier query'lar faqat `step()` dan keyin yangi geometriyani ko'radi** → yangi collider'dan keyin `refreshQueries()` (D-022).
- **Yerda gravity push berma** — KCC harakatni yutadi (D-020). Capsule oyoqdan `skinWidth` yuqorida (D-021).
- **Zinapoyaga autostep'ga ishonma** — clip ramp ishlat (`visible: false` solid, D-023).
- **`shadows={true}` yozma** — `shadows="percentage"` (D-024).
- **Har tick:** barcha `CharacterBody.move()` → bitta `PhysicsWorld.step()`.
- `apps/web/src/game/{runtime,input}` ichida React/three/zustand import qilinmaydi — `check:boundaries` ushlaydi.
- `apps/web/AGENTS.md` ni Next.js o'zi yaratadi (D-025) — o'chirma.
- Dinamik soya tashlovchi qo'shsang (o'yinchi, granata) — statik shadow map'ni qayta ko'r (D-027).
- E2E'da pointer lock'dan keyingi UI'ni darhol o'qima — kut (`becomesVisible`), aks holda flaky (BR-019).
- Ichki paketlar bir-biriga `"*"` bilan bog'langan; versiya: `npm version X --workspaces --include-workspace-root --no-git-tag-version`.
- **Qurollar (D-028):** spread'da `Math.random` ishlatma — `hashUnit(seed, shotIndex, salt)`; o'q joriy recoil bo'yicha, kick keyingi o'qqa.
  Yangi qurol — faqat `WEAPONS` ga ma'lumot (validator testdan o'tishi shart). Tezlik testlarida `speedScale` ni hisobga ol.
- `InputManager` edge'lari faqat `EDGE_ACTIONS` uchun yoziladi; sichqoncha tugmasi faqat pointer lock'da (qulflovchi klik otmaydi).
- Komponent fayllaridan komponent bo'lmagan narsa eksport qilma (Fast Refresh) — ma'lumotni `game/render/*.ts` ga chiqar.
- `Color.set('#hex')` allaqachon chiziqli fazoga o'tkazadi — vertex rang uchun `convertSRGBToLinear()` qo'shma.

## Muhim fayllar
| Fayl | Nima uchun |
|---|---|
| `MASTER_PROMPT.md` | Qoidalar va ish jarayoni (asosiy manba) |
| `task.md` | Barcha vazifalar (checkbox) |
| `qlindi.md` | Bajarilgan ishlar jurnali (dalil bilan) |
| `architecture.md` | Modullar, import yo'nalishlari, protokol, xavfsizlik, dependency jadvali |
| `decisions.md` | Qarorlar D-001 … D-028 |
| `bug-report.md` | Audit natijalari va ochiq muammolar |
| `next-session.md` | Keyingi qadam |

## Sessiyalar tarixi
- **S-001 (2026-12-14):** loyiha hujjatlari yaratildi (planning) → monorepo arxitekturasi → TASK 001–003
  (o'ynaladigan prototip, 88 test, e2e 32/32) → mustaqil audit (TASK 004) → sessiya yakuni.
- **S-002 (2026-12-15):** TASK 005 — audit tuzatishlari: BR-001, 002, 005, 007, 009–014, 017 tuzatildi, BR-015 qisman,
  flaky e2e (BR-019) tuzatildi; 0.1.1; testlar 88 → 99, e2e 32 → 36. Ochiq: BR-003, 008, 015 (nonce), 016.
- **S-003 (2026-12-15):** Phase 2 bo'linishi tasdiqlandi → TASK 006 (qurol tizimi asosi): config, sof `stepWeapons`, hitscan,
  `PLAYER_CLIP`, nishonlar, HUD, o'q izlari; 143 test, e2e 46/46; 0.2.0.
