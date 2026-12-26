# Qilindi — bajarilgan ishlar jurnali

> Faqat **haqiqatan bajarilgan va tekshirilgan** ishlar yoziladi. Har yozuvda: nima qilindi, fayllar, dalil (buyruq → natija).
> Yangi yozuv yuqoriga emas, **pastga** qo'shiladi. Eski yozuvlar o'chirilmaydi.

---

## S-001 · 2026-12-14 · Planning, prototip (TASK 001–003), audit (TASK 004)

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

---

## S-002 · 2026-12-15 · TASK 005 — audit tuzatishlari (0.1.1)

### Q-009 — Boshlash asosi
- S-001 oxirida savol berildi: "TASK 005 dan boshlaymi yoki darhol TASK 006 ga o'taymi?" (tavsiya — TASK 005, BR-001 dan).
  Foydalanuvchi javobi: **"davom et"** → tavsiya etilgan yo'l (TASK 005) tanlandi deb talqin qilindi.
- Usul: har topilma uchun avval xatoni takrorlaydigan test yozildi va **qizil** ko'rildi, keyin bitta tuzatish, keyin yashil.

### Q-010 — Tuzatilgan topilmalar (dalil bilan)
| BR | Tuzatish | Qizil → yashil dalil | Commit |
|---|---|---|---|
| BR-001 (High) | Spike filtri faqat lock'dan keyin 100 ms (`lockSpikeWindowMs`), `InputManager` ga `now` (test uchun) | flick: `dx 30` → `dx 630` (`InputManager.test.ts`) | `a524015` |
| BR-002 | Kontakt normal.y < cos(46°) → devor (`CharacterBody`) | 60° qiyalik: tezlik 4.2 → < 0.1 m/s (`movementPhysics.test.ts`); `hitWall` false → true | `a524015` |
| BR-005 | `canStand` capsule tepasi feet + 1.84 m | ship 1.81 m: oldin turib 0.11 m/s da qotdi → endi cho'kkan holda ~2 m/s | `a524015` |
| BR-010 | `FixedTimestep.reset()` advance ichida kadrni tugatadi | alpha −1 → 0, keyingi kadr 0 → 1 tick | `a524015` |
| BR-017 | `v₀ = sqrt(2gh) − g·dt/2` | apex 1.101 m (±1% testida FAIL) → ±1% ichida | `a524015` |
| BR-007 | `beforeunload` o'yin boshlangach | e2e: tuzatishsiz "no dialog" FAIL → PASS | `9c2cba1` |
| BR-009 | `check-boundaries` relative importni resolve qiladi (`relativeRoots`) | 3 ta ataylab qo'yilgan buzilish ushlandi, keyin o'chirildi | `9c2cba1` |
| BR-011 | `memo(GameCanvas)` | kod (faqat `paused` prop o'tadi) | `9c2cba1` |
| BR-012 | `CanvasErrorBoundary` | e2e WebGL'siz kontekst: tuzatishsiz FAIL → o'yin xato oynasi; skrinshot `05-webgl-error.png` | `9c2cba1` |
| BR-013 | `pointerlockerror` → menyuda xabar | unit test qizil → yashil | `9c2cba1` |
| BR-014 | Statik shadow map, pauzada 10 FPS (D-027) | o'lchov (headless Chrome): draw call/kadr 54 → 28; pauza 60 → 10 FPS; simulyatsiya 64 tick/s | `e063a81` |
| BR-015 (qisman) | CSP (Next.js "Without Nonces" + `'wasm-unsafe-eval'`), HSTS, `?debug=1` aniq | e2e header tekshiruvi; `'wasm-unsafe-eval'` olib tashlansa o'yin yuklanmaydi → CSP amal qiladi | `5a459aa` |

### Q-011 — Yo'l-yo'lakay topilgan va tuzatilgan
- **BR-019 (flaky e2e):** pointer lock'dan keyingi UI darhol o'qilardi; eski kodda ham takrorlandi. Dalil: `2.50 (first read 1.00)`.
  Shart kutiladigan qilindi → `next start` 5/5, `next dev` o'tdi. (`9c2cba1`)
- **Ichki paket versiyalari:** `npm version 0.1.1` dan keyin `"@tactical/*": "0.1.0"` aniq versiyalari `npm ls` da invalid bo'ldi →
  `"*"` ga o'tkazildi, `npm install`, `npm ls` toza.

### Q-012 — Yakuniy tekshiruv (2026-12-15)
| Buyruq | Natija |
|---|---|
| `npm run verify` | ✅ exit 0 — boundaries 75 fayl / 8 qoida, typecheck, build |
| `npm run test` | ✅ 99/99 (web 21, shared 13, game-logic 28, game-physics 37) — S-001 da 88 |
| `npm run lint` | ✅ 0 |
| `npm run test:e2e` (next start) | ✅ 36/36 (yangi: beforeunload ×2, WebGL xato oynasi, CSP/HSTS) |
| `npm run test:e2e:dev` | ✅ 36/36 |
| Konsol | 0 error; ma'lum warning faqat `THREE.Clock` (BR-004) |
- **Ochiq qoldi:** BR-003, BR-008 (qaror), BR-015 (nonce'li CSP), BR-016, kuzatiladiganlar BR-004/006/018.
- **Avtomatik tekshirilmagan:** real sichqoncha bilan flick (BR-001), real brauzerda Ctrl+W dialogi (e2e reload bilan tekshirildi).

## S-003 · 2026-12-15 · TASK 006 — qurol tizimi asosi (0.2.0)

### Q-013 — Boshlash asosi
- Foydalanuvchi: "ok endi keyingilariga o't" — "Phase 2 ni shu 4 ta taskka bo'lib, TASK 006 dan boshlaymi?" savoliga javob.
  Bo'linish tasdiqlandi: 006 qurol asosi · 007 hitbox/HP/armor/o'lim/kill feed · 008 scope/pichoq/qurol modeli · 009 granatalar.
- Reja `task.md` da 006.1–006.7 ga bo'lindi; arxitektura qarori D-028.

### Q-014 — Bajarilgan ishlar (dalil bilan)
| Qadam | Nima | Dalil | Commit |
|---|---|---|---|
| 006.1 | `shared`: `WeaponDefinition` + validator, 2 original qurol, `WeaponInput`, `HitscanWorld`, nishon config, `MapDefinition.targets`, boshqaruv (Mouse0, R, 1–5, Q) | shared testlar 13 → 19 | `cab14aa` |
| 006.2 | `game-logic`: `stepWeapons`, `resolveShot`, spread (deterministik hash), recoil, `stepMovement(…, speedScale)` | 20 ta yangi unit test (10 o'q/s, semi, reload, deploy, spread, recoil, falloff); mutatsiya: interval 0.1 → 0.09 qilinganda 2 test qizil | `cab14aa` |
| 006.3 | `game-physics`: `PLAYER_CLIP` layer, `createHitbox`, `createPlayerClip`, `castBullet` | 4 ta real Rapier testi (target id, devor to'sadi, clip o'yinchini to'sadi/o'qni o'tkazadi, dispose) + group matritsasi | `7226acb` |
| 006.4 | Training Yard: 3 nishon (z = −14 / −18 / −22), validatsiya (dublikat, solid ichida, killY) | maps testi | `7226acb` |
| 006.5 | Runtime + input: qurol tick'da, nishon hitbox/clip, o'q izlari ring buffer, kamera recoil, HUD/debug snapshot; `Mouse<n>` tugmalari, edge'lar | runtime 6 + input 5 yangi test (real Rapier: spawn'dan o'q o'rtadagi nishonga tegadi, burilsa boshqasiga); mutatsiya: pointer lock tekshiruvi olib tashlansa 1 test qizil | `4681eae` |
| 006.6 | Render/UI: nishon maketi (bitta mesh, hit flash), `InstancedMesh` o'q izlari, ammo paneli, reload yozuvi, oxirgi zarba, hit marker, boshqaruv ro'yxati | `targetModel` testi (maket hitbox ichida); skrinshotlar (quyida) | `4681eae` |
| 006.7 | E2E: +10 tekshiruv (qulflovchi klik otmaydi, HUD 30/90, klik → 29 va nishonga tegish, hit marker, spray + recoil, devordagi iz, recoil qaytishi, R reload, 2 → to'pponcha, Q → avtomat); tezlik tekshiruvlari × `speedScale` | `test:e2e` 46/46, `test:e2e:dev` 46/46 | `4681eae` |

### Q-015 — Yo'l-yo'lakay topilgan va tuzatilgan (commit'dan oldin)
- **Draw call regressiyasi:** probe (headless Chrome) 28 → 52 draw call/kadr ko'rsatdi (3 nishon × 8 bo'lak). Bo'laklar vertex rangli bitta
  geometriyaga birlashtirildi (`mergeGeometries`) → **31**. Ranglar: `Color.set` allaqachon sRGB → linear (tekshirildi: `#b3` → 0.451),
  ikkinchi konversiya qo'shilmadi.
- **Fast Refresh:** `TargetsView.tsx` dan komponent bo'lmagan eksport → ma'lumot `game/render/targetModel.ts` ga ko'chirildi.
- **Lint:** `useMemo` bog'liqligi har render'da yangi `[]` → doimiy `NO_TARGETS`.
- **Edge'lar:** barcha bosilgan tugmalar edge sifatida to'planib qolmasligi uchun faqat `EDGE_ACTIONS` yoziladi.
- Vizual tekshiruv (scratch probe skrinshotlari): qumdagi o'q izlari ko'rinadi; nishon tekkanda chaqnaydi; HUD "Zarba 31 · 8.4 m".

### Q-016 — Yakuniy tekshiruv (2026-12-15)
| Buyruq | Natija |
|---|---|
| `npm run verify` | ✅ exit 0 — boundaries 90 fayl / 8 qoida, typecheck, test, build |
| `npm run test` | ✅ 143/143 (web 34, shared 19, game-logic 49, game-physics 41) — S-002 da 99 |
| `npm run lint` | ✅ 0 |
| `npm run test:e2e` (next start) | ✅ 46/46 |
| `npm run test:e2e:dev` | ✅ 46/46 |
| Konsol | 0 error; ma'lum warning faqat `THREE.Clock` (BR-004) |
| Render (probe) | draw call/kadr 31 (S-002 da 28; +3 nishon) |
- **Avtomatik tekshirilmagan:** real sichqoncha bilan recoil hissi va qurol balansi (o'yin sinovida sozlanadi), turli brauzerlar.
- **Ma'lum cheklovlar (D-028):** o'q boshlanishi tick pozitsiyasida (kamera interpolatsiyalangan, ≤ 1 tick); first-person qurol modeli va
  otish ovozi/muzzle flash yo'q (TASK 008); nishon bitta hitbox (TASK 007 da bosh/tana/oyoq).

## S-004 · 2026-12-16 · TASK 007 — hitbox zonalari, HP/zirh, nishon o'limi, kill feed (0.3.0)

### Q-017 — Boshlash asosi
- Foydalanuvchi: **"ishni davom et"**. `next-session.md` dagi keyingi vazifa — TASK 007 (Phase 2 bo'linishi S-003 da tasdiqlangan).
- Boshlang'ich holat: `npm run verify` ✅ (boundaries 90 fayl, test 143/143, build). Reja `task.md` 007.1–007.6; qaror D-029.
- Texnik tanlovlar (o'zim qildim, D-029 da asoslangan): 4 zona (qorin — janr standarti, zirh qamrovi uchun kerak); o'yinchi
  o'limi + spectator kamera Phase 5 ga (hozir o'yinchiga zarar beradigan manba yo'q — MASTER_PROMPT §4.7).

### Q-018 — Bajarilgan ishlar (dalil bilan)
| Qadam | Nima | Dalil | Commit |
|---|---|---|---|
| 007.1 | `shared`: `HitZone`, `DEFAULT_COMBAT_CONFIG` + validator, `armorPenetration` (AR-7 0.77, P-9 0.52), nishon zonalari maketi (`validateZoneBoxes`), `respawnSeconds` 3, `TargetSpawn.armor/helmet`, render config (yiqilish/kill feed vaqtlari) | shared testlar 19 → 27 | `a8a240e` |
| 007.2 | `game-logic/combat`: `createHealthState`, `isZoneProtected`, `applyDamage`; `resolveShot` zona multiplikatori + `ignoreTargetId`; xarita zirhni tekshiradi; nishonlar: yaqin — zirhsiz, o'rta — zirh + dubulg'a, uzoq — zirh | game-logic 49 → 64 (zirh sinishi, dubulg'a, oyoq, o'lim bir marta, invariantlar 200 zarbada, balans) | `a8a240e` |
| 007.3 | `game-physics`: hitbox `zone`, `setEnabled`, nur predicate'i (o'chirilgan hitbox va o'q egasi) | 41 → 45; Rapier probe: `setEnabled(false)` dan keyin step'siz nur hali **tegadi**, step'dan keyin tegmaydi → predicate; mutatsiya: predicate olib tashlansa 2 test qizil | `a8a240e` |
| 007.4 | Runtime: zonali hitbox'lar (yaw bilan aylantirilgan), HP/zirh, o'lim → hitbox'lar o'chadi, 3 s respawn (step'dan oldin), `onKill`, HUD/debug maydonlari | web 34 → 38 (real Rapier: dubulg'a 1-o'qdan saqlaydi, 2-o'q o'ldiradi, o'q o'lik tanadan o'tib devorga tegadi, respawn ±1 tick, yaqin nishon bitta o'q bilan, ko'krak/qorin/oyoq + zirh); mutatsiya: o'limda hitbox o'chirilmasa 1 test qizil | `a8a240e` |
| 007.5 | Render: maket zonalar bo'yicha (zirh plitalari, dubulg'a), stand alohida, orqaga yiqilish (pivot yer sathida), respawn'da turish, soya faqat harakatda qayta chiziladi; HUD: zona, nishon HP/zirh qatori, kill feed, hit marker turlari; store testlari | `targetModel.test` 6 (har bo'lak o'z zonasi ichida, 0–90° da yerga kirmaydi), `hudStore.test` 2; web jami 44 | `2a5bd36` |
| 007.6 | E2E: +7 tekshiruv (boshga tegish + dubulg'a, HUD zona/HP/zirh + headshot marker, 2-o'q o'ldiradi, kill feed matni, kill marker + "yiqildi", respawn, kill feed yo'qoladi) | `test:e2e` 53/53 (3 marta), `test:e2e:dev` 53/53 | `2a5bd36` |

### Q-019 — Yo'l-yo'lakay topilgan va tuzatilgan (commit'dan oldin)
- **Runtime testi "qorin" o'rniga "ko'krak" ko'rsatdi:** o'q umuman tegmagan, oxirgi hodisa eski edi. Sabab — spawn'dan qaraganda 1.2 m
  `cover-wall` uzoq nishonning qorni/oyog'ini to'sadi (geometriya bo'yicha hisob: z = −10 da nur balandligi 1.13 m). Test o'yinchini
  devor oldiga ko'chiradi va har o'q yangi hodisa berganini tekshiradi. O'yin xatosi emas (realistik to'siq).
- **`task.md` tuzilishi:** Phase 2 umumiy ro'yxati TASK 006 sarlavhasi ostida edi → alohida "Phase 2 — funksiyalar ro'yxati".
- **`architecture.md` noaniqligi:** §6 da `intersectsShape` mavjud API deb yozilgan edi; kodda yo'q (`grep`: faqat `CharacterBody`
  ichida Rapier `intersectionWithShape`) → hujjat tuzatildi.

### Q-020 — Vizual va performance tekshiruv (scratch probe, headless Chrome)
- Yaqindan skrinshotlar (o'yinchi devor oldida): uch nishon — zirhsiz / yashil zirh + dubulg'a / faqat zirh; yaqin nishon boshiga
  o'q → orqaga yiqildi, stand joyida, soya yotgan holatga o'zgardi; 3 s dan keyin qayta turdi, HUD "100 HP · 0 zirh"; kill feed
  "Siz · Lochin AR-7 · [bosh] · Yaqin nishon". Konsolda xato yo'q.
- Draw call/kadr (WebGL `draw*` chaqiruvlari sanaldi): barqaror **35** (S-003 da 31, boshqa usulda o'lchangan; +3 stand mesh [xulosa]),
  o'q izlaridan keyin 36. Nishon yiqilayotgan 21 kadr (0.35 s) — **67** (soya pass'i), keyin yana 35.

### Q-021 — Yakuniy tekshiruv (2026-12-16)
| Buyruq | Natija |
|---|---|
| `npm run verify` | ✅ exit 0 — boundaries 98 fayl / 8 qoida, typecheck, test, build |
| `npm run test` | ✅ 180/180 (web 44, shared 27, game-logic 64, game-physics 45) — S-003 da 143 |
| `npm run lint` | ✅ 0 |
| `npm run test:e2e` (next start) | ✅ 53/53 (3 marta ketma-ket) |
| `npm run test:e2e:dev` | ✅ 53/53 |
| Konsol | 0 error; ma'lum warning faqat `THREE.Clock` (BR-004) |
- **Avtomatik tekshirilmagan:** balans hissi (dubulg'ali boshga 2 o'q, zirh foydasi) — o'yin sinovida; turli brauzerlar.
- **E2E cheklovi:** respawn va kill feed muddati brauzerda faqat "bo'ladi / erta emas" darajasida (tekshiruv kech ishga tushadi);
  aniq vaqt (±1 tick) runtime testida.

## S-005 · 2026-12-16 · Loyiha tekshiruvi, TASK 007 review tuzatishlari (0.3.1)

### Q-022 — Boshlash asosi
- Foydalanuvchi: **"yanan nimalar bor tekshirib chiq"**, keyin **"davom et"**. Mustaqil reviewer agent TASK 007 diff'ini ko'rib chiqdi.
- Qo'shimcha savol: "Dust_2 qurilganmi" → yo'q; kodda faqat `training` xaritasi. Mavjud o'yin xaritasini ko'chirish D-009 ga zid;
  rejada original "cho'l shaharchasi" (Phase 4).

### Q-023 — Tekshiruv natijalari
| Soha | Natija | Dalil |
|---|---|---|
| Xavfsizlik | 0 zaiflik | `npm audit --workspaces --include-workspace-root` |
| Eskirgan | patch: `next`/`eslint-config-next` 16.5.2, `framer-motion` 15.0.3, `@types/react`; major: `eslint` 10 (BR-006) | `npm outdated`; yangilanmadi (alohida qaror) |
| Peer diapazonlari | BR-018 amalda: R3F `react <19.4`, eslint-config-next `typescript <6.1` | `npm view … peerDependencies` |
| Ochiq BR | BR-003, BR-008 (`ERR_UNSUPPORTED_DIR_IMPORT` hali), BR-015 (`'unsafe-inline'`), BR-016 — hammasi amalda | `node -e import(…)`, `grep` |
| TODO/FIXME | yo'q | `grep` |
| Review | Critical/High/Medium 0, Low 5 + 1 o'zim | `bug-report.md` BR-020–BR-025 |

### Q-024 — Tuzatishlar (0.3.1)
| BR | Nima | Dalil |
|---|---|---|
| BR-020 | Turish animatsiyasi respawn'dan oldin (`targetRespawnIn`) | `targetModel.test` (respawnIn 0 → tik, qisqa o'limda sakrash yo'q) |
| BR-021 | Bosh = bo'yin + bosh qutisi | yangi teskari test; mutatsiya: eski quti → qizil (6.6 sm > 4.5 sm) |
| BR-022 | Respawn tick'ida uzilgan o'q tegadi | mutatsiya: respawn step'dan keyin → qizil ("expected 2 to be 3") |
| BR-023 | Zirh kamida 1 ball, penetratsiya qisiladi | game-logic unit test |
- TASK 008 rejasi `task.md` ga yozildi; `viewmodelModel.ts` (qurol modellari ma'lumoti) — TASK 008.4 uchun, hali ulanmagan.

### Q-025 — Yakuniy tekshiruv (2026-12-16)
| Buyruq | Natija |
|---|---|
| `npm run test` | ✅ 182/182 (web 45, shared 27, game-logic 65, game-physics 45) |
| `check:boundaries` / `typecheck` / `lint` | ✅ 99 fayl / 8 qoida · exit 0 · 0 |
| `npm run build` | ✅ |
| `npm run test:e2e` | ✅ 53/53 |

### Q-026 — "Ochiq qolgan tasklarni bajarishni boshlaver" (2026-12-16)
Tartib: kichik → tooling → server to'sig'i → xavfsizlik → fizika. Har tuzatishga avval qizil test yoki mutatsiya.
| BR | Nima | Dalil | Commit |
|---|---|---|---|
| BR-024 | `KillEvent.weaponName`, debug `config()`; e2e nusxalarsiz | runtime test (boshqa qurol nomi), e2e 54/54 | `322357b` |
| BR-008 | Node native type stripping: 79 import `.ts` bilan (skript), 4 konstruktor, `erasableSyntaxOnly`, boundary qoidasi, `check:node` | oldin `ERR_UNSUPPORTED_DIR_IMPORT`, endi 48/26/9 export; Rapier bilan 1 s yurish; mutatsiya (`./combat`) → boundary qizil | `b8fbe7d` |
| BR-016 | `tsconfig.scripts.json` (checkJs), root ESLint | birinchi ishga tushirishda `state.feet` xatosini ushladi; 60 fayl lint; mutatsiya → TS2339 | `b8fbe7d` |
| BR-015 | `proxy.ts` nonce CSP, `connection()` | SRI sinab ko'rildi: 6 inline skript integrity'siz → rad; e2e 12/12 skriptda nonce; mutatsiya (statik layout) → 0/16, o'yin yuklanmaydi | `fc5e9b2` |
| BR-003 | `CharacterBody.stepAhead()` | systematic debugging: xom KCC 1 tick, `stepMovement` bilan 24 tick → sabab tezlik kesilishi; 0.3 m 24→1, 0.4 m ∞→5; 2 mutatsiya qizil | `bafa5d9` |
| BR-025 | Qabul qilindi | sabab `bug-report.md` | — |
- **Yangi topilma:** BR-026 (0.43–0.47 m to'siqda tebranish) — HEAD bilan solishtirildi, avvaldan bor; xarita qoidasi.
- **Yakuniy:** `npm run verify` ✅ (boundaries 102 fayl, typecheck + scripts, 189 test, `check:node`, build), lint 0,
  `test:e2e` 55/55, `test:e2e:dev` 55/55 (CSP o'zgarishidan keyin).

## S-006 · 2026-12-16 · TASK 008 — snayper prizmasi, pichoq, qurol modeli (0.4.0)

### Q-027 — Boshlash asosi va natija
- Foydalanuvchi: **"go go tezlashtir"** (0.3.2 hisobotidan keyin) → TASK 008 rejasi (`task.md`) bo'yicha 008.1–008.5.
- Commit'lar: `29190b8` (shared + game-logic), `54c3a21` (runtime, input, render, UI), `afa943f` (model joylashuvi + e2e), release.
- **Mutatsiyalar (7/7 qizil):** bolt qaytishi o'chirilsa; pichoq masofasi 50 m bo'lsa; prizmasiz jarima o'chirilsa; `contextmenu`
  bloklanmasa; zoom sezgirligi o'chirilsa; HUD darhol yuborilmasa; pichoq o'q izi qoldirsa.
- **Skrinshot orqali topilgan xato:** birinchi e2e'da model juda katta va qora edi — qo'ndoq/yeng kameradan 0.04 m (pichoq yengi
  kamera orqasida). Test noto'g'ri chegarani tekshirgan (`< 0.3`). Avval test qat'iylashtirildi (har qism ≥ 0.1 m, model pastki
  o'ng chorakda) → qizil, keyin offset'lar → yashil, skrinshotlar qayta ko'rildi (`03-in-game`, `08-knife`, `09-scope`).
- **Yakuniy:** `npm run verify` ✅ (boundaries 104 fayl, typecheck + scripts, 218 test: web 68, shared 29, game-logic 76,
  game-physics 45; `check:node`, build), lint 0, `test:e2e` 64/64, `test:e2e:dev` 64/64.

## S-006 (davomi) · 2026-12-16 · CLAUDE.md qonuni, TASK 009 — granatalar (0.5.0)

### Q-028 — CLAUDE.md qonuni
- Foydalanuvchi: **"claude.md ga qonun qo'shib qo'y: har sessiya boshlanganda claude.md ni o'qib chiqishing shart, keyin masterprompt,
  qlindi.md, task.md va qolgan md'larni"** → `CLAUDE.md` "QONUN" bo'limi (`7a8bf25`); `AGENTS.md` `verify` tavsifi tuzatildi.
- Sinov (D115): Claude — alohida agent qonunni to'g'ri talqin qildi (tartib, to'liq o'qish, birinchi javobdagi qator, siqilishdan
  keyin ham). Codex — sinalmadi: config'dagi model ChatGPT akkauntida mavjud emas (400 `model_not_found`); config o'zgartirilmadi.
- Foydalanuvchi: "o'zing run qilib ber" → `npm run dev` fonda, `/play` 200, brauzerda ochildi.

### Q-029 — TASK 009 natija
- Foydalanuvchi: **"ishni davom et"**, **"tasklarni qilishni davom et"** → reja `task.md` 009.1–009.5, D-033.
- Commit'lar: `93643d1` (shared, game-logic, game-physics), `e490a1a` (runtime, render, UI, e2e), release.
- **Mutatsiyalar:** devor orqasida HE zarari; qaytarish o'chsa; flash burchagi e'tiborsiz; tugma bosilganda otish; tutun
  dumalayotganda portlasa — qizil. **Flash uchun devor tekshiruvi olib tashlansa — avval yashil edi** (test bo'shlig'i): test qo'shildi
  (o'yinchi portlashdan oldin devor orqasiga o'tadi) → mutatsiya qizil.
- Skrinshot orqali: birinchi e2e'da portlash ko'rinmadi (chap tugma granatani kadrdan uzoqqa otgan) va tutun to'q kulrang edi
  (quyoshga teskari tomon) → e2e'da yumshoq otish, tutunga emissive; qayta ko'rildi (`10-explosion`, `11-flash`, `12-smoke`).
- `test:e2e:dev` foydalanuvchi uchun ochilgan dev server bilan to'qnashdi ("Another next dev server is already running") — o'zim
  ochgan server vaqtincha to'xtatildi, test o'tgach qayta ishga tushirildi (`/play` 200).
- **Yakuniy:** `npm run verify` ✅ (boundaries 109 fayl, typecheck + scripts, 240 test: web 78, shared 30, game-logic 86,
  game-physics 46; `check:node`, build), lint 0, `test:e2e` 69/69, `test:e2e:dev` 69/69.
- Avtomatik tekshirilmagan: granata otish "hissi" (kuch, yoy) va tutun zichligi real o'yinda — qo'lda ko'rish kerak.

## S-006 (davomi, 2) · 2026-12-16 · TASK 010 — raundlar (0.6.0)

### Q-030 — Boshlash asosi
- Qonun bo'yicha 12 ta hujjat to'liq o'qildi (CLAUDE.md → … → AGY.md). Oldingi siqilishdan keyin o'qilmagani — o'z xatoim, AIOS
  `XATOLAR.md` ga yozildi.
- Foydalanuvchi: **"davom et"** — "Phase 3 ni 010/011/012 ga bo'lib, raqib o'rnida mashq nishonlari bilan boshlaymizmi?" savoliga
  javob; taklif qabul qilindi deb talqin qilindi (S-002 dagidek). D-017 javobsiz — default config'da, tasdiq ochiq.

### Q-031 — Natija
- Commit'lar: `1231479` (shared, game-logic), `b2bd45f` (runtime, UI, e2e), release. Qaror D-034.
- **Tuzatilgan (commit'dan oldin):** `Math.ceil(-1e-9)` → `-0` (match oxirida soniya `-0`, test ushladi) → `Math.max(0, …)`.
- **UX muammosi topildi:** simulyatsiya menyu ostida ishlaydi (D-027) → 1-raund o'yinchi "O'ynash"ni bosguncha o'tib ketardi. Match
  birinchi kirishda boshlanadi. E2E endi bosishdan oldin muzlatishdan uzoqroq kutadi; effekt olib tashlansa e2e qizil
  ("live 114.063").
- **Mutatsiyalar (9/9 qizil):** vaqt tugasa hujumchi yutsa; eliminatsiya tartibi; tomon almashish `>=`; muzlatishda otish; raundda
  nishon qayta tursa; yangi raundda hitbox yoqilmasa (**avval yashil edi** — test faqat HP'ni ko'rardi; 2-raundda o'q tegishi va
  `targetDeathAge` tekshiruvi qo'shildi → qizil, ikki variantda); granata qaytarilsa; e2e: match o'yinchisiz boshlansa.
- Skrinshotlar ko'rildi: `13-round-freeze` (banner, 0 : 0, 0:05), `14-round-won` ("Raund sizniki", 1 : 0, kill feed 3 ta).
- **Yakuniy:** `npm run verify` ✅ (boundaries 115 fayl, typecheck + scripts, 257 test: web 83, shared 33, game-logic 95,
  game-physics 46; `check:node`, build), lint 0, `test:e2e` 79/79, `test:e2e:dev` 79/79 (dev server vaqtincha to'xtatilib, qayta
  ishga tushirildi).
- Avtomatik tekshirilmagan: raund vaqti va muzlatish uzunligi o'yin hissi bo'yicha (5 s / 1:55) — qo'lda o'ynab ko'rish kerak.

## S-006 (davomi, 3) · 2026-12-16 · TASK 011 — bomba (0.7.0)

### Q-032 — Boshlash asosi
- Foydalanuvchi: **"menga run qlib ber va ishni davom etir"** — dev server ishlayotgan edi, brauzer ochildi (`open`, 200);
  keyingi ish — `next-session.md` dagi TASK 011.
- Texnik tanlovlar o'zimniki (D-035): bomba — katalogdagi buyum (slot 5), sayt — sof AABB, fuse 40 s, qo'yish 3 s, portlash 18 m.

### Q-033 — Natija
- Commit'lar: `f29fc1c` (shared, game-logic), `2cb96e4` (runtime), `bd199c0` (ko'rinish, e2e), release.
- **Test topgan xato (meniki):** bomba `armorPenetration: 1` — D-029 testi ("zirh hamma narsadan qisman saqlaydi") qizil → 0.5.
- **E2E topgan xato — BR-027:** boshqaruv ro'yxatiga 2 qator qo'shilgach Esc paneli 720 px'dan oshdi; `items-center` +
  `overflow-y-auto` panel boshini (O'ynash tugmasi) yuqoriga, yetib bo'lmaydigan joyga chiqardi ("element is outside of the
  viewport"). Skrinshot bilan tasdiqlandi → bolaga `m-auto`. Avvaldan bor yashirin xato, mening o'zgarishim ochdi.
- **Skrinshot topgan xato:** portlash ko'rinmadi — 250 ms da shar radiusi 5 m, o'yinchi ~5 m da, ya'ni shar ichida; material faqat
  old yuzani chizardi. Bomba uchun alohida ikki tomonlama shar → ekran to'q sariq bo'ladi (skrinshot 18).
- **O'zim topgan:** "zararsizlantirilgan" yashil chiroq `fuseLeft === null` dan aniqlanardi (raund eliminatsiya bilan tugasa ham
  yashil yonardi) → pose'da alohida `defused`.
- **Mutatsiyalar (15/15 qizil):** match — defuse/eliminatsiya tartibi, qo'yilgandan keyin hujumchi o'limi, qo'yish tick'ida
  eliminatsiya; bomba — qo'yib yuborganda progress qolishi, defuser almashganda davom etishi, tashlagan kechikishsiz olishi;
  `removeWeapon` oldingi qurolni e'tiborsiz qoldirishi; runtime — qo'yayotganda yurish, bomba qo'lda qolishi, HUD qo'yish
  boshlanganda yuborilmasligi, yangi raundda bomba berilmasligi, portlash zarar bermasligi, match'ga bomba berilmasligi, olish
  kechikishsiz, respawn'da bomba yo'qolishi.
- Skrinshotlar ko'rildi: `02-play-overlay` (tuzalgan menyu), `15-bombsite-ahead`, `16-bomb-planting` (chiziq, harf, pastga
  tushgan bomba), `17-bomb-planted` (yerdagi model, banner, "BOMBA 0:39"), `18-bomb-exploded` (portlash, 3 kill, "bomba portladi").
- **Yakuniy:** `npm run verify` ✅ (boundaries 119 fayl, 289 test: web 92, shared 34, game-logic 117, game-physics 46;
  `check:node`, build), lint 0, `test:e2e` 92/92, `test:e2e:dev` 92/92 (dev server to'xtatilib, qayta ishga tushirildi).
- Avtomatik tekshirilmagan: qo'yish (3 s) va fuse (40 s) uzunligi o'yin hissi bo'yicha; portlash ranglarining yorqinligi.

## S-006 (davomi, 4) · 2026-12-16 · CLAUDE.md qonuni — kod to'sig'i (D-036)

### Q-034 — Sabab va natija
- Foydalanuvchi: **"go"** (TASK 012 ga). Javobdan oldin o'zim payqadim: TASK 011 davomidagi siqilishdan keyin qonundagi 12 hujjat
  qayta o'qilmagan edi — ikkinchi marta (birinchisi TASK 009 da). AIOS D128: takrorlansa — kodda to'siq. AIOS `XATOLAR.md` ga yozildi.
- 12 hujjat qonun tartibida to'liq o'qildi; keyin `.claude/settings.json` + `scripts/hooks/doc-law.mjs` (`update-config` skill
  bo'yicha: pipe-test, `jq -e`, jonli tekshiruv).
- **Jonli dalil:** hook shu sessiyada darhol yoqildi va keyingi Edit'ni blokladi ("hali oxirigacha o'qilmagan: CLAUDE.md, …");
  12 hujjat qayta o'qilgach Bash ochildi.
- **Yo'l-yo'lakay o'z xatoim (systematic-debugging):** 6 ta parallel Read'dan keyin Bash hali "CLAUDE.md o'qilmagan" dedi. Gipoteza —
  parallel PostToolUse hook'lari bitta JSON state faylda poyga. Takrorlash skripti: 12 ta bir vaqtdagi `read` → 5/5 sinovda 10–11/12
  yozildi. Avval qizil test (parallel CLI), keyin bitta tuzatish — faqat qo'shib boriladigan log (O_APPEND) va replay → 0/15.
- **Mutatsiyalar:** start reset qilmasa, oraliqdagi bo'shliq e'tiborsiz, Read natijasi e'tiborsiz, guard bloklamasa, log ustiga
  yozilsa, start eski formatni qoldirsa — qizil (6/6); "done yopishqoq emas" — ekvivalent mutant (done hech qachon kamaymaydi).
- **Tekshiruv:** `npm run test:hooks` 11/11, `tsc -p tsconfig.scripts.json` 0, `eslint scripts` 0; `npm run verify` — quyida (commit oldidan).
- Avtomatik tekshirilmagan: hook'ning yangi sessiya boshida (startup) va haqiqiy siqilishdan keyin (compact) eslatmani kontekstga
  qo'yishi — keyingi siqilishda ko'rinadi; pipe-test va unit testda tekshirilgan.
- **Keyin tekshirildi (shu kun, ikki siqilishda):** birinchisida hook Bash'ni blokladi, 12 hujjat o'qilgach ochdi; ikkinchisida
  `SessionStart(compact)` qonun eslatmasini kontekstga qo'ydi va 12 hujjat birinchi buyruqdan oldin o'qildi. Ochiq qolgan
  "haqiqiy siqilishdan keyin" bandi yopildi.

## S-006 (davomi, 5) · 2026-12-16 · TASK 012 — pul iqtisodi, xarid, scoreboard (0.8.0)

### Q-035 — Boshlash asosi
- Foydalanuvchi: **"go"** — `next-session.md` dagi TASK 012. Avval D-036 to'sig'i (Q-034), keyin reja `task.md` 012.1–012.5, D-037.
- Texnik tanlovlar o'zimniki (D-037 da asoslangan): qiymatlar original; xarid menyusi klaviaturada (pointer lock saqlanadi); raund
  to'pponcha bilan boshlanadi, qurol raunddan raundga o'tadi va o'qi to'ladi; zirh/kit menyuga qo'yilmadi (ta'sirsiz tugma —
  MASTER_PROMPT §4.7).

### Q-036 — Natija
- Commit'lar: `f3e8c02` (shared + game-logic: config, hamyon, xarid qoidasi, buy zone), `752f736` (runtime), `c9b6c4f` (UI, e2e), release.
- **Mutatsiyalar:** game-logic 9/9 qizil (buy time tugamasligi, zona jamoani e'tiborsiz qoldirishi, bor qurolni qayta sotish, yopiq
  do'kon, dubulg'a narxi, seriya chegarasi, defense'ga plant bonusi, restock bo'sh magazin, almashtirilgan qurol o'qi); runtime 13/13
  qizil (raqam ham qurol almashtirsa, kill puli, raund puli, qurol har raundda yo'qolsa, halftime puli, buy time'dan keyin menyu,
  respawn qurolni yo'qotsa, mashq quroli sotib olinganni almashtirsa, plant puli, restart puli, scoreboard 10 Hz kutsa, zonadan
  tashqarida menyu, restart'da nishon o'limlari). Bittasi avval yashil qoldi — ekvivalent mutant (`canBuy &&` keyingi qatorda
  takrorlangan) → kod bitta ifodaga soddalashtirildi, mutant qizil.
- **O'z xatolarim (test bilan topildi):** shared testida "g'alaba ≥ eng katta mag'lubiyat to'lovi" invarianti noto'g'ri (3000 < 3300,
  janr buni talab qilmaydi) → "g'alaba > birinchi mag'lubiyat"; runtime testida AR-7 deploy (0.8 s) tugamasdan otilgan; e2e'da
  `textContent` hujayralarni bo'shliqsiz qo'shadi ("Siz30$2350") → hujayralar alohida o'qiladi.
- **Skrinshot topgan:** Tab jadvali ostidan "Raund 2 — tayyorlaning" banneri ko'rinib, matn aralashgan (`20-scoreboard`) → jadval
  ochiq paytda banner yashirinadi, fon quyuqroq; e2e shuni tekshiradi. Skrinshotlar ko'rildi: `14-round-won` ($5050 +3000, P-9
  kill feed), `19-buy-menu`, `20-scoreboard`.
- Mavjud testlar to'pponcha starti bilan moslashtirildi: AR-7/granata kutgan 4 ta rounds testiga `loadout: TRAINING_LOADOUT` yoki
  P-9; "granata keyingi raundda qaytadi" testi endi teskarisini tekshiradi (D-037: ishlatilgan granata qaytmaydi).
- **Yakuniy:** `npm run verify` ✅ (boundaries 126 fayl, typecheck + scripts, 318 test: web 99, shared 38, game-logic 135,
  game-physics 46; `test:hooks` 11/11, `check:node`, build), lint 0, `test:e2e` 106/106, `test:e2e:dev` 106/106 (dev server
  to'xtatilib, qayta ishga tushirildi, `/play?mode=rounds` 200).
- Avtomatik tekshirilmagan: iqtisod balansi (narxlar, mukofotlar) o'yin hissi bo'yicha; xarid menyusini klaviaturada ishlatish qulayligi
  real o'yinda.

## S-007 · 2026-12-17 · Phase 4 bo'linishi, TASK 013 — xarita formati va xarita tanlash (0.9.0)

### Q-037 — Boshlash asosi
- Qonun bo'yicha 12 ta hujjat to'liq o'qildi (sessiya boshida va har siqilishdan keyin — hook bilan, D-036).
- Foydalanuvchi: **"davom et ishni barcha codelarni oqib chiqgan xolda"** — `next-session.md` dagi Phase 4 bo'linishi taklifiga
  javob; taklif qabul qilindi deb talqin qilindi (S-002, S-006 dagidek): TASK 013 format + tanlash, TASK 014 Map 1, TASK 015 Map 2 +
  performance (`task.md`). Ish boshlanishidan oldin tegishli kod to'liq o'qildi (runtime, HUD, menyu, xarita, validator, e2e).
- Foydalanuvchi: **"va menga oyinni run qlib ber"** → `npm run dev` fonda, `/play` va `/play?mode=rounds` 200, brauzerda ochildi.
- Texnik tanlovlar o'zimniki (D-038): jamoasiz spawn ikkala tomonniki (mashq xaritalari uchun); noma'lum `?map=` almashtirilmaydi,
  xato ko'rsatiladi; "Raundlar" faqat nishonli xaritada; BR-026 xarita validatoriga (o'lchov emas, qoida).

### Q-038 — Natija
- Commit'lar: `80bf88c` (shared + game-logic: `SpawnPoint.team`, `MapRulesConfig`, `spawnsFor`, `supportsRounds`, `MAP_IDS`,
  validator, Training Yard), `d62111a` (runtime: tomon spawn'i, debug config, `playParams`), `5df8a20` (menyu, Esc paneli, e2e), release.
- **Validator yangi qoidalari** (saytli xarita = raund xaritasi): har spawn jamoali, har tomonga spawn va buy zone, spawn o'z
  zonasida va saytda emas, saytlar va turli tomon zonalari kesishmaydi, spawn'lar ≥ 0.8 m, 0.4–0.5 m qirra (BR-026: qirra
  balandligi = ust − ostidagi eng baland yuza, `contactTolerance` 5 sm). Training Yard barcha qoidalardan o'tadi.
- **Mutatsiyalar (validator, yakuniy 12/12 qizil):** qirra chegaralari ×2, jamoasiz spawn, tomon talabi faqat saytli xaritada,
  o'z zonasida, saytda, spawn masofasi, saytlar kesishishi, boshqa tomon zonalari, footprint, "ostidagi yuza o'zidan past",
  `contactTolerance`. Birinchi urinishda ostidagi yuza tanlash shartlari (o'zidan past; tagidan past emas) **yashil qoldi** →
  shart soddalashtirildi (ostidagi eng baland, o'zidan pastroq yuza; "tagidan past emas" sharti osilib turgan plitani o'tkazib
  yuborardi), testlar qo'shildi (qutining ustidagi quti, yerga botgan, osilgan plita, baland blokka suyangan bordyur) → qizil;
  keyin `contactTolerance` mutanti yashil → deyarli tekis ikki quti testi → qizil. Runtime 3/4 qizil (doim hujumchi
  spawn'i, tomonni e'tiborsiz qoldirish, `spawnIndex`); to'rtinchisi — xarid kontekstidagi jamoa doim `attack` — **ekvivalent**:
  jamoa faqat defuse kit uchun ahamiyatli, u menyuda yo'q (D-037).
- **Mavjud testlar moslashtirildi:** halftime testi endi himoyachilar spawn'ini va `canBuy: true` ni kutadi (oldin "Training Yard'da
  himoyachilar zonasi yo'q"); bombsite testlari A va B; iqtisod testi har tomon spawn'ini o'z zonasida tekshiradi.
- **O'z xatolarim (test bilan):** B saytida HUD `onSite` hodisada yuboriladi — tekshiruv qo'yish boshlangandan keyinga ko'chirildi;
  testda jamoasiz spawn ikkala tomonga hisoblanishini (dizayn) unutganman; zona kesishishi testida o'lcham yetmagan.
- Skrinshotlar ko'rildi: `01-main-menu` (xarita tanlovi, v0.9), `02-play-overlay` ("Xarita: Mashq hovlisi", 720p da tugma joyida —
  BR-027 buzilmagan), `21-unknown-map` (o'yinning xato oynasi).
- **Yakuniy:** `npm run verify` ✅ (boundaries 132 fayl, typecheck + scripts, 335 test: web 105, shared 40, game-logic 144,
  game-physics 46; `test:hooks` 11/11, `check:node` — har xarita validatordan, build), lint 0, `test:e2e` 110/110, `test:e2e:dev`
  110/110 (dev server to'xtatilib, qayta ishga tushirildi: `/`, `/play?map=training`, `/play?mode=rounds&map=training` 200).
- Avtomatik tekshirilmagan: B saytiga spawn'dan yurish yo'li va himoyachilar spawn'ining o'yindagi qulayligi — qo'lda o'ynab ko'rish.

## S-008 · 2026-12-17 · TASK 014 — Map 1 "Sarob" (0.10.0)

### Q-039 — Boshlash asosi
- Qonun bo'yicha 12 ta hujjat to'liq o'qildi (sessiya boshida va kontekst siqilgandan keyin qaytadan — hook, D-036).
- Foydalanuvchi: **"tasklarni davom etiir"** → `next-session.md` dagi TASK 014 (Phase 4 bo'linishi S-007 da qabul qilingan); reja
  `task.md` 014.1–014.5, qaror D-039. Keyin **"va run qlib ber"** → `npm run dev` fonda, `/play` va `/play?mode=rounds&map=training`
  200, brauzerda ochildi.
- Texnik tanlovlar o'zimniki (D-039): layout (diagonal spawn'lar, qal'a hovlisi A, karvonsaroy B, bozor mid, uzun ko'cha), ASCII
  reja → qutilar, yurish to'ri testlari va "himoyachilar oldinroq" qoidasi (≤ 3/4), tomga chiqib bo'lmaslik qoidasi.

### Q-040 — Natija
- Commit'lar: `5655f51` (shared + game-logic: `adobe`/`cloth`, `build.ts`, `sarob.ts`, registr, testlar), `af50b33` (teksturalar,
  `uz.maps.sarob`, nishon nomlari, runtime testlari), `6231276` (e2e), release.
- **Xarita:** 71 solid (20 bino qutisi ASCII rejadan, zinapoya 6 pog'ona + clip ramp, 2 m minora, ayvon, rastalar, yashiklar),
  A 12 × 10, B 12 × 12, 5 + 5 spawn, 2 buy zone, 5 nishon. Validator `[]` (testda va `check:node` da).
- **Yurish to'ri o'lchovi (spawn → sayt):** A — hujumchilar 67.4 m, himoyachilar 24.5 m; B — 65.0 / 34.6 m.
- **Real fizika (runtime testlari, Rapier):** spawn qumda, yuz shimoli-sharqqa; uzun ko'cha → A va bozor ko'chasi → B yugurib
  8–20 s ichida (har soniyada ≥ 1 m siljish — qotmaydi); minora zinapoyasi 2 m gacha; A va B ga bomba qo'yiladi (yerda).
- **Brauzer (probe va e2e, headless Chrome):** menyuda Sarob → havolalar `/play?map=sarob`, `/play?mode=rounds&map=sarob`, tavsif;
  spawn'dan bozor ko'chasi orqali B ga sichqoncha bilan yurish **13.0 s**, bomba B ga qo'yildi ("BOMBA QO'YILDI — B sayti", +$250).
  Draw call/kadr (spawn'da): **Training Yard 45, Sarob 89** — TASK 015 bazasi. Konsolda xato yo'q.
- **Mutatsiyalar (4/4 qizil):** uzun ko'chani bino bilan yopish → to'r testi va runtime "stuck at … z 8.37"; qal'a shimolidagi
  o'tishni yopish → balans testi ("A: defenders 65.9 m, attackers 67.4 m"); do'kon yonida 2.4 m yashik → tom testi ("t-crate-1 by
  shop-16-5"); `sarob-mid` nomini o'chirish → `uz.test` ("sarob-mid: expected undefined").
- **O'z xatolarim (test va skrinshot bilan topildi):** `layoutSolids` qamrov testida qo'lda yozgan kutilgan id ro'yxati noto'g'ri
  edi (hisob qayta tekshirildi, 13 katak → 6 quti); `towerStairsBottom` clip ramp'ning o'rab turgan kvadratiga tushgan (to'r
  ehtiyotkor) → 3 m oldinga; minoradagi nishon belgi nuqtasida turgan; yashik tor ko'cha og'zida; rasta soyaboni devorga 0.2 m
  kirgan — hammasi tuzatildi. Probe skriptidagi to'g'ri chiziqli yo'l uy burchagiga urildi — o'yin xatosi emas (e2e va landmark
  burchak nuqtasi `(24, 31)` orqali boradi).
- Skrinshotlar ko'rildi: `22-main-menu-sarob` (tanlangan Sarob, tavsif, v0.10), `23-sarob-spawn`, `24-sarob-site-b` (ayvon, banner);
  probe: spawn, uzun ko'cha, qal'a hovlisi, A sayti (minora, yashiklar, nishon), bozor ko'chasi (soyabonlar), B ayvoni, bozor (quduq).
- **Yakuniy:** `npm run verify` ✅ (boundaries 137 fayl, typecheck + scripts, 353 test: web 112, shared 40, game-logic 155,
  game-physics 46; `test:hooks` 11/11, `check:node` — training va sarob validatordan, build), lint 0, `test:e2e` 118/118,
  `test:e2e:dev` 118/118 (dev server to'xtatilib, qayta ishga tushirildi: `/`, `/play?map=sarob`, `/play?mode=rounds&map=sarob` 200).
- Avtomatik tekshirilmagan: Sarob'ning o'yin hissi (ko'rish chiziqlari, saytlar orasidagi aylanish vaqti, yashiklar joyi) — bot'lar
  (Phase 5) bilan va qo'lda o'ynab baholanadi; past quvvatli qurilmada FPS (draw call headless swiftshader'da o'lchangan).

## S-009 · 2026-12-17 · TASK 015 — Map 2 "Sohil" va performance (0.11.0)

### Q-041 — Boshlash asosi
- Qonun bo'yicha 12 ta hujjat to'liq o'qildi (sessiya boshida va har siqilishdan keyin qaytadan — hook, D-036).
- Foydalanuvchi: **"nima ishlar qoldi"** → `task.md` dan javob; **"va menga run qlib ber"** → dev server ishlab turgan edi, `/`,
  `/play?map=sarob`, `/play?mode=rounds&map=sarob` 200, brauzerda ochildi.
- Foydalanuvchi: **"xali ochiq tasklar bor shularni qlishni boshla va audio xam qoshish kerak boladi taskga qoshib qoy undan keyin
  qirollarni barchasini qoshib qoyishing kerak boladi"** → talqin: navbat **TASK 015** (ochiq task) → **TASK 016 ovoz** (yangi,
  `task.md` ga qo'shildi; Phase 8 dagi "Ovoz" oldinga olindi) → **TASK 017 barcha qurollar** (yangi) → Phase 5.
- Texnik tanlovlar o'zimniki (D-040): geometriyani birlashtirish (instancing emas), Sohil layout'i, zinapoya/tom yordamchilari.

### Q-042 — Natija
- Commit'lar: `207c87a` (015.1 birlashtirilgan mesh'lar), `7e3cdd1` (015.2 ko'rinishlar, `stairs`/tom plitasi, Sohil, testlar,
  teksturalar, matnlar), `84a0365` (015.3 runtime testlari), `0b5ae74` (015.4 e2e), release.
- **Performance (o'lchov, headless Chrome, spawn'da, WebGL `draw*` sanaldi):** Training Yard **45 → 24**, Sarob **89 → 29**, Sohil
  **30** draw call/kadr. Sarob spawn skrinshoti 0.10.0 dagi `23-sarob-spawn.png` bilan bir xil (soya va teksturalar buzilmagan).
  Konsolda xato yo'q.
- **Sohil:** 104 solid (103 ko'rinadigan; 28 bino qutisi ASCII rejadan, 22 tom plitasi, 18 darcha/eshik), 8 ko'rinish. Validator
  `[]` (test va `check:node`). Yurish to'ri: A — hujumchilar 64.4 m / himoyachilar 29.7 m, B — 57.7 / 26.7 m; sohil yo'li 51 m ochiq.
- **Real fizika (runtime, Rapier):** spawn tosh yo'lda, yuz shimolga, 5 nishon, sayt belgilari yerda; sohil yo'li → A va mid → B
  yugurib (har soniyada ≥ 1 m — qotmaydi; A 12–25 s, B 8–20 s); supaga sharqqa zinapoya ≥ 1.95 m; A va B ga bomba (yerda).
- **Brauzer (probe va e2e):** menyuda Sohil → `/play?map=sohil`, `/play?mode=rounds&map=sohil`, tavsif; spawn'dan mid va sharqiy
  tor ko'cha orqali A ga sichqoncha bilan yurish (12.7 s `next start`, 18.1 s `next dev`), bomba A ga qo'yildi ("BOMBA QO'YILDI —
  A sayti", +$250). Probe turlari (mid → B, sohil yo'li → A, supa) — har `walkTo` muvaffaqiyatli, konsolda xato yo'q.
- **Mutatsiyalar (hammasi qizil):** mesh — aylanish e'tiborsiz, soya bayrog'i e'tiborsiz, ko'rinmas quti kiritilsa (3/3); zinapoya —
  sharq og'ishi teskari (1 test), iz o'qlari almashsa (5 test); Sohil to'r testlari — eshik noto'g'ri tomonda, `h` blokda tom yo'q,
  sohil yo'lida yashik (3/3); runtime — zinapoya og'ishi teskari, sohil yo'li to'silsa ("stuck at … z 14.87") (2/2).
- **O'z xatolarim (test, probe va skrinshot bilan topildi, commit'dan oldin tuzatildi):** mesh testi Float32 cho'qqilarni 9 xona
  aniqlikda solishtirgan → 6 xona; sohil yo'li konteyner va past devor ustidan o'tgan, metall yashik yo'l nuqtasida turgan, `door-b`
  teskari tomonda, maydon belgisi gulzor ichida — joylari o'zgartirildi; skrinshotda omborlar qoya bilan bir xil tosh bo'lib
  qo'shilib ketgan → omborlar suvoq. E2E birinchi ishga tushirishda "sirt" `null` — o'yinchi birinchi kirganda match qayta boshlanadi
  (D-034) va sirt keyingi tick'da o'qiladi → tekshiruv kutadi (o'yin xatosi emas).
- Skrinshotlar ko'rildi: probe — spawn (oq devor, cherepitsa, ko'k darcha), mid ko'chasi, maydon, B (juvoz, nishon), sohil yo'li,
  bandargoh (konteyner), A (supa, zinapoya); e2e — `25-main-menu-sohil` (v0.11, tavsif), `26-sohil-spawn`, `27-sohil-site-a`
  (banner, supa, zinapoya).
- **Yakuniy:** `npm run verify` ✅ (boundaries 140 fayl, typecheck + scripts, 382 test: web 126, shared 40, game-logic 170,
  game-physics 46; `test:hooks` 11/11, `check:node` — training, sarob, sohil validatordan, build), lint 0, `test:e2e` 125/125,
  `test:e2e:dev` 125/125 (dev server to'xtatilib, qayta ishga tushirildi: `/`, `/play?mode=rounds&map=sohil` 200).
- Avtomatik tekshirilmagan: Sohil'ning o'yin hissi (tor ko'chalardagi ko'rish chiziqlari, supa ustidagi pozitsiya, sohil yo'li
  uzunligi) — bot'lar bilan va qo'lda o'ynab; past quvvatli GPU'da FPS (o'lchov headless swiftshader'da).

## S-010 · 2026-12-18 · TASK 016 — ovoz (0.12.0)

### Q-043 — Boshlash asosi
- Qonun bo'yicha 12 ta hujjat to'liq o'qildi (CLAUDE.md → … → AGY.md, hook D-036).
- Foydalanuvchi: **"tasklarni davom et va undan keyin menga run qlib ber"** → `next-session.md` dagi TASK 016 (navbat S-009 da
  belgilangan: 016 → 017 → Phase 5), keyin dev server.
- **Topilgan holat:** ishchi daraxtda oldingi (hujjatlanmagan) sessiyadan commit qilinmagan 016.1–016.2 ishi bor edi: `audio.ts`
  config, `UserSettings.volume`, runtime `SoundEvent` halqa buferi va 10 ta runtime testi, bomba chirog'i "pip" bilan. Tekshirildi:
  typecheck 1 xato (`impact` undefined bo'lishi mumkin — test qatorida) → tuzatildi (kuchsiz `.not.toBeNull()` o'rniga satr kutiladi);
  397 test yashil → `32b96df` commit.
- **Mutatsiyalar (runtime ovoz testlari):** bolt qaytishida prizma ovozi, doimiy "pip" oralig'i, bo'sh magazin ovozi yo'q, zirhni
  e'tiborsiz qoldirish — qizil (4/4). **Cho'kkanda qadam — avval yashil qoldi:** default config'da cho'kish tezligi (2.0) qadam
  chegarasidan (2.5) past, test holatni emas tezlikni ko'rardi. Test past chegara (0.5 m/s) bilan kuchaytirildi (sekin yurish ovoz
  beradi, cho'kish — yo'q) → mutant qizil (5/5).
- Texnik tanlovlar o'zimniki (D-041): sintez qatlamlari, equal-power panner, ovozlar chegarasi 24, menyuda ×0.25, AudioWorklet'siz.

### Q-044 — Natija
- Commit'lar: `32b96df` (016.1–016.2: config, sozlama, runtime hodisalari), `4952e02` (016.3–016.4: `game/audio`, `SoundSystem`,
  slayder, debug hook, e2e, tez bosishda cheka, BR-028), `2d2ad23` (release: hujjatlar, 0.12.0).
- **016.3:** `game/audio/recipes.ts` (27 hodisa turi → oscillator/shovqin qatlamlari; `never` tekshiruvi — yangi tur retseptsiz
  kompilyatsiya bo'lmaydi), `mix.ts` (`VoicePool`, `masterGain`, `listenerAxes`), `SoundEngine.ts` (Web Audio), `SoundSystem.tsx`
  (R3F, `FirstPersonCamera` dan keyin). `check:boundaries`: `game/audio` React/three'siz yadroga qo'shildi (152 fayl).
- **Mutatsiyalar (audio, 6/6 qizil):** menyuda pasaymaslik, muhim ovoz chegarani chetlamasligi, ovoz hech bo'shamasligi, yaw belgisi
  teskari, qadam balandligi tezlikka bog'liq emas, raund signali dunyoga joylashtirilsa.
- **E2E topgan xato (o'yinniki):** tez bosishda (bosish va qo'yib yuborish bitta tick ichida) granata cheka ovozisiz otilardi —
  `grip` va otish bir qadamda. Avval runtime testi qizil (`['throw']`, `pin` yo'q), keyin tuzatish: cheka otishdan oldin, otish bo'lsa
  ham → yashil, e2e o'tdi.
- **E2E poygalari (testniki):** (1) menyu pasaytirishi React effektida, overlay ko'ringandan bir necha kadr keyin — tekshiruv kutadi
  (BR-019 usuli); (2) BR-028 — Sohil yo'lida sayt chetida sirpanish (log bilan isbotlandi, `bug-report.md`).
- **Brauzer (e2e, headless Chrome):** klikdan oldin `AudioContext` yo'q (`none`), "O'ynash" bosilgach `running`; birinchi o'q:
  `shot` 1, `hit` 1; 1 s yurish — 2 qadam (runtime 2, chalingan 2); granata: `pin`, `throw`, `bounce`, `detonation`; menyu: master
  0.7 → 0.175; slayder: namuna ovozi, "30%", master 0.075, qayta yuklashda saqlanadi, buzilgan sozlamada 70%; raundlar: `roundStart`,
  `roundLive`, `planted` 1, `beep` 79 (40 s fuse, 1 → 0.2 s), `detonation`, `roundEnd`. Tarmoqda so'rov xatosi yo'q (ovoz fayli
  yuklanmaydi), konsolda xato/autoplay ogohlantirishi yo'q.
- Skrinshot ko'rildi: `02-play-overlay` (720p, "Ovoz balandligi 70%", "O'ynash" tugmasi joyida — BR-027 buzilmagan).
- **Yakuniy:** `npm run verify` ✅ (boundaries 152 fayl, typecheck + scripts, 410 test: web 149, shared 45, game-logic 170,
  game-physics 46; `test:hooks` 11/11, `check:node` — training, sarob, sohil, build), lint 0, `test:e2e` 133/133 (×2 ketma-ket),
  `test:e2e:dev` 133/133.
- **Avtomatik tekshirilmagan:** tovush sifati va balansi, 3D yo'nalish hissi (chap/o'ng, masofa) — headless brauzer chaladi, lekin
  eshitib bo'lmaydi; Safari/Firefox'da Web Audio (eski listener API uchun zaxira yo'l yozilgan, sinalmagan).
- Foydalanuvchi uchun: `npm run dev` fonda (3000-port), `/`, `/play`, `/play?mode=rounds&map=sohil`, `/play?mode=rounds&map=sarob`
  200, bosh menyu brauzerda ochildi.

## S-011 · 2026-12-22 · Kod tekshiruvi, GitHub'ga ulash

### Q-045 — Boshlash asosi va natija
- Qonun bo'yicha 12 ta hujjat to'liq o'qildi (hook, D-036).
- Foydalanuvchi: **"git ni yo'lini ko'r, GitHub bilan ulanganmi; oldin barcha code analiz bag'larni yo'qotib, git'ga push qilib ber"**
  (`https://github.com/Kuplinov7788/Cs.16.git`).
- **Holat:** remote yo'q edi; GitHub'dagi `Cs.16` bo'sh, public; `gh` `Kuplinov7788` bilan kirgan.
- **Ishchi daraxtda topilgan (commit qilinmagan, hujjatlanmagan):** mashq rejimida saytlar chizilmasligi (BR-030) + runtime testi — tekshirildi.
- **Tekshiruv natijalari:** `check:boundaries` ✅ 152 fayl · `typecheck` ✅ · `test` ✅ 410/410 · `lint` ✅ 0 · `test:hooks` ❌ Node 24
  da (BR-029) → tuzatildi, 11/11 · `check:node` ✅ · `build` ✅ · `test:e2e` ✅ 133/133 · `npm audit` 0 zaiflik.
- Remote `origin` qo'shildi, `main` push qilindi.

## S-012 · 2026-12-26 · Foydalanuvchi o'zgarishini tekshirish va push

### Q-046 — Natija
- Qonun bo'yicha 12 ta hujjat to'liq o'qildi (hook, D-036).
- Foydalanuvchi: **"o'zgarishimni tekshirib chiq, reponi ham tekshir, conflict bor-yo'qligiga qarab push va merge qil"**.
- **Holat:** `origin/main` da foydalanuvchining 3 ta "asd" commit'i (`f6921ae`, `2af5c0e`, `0c08bda`) — faqat `task.md` oxiri, sof
  natija 5 ta bo'sh qator; ishchi daraxtda `task.md` ga "salom dunyo" qatori. Faqat `main` branch, PR yo'q, lokal va `origin/main`
  teng — conflict yo'q, merge qiladigan branch yo'q.
- **Repo tekshiruvi:** `git fsck` ✅ · conflict belgilari yo'q · `node_modules` yo'q edi → `npm ci` (0 zaiflik) · `npm run verify` ✅
  (boundaries 152 fayl, typecheck, test 410/410, `test:hooks` 11/11, `check:node`, build) · `lint` ✅ 0. E2E ishga tushirilmadi —
  kod o'zgarmagan, faqat `.md`.
- `AI_MEMORY.md` dagi eskirgan repo yo'li (`~/Desktop/counter 1.6`) → `~/Desktop/Cs.16`.

## S-012 (davomi) · 2026-12-26 · TASK 017 — barcha qurollar (017.1–017.3)

### Q-047 — Boshlash asosi
- Foydalanuvchi: **"ishni davom etiraver, har bir task bajarilganda GitHub'ga push qil"** → `next-session.md` dagi TASK 017; har
  `task.md` bandi tekshirilgach commit va `git push origin main` (Claude memory'ga ish qoidasi sifatida yozildi).
- Qonun bo'yicha 12 hujjat har siqilishdan keyin qaytadan to'liq o'qildi (hook, D-036).
- Texnik tanlovlar o'zimniki (D-042): 8 ta qurol va balans jadvali, pellet/burst modeli, 5 kategoriyali menyu, jamoa qurollari.

### Q-048 — 017.1–017.2 (`0291b6c`, `969562b`)
- 017.1: D-042 va `task.md` rejasi. 017.2: `shared` — `burst` rejimi, `pellets`/`pelletSpreadDeg`, `team`, 3 yangi kategoriya,
  8 qurol + ovozlari, kill mukofotlari, `BUY_CATEGORIES` + `buyCategoryItems` + `validateBuyCategories`; validator yangi qoidalari
  (pellet butun ≥ 1, pellet > 1 → konus > 0, burst config ↔ burst rejimi, burst ≤ magazin).
- **Dalil:** `npm run verify` ✅ (boundaries 152 fayl, typecheck, test 418: web 149, shared 53, game-logic 170, physics 46;
  `test:hooks` 11/11, `check:node`, build), lint 0. Shared testlaridagi o'z xatoim: `pellets: 0` uchun ikkinchi xato kutilgan — bitta.

### Q-049 — 017.3: pellet'lar, burst, jamoa, kategoriyali menyu
- **game-logic:** `stepWeapons` — bitta patron N ta `ShotRequest` (bir xil `shotIndex`, `pellet` indeksi; konus ichida tekis disk:
  radius `sqrt(hashUnit(…, 2+2p))`, burchak `hashUnit(…, 3+2p)`), `burstQueue` (bosish navbatni boshlaydi, interval, keyin
  `fireIntervalSeconds` pauza; almashtirish/reload/magazin tugashi bekor qiladi); `buy` — boshqa tomon quroli `team` bilan rad.
- **Runtime:** kategoriyali menyu (`buyCategory`, B — ochish / orqaga / yopish, raqam — kategoriya, keyin xarid va yana
  kategoriyalar; tomonga bo'sh kategoriya ochilmaydi); zarar `applyHit` + `reportHit` ga bo'lindi — patron pellet'lari bitta
  `TargetHitReport` ga yig'iladi (zarar yig'indisi, eng yaqin masofa, o'ldirgan yoki eng kuchli zona, kill bir marta); devorga
  tegish ovozi, `shot` ovozi va `shotsFired` — patronga bitta, iz — har pellet'ga. HUD: `category`, `categories`; debug:
  `menuCategory`, menyu bandlari kategoriya va tomon tugmalari bilan (e2e tugmalarni o'yindan o'qiydi, BR-024 ruhida).
- **UI:** menyu yuqorida kategoriyalar ("Raqam — bo'lim · B — yopish"), ichida bandlar ("B — orqaga"); `uz.economy.categories`
  (`Record<BuyCategoryId, string>` — typecheck talab qiladi). Tekis `BUY_MENU` va `validateBuyMenu` olib tashlandi.
- **Mutatsiyalar:** game-logic 7/7 qizil — pellet radius va burchak tuzi umumiy bo'lsa (**ikkalasi avval yashil qoldi**: test faqat
  konus ichida va farqli ekanini ko'rardi → baseDeg 0 da radius va burchaklar har xil testi qo'shildi), burst davom etmasa, reload'da
  saqlansa, pauzasiz, pellet e'tiborsiz, jamoa tekshiruvisiz. Runtime 12/12 qizil — pellet'lar alohida xabar qilinsa, devor ovozi
  yoki `shot` ovozi har pellet'ga, zarar yig'ilmasa, keyingi pellet o'ldirsa kill yo'qolsa, B kategoriyada yopsa, xariddan keyin
  kategoriyada qolsa, menyu/debug tomonni e'tiborsiz qoldirsa, kategoriyalar ichkarida ham ko'rinsa; **ikkitasi avval yashil qoldi**:
  bo'sh kategoriya ochilishi (standart menyuda bo'sh kategoriya yo'q — validator) → o'z kategoriyalari bilan test; yopilganda
  kategoriya saqlanishi → zonadan chiqib qaytib B bosish testi.
- **O'z xatoim (test bilan):** burst pauzasi testi 0.45 s ni aniq kutgan — tick qoldig'i bilan 0.4375 → ±1 tick.
- **E2E poygasi (BR-031, testniki):** ikkinchi `test:e2e` da "round 2 gives the bomb back" FAIL (1/4 ishga tushirish) — portlashdan keyin
  o'yin vaqti real vaqtdan orqada qoladi; keyingi pul tekshiruvi o'tgan. 2 marta qayta: 134/134. Kutish chegarasi kengaytirildi →
  `test:e2e` 134/134.
- Skrinshotlar ko'rildi: `28-buy-categories` (5 kategoriya, maslahat), `19-buy-menu` ("Xarid · Miltiqlar": AR-7, SR-2, SR-1 — M-4
  hujumchiga ko'rinmaydi, "B — orqaga").
- **Yakuniy:** `npm run verify` ✅ (boundaries 152 fayl, typecheck + scripts, 431 test: web 155, shared 52, game-logic 178,
  game-physics 46; `test:hooks` 11/11, `check:node`, build), lint 0, `test:e2e` 134/134 (4 ishga tushirishdan 3 tasi; 1 tasi BR-031, tuzatishdan keyin qayta — quyida), `test:e2e:dev` 134/134.
- Avtomatik tekshirilmagan: drobovik va burst "hissi" (konus kengligi, so'nish, pauza) — o'yinda sinab sozlanadi.

### Q-050 — 017.4: modellar, HUD "×3", mashq tanlovi
- **Modellar:** 8 ta yangi original low-poly model (`viewmodelModel.ts`): P-3 (jigarrang korpus, kompensator), D-50 (kumush slayd,
  yog'och dasta, tepki), S-5 (to'rtburchak korpus, uzun magazin, sim qo'ndoq), S-9 (zaytun rang bullpup, magazin dasta ortida),
  D-12 (uzun stvol, quvur magazin, yog'och pompa), M-4 (qora polimer, reyka va optika), SR-2 (jigarrang yengil snayper, kichik prizma),
  MG-1 (og'ir korpus, quti magazin, bipod). `VIEWMODEL_FOR_CATEGORY` → `VIEWMODEL_FOR_WEAPON` (`Record<WeaponId, ViewmodelKind>` —
  modelsiz yangi qurol kompilyatsiya bo'lmaydi); `ViewmodelState.category` olib tashlandi (model `weaponId` dan).
- **HUD:** `HudSnapshot.burstShots` — burst qurolda o'q soni yonida "×3" (`hud-burst`, izoh "Bir bosishda 3 ta o'q"). Drobovikda
  magazin patronlarni sanaydi (pellet'larni emas) — o'zgarish kerak emas.
- **Mashq:** `TRAINING_PRIMARIES` — barcha slot-1 o'q otuvchilari (8 ta, AR-7 birinchi — default); Esc panelida `flex-wrap`.
- **Testlar (+2):** har o'q otuvchining o'z modeli, granatalar bitta, ishlatilmagan model yo'q; o'q chaqnashi stvol uchida (hech qism
  undan oldinga chiqmaydi, 3 sm ichida); runtime: HUD `burstShots` (AR-7 — null, P-3 — 3); shared: tanlov = barcha slot-1 o'q
  otuvchilari. **Mutatsiyalar 6/6 qizil:** S-5 → avtomat modeli, drobovik chaqnashi stvol ichida, FB → pichoq modeli, `burstShots`
  doim null, har o'q otuvchiga 3, tanlovdan MG-1 tushib qolsa.
- **Brauzer (probe, `next start`, headless Chrome):** mashqda saqlangan tanlov bilan 8 ta asosiy qurol, raundlarda xarid bilan
  P-3 va D-50 — har biri faol (`weapon.id`), skrinshotlar ko'rildi: modellar AR-7/P-9 uslubida, bir-biridan farqli, pastki o'ng
  chorakda, ekranni to'smaydi; P-3 da HUD "18 / 72 ×3"; drobovik o'qida izlar devorda. E2E skrinshoti `02-play-overlay` (720p):
  tanlov 3 qatorga o'ralgan, "O'ynash" tugmasi joyida (BR-027 buzilmagan).
- **Yakuniy:** `npm run verify` ✅ (boundaries 152 fayl, typecheck + scripts, 433 test: web 157, shared 52, game-logic 178,
  game-physics 46; `test:hooks` 11/11, `check:node`, build), lint 0, `test:e2e` 134/134, `test:e2e:dev` 134/134.
- Avtomatik tekshirilmagan: modellar "hissi" (o'lcham, rang) real o'yinda; har kategoriyadan xarid va otish e2e'da — 017.5.

### Q-051 — 017.5: arsenal e2e, 0.13.0
- **Debug config:** `arsenal` — runtime'ning butun qurol to'plami (sotib olinadiganlar ham), har biri `pellets` va `burstShots` bilan
  (`debugWeapon()` — loadout bilan umumiy). Runtime testi: to'plam tartibi, AR-7 nomi o'z to'plamidan, D-12 pellet'lari, P-3 burst'i,
  pichoq 0/null. E2E 9 va 3 sonlarini nusxalamaydi (BR-024 ruhida).
- **E2E (+9, yangi raundlar sahifasi, `/play?mode=rounds&map=training`):** hujumchi menyusida 5 bo'lim, M-4 hujumchiga kalitsiz;
  1-raund muzlatishida P-3 sotib olinadi (qo'lda, $600, HUD "×3"); bitta bosish — 3 o'q, 3 iz, magazin −3, keyin boshqa o'q yo'q;
  P-3 bilan 1-raund yutiladi; 2-raund muzlatishida D-50 (P-3 o'rniga), HE, D-12 — har biri narxi bilan ($4650 → $2550); jonli
  raundda D-50 bitta klikka bitta o'q; D-12 bitta patron — bitta o'q, magazin −1, qumda **9 ta iz**; xarid vaqtida S-5 (D-12 o'rniga),
  0.5 s bosib turish — 7 o'q, magazin shuncha kamaydi. Mashqda Esc tanlovi runtime to'plamidagi har slot-1 o'q otuvchini (8 ta)
  ko'rsatadi. Skrinshotlar ko'rildi: `29-arsenal-burst-pistol` (P-3 modeli, "18 / 72 ×3", $600), `30-arsenal-shotgun` (qumda 9 ta
  izdan iborat to'da, D-12 modeli), `31-arsenal-smg` (S-5 modeli, 23 / 120, $1350), `01-main-menu` ("Prototip v0.13").
- **O'z xatoim (typecheck bilan):** yangi bo'limda `before` nomi oldingi bo'limdagi bilan to'qnashdi (`TS2451`) → `armsBefore`.
- **Mutatsiyalar (4/4 qizil, runtime testi):** pellet doim 1, `burstShots` doim null, `arsenal` = loadout, pichoqqa pellet 1.
- **E2E poygasi (BR-032, testniki, systematic-debugging):** uchinchi `test:e2e:dev` da Sarob va Sohil yurish/qo'yish tekshiruvlari FAIL (4).
  Skrinshot taymeri sekinlikni rad etdi; probe har siklni yozib ko'rsatdi: haydovchi yo'l nuqtasidan har siklda o'tib ketib, uning
  atrofida ~1.4 m da tebranadi (dev 3/6, `next start` 1/3). Tuzatish — nuqtadan o'tishni sahifa har kadrda tekshiradi (`walkThrough`).
  Probe: eski haydovchi (+300 ms sikl) 3/3 tiqildi, yangisi 3/3 o'tdi, tabiiy tezlikda 8/8. Keyin e2e: `next start` 143/143, `next dev`
  143/143 (×2 — quyida).
- **Yakuniy:** `npm run verify` ✅ (boundaries 152 fayl, typecheck + scripts, 433 test: web 157, shared 52, game-logic 178,
  game-physics 46; `test:hooks` 11/11, `check:node`, build), lint 0 (tuzatishdan keyin `typecheck` va `smoke.mjs` lint qayta — 0),
  `test:e2e` 143/143 (×4, oxirgisi tuzatishdan keyin), `test:e2e:dev` 143/143 (×4, ikkitasi tuzatishdan keyin; 1 ishga tushirish —
  139/143, BR-032, yuqorida).
- Avtomatik tekshirilmagan: qurollar balansi va "hissi" (burst pauzasi, drobovik konusi, PP aniqligi) real o'yinda; TASK 017 BR-032
  ni tez-tez chiqarganmi — o'lchanmagan.
- **Release:** `npm version 0.13.0 --workspaces --include-workspace-root --no-git-tag-version` (lockfile'da faqat 6 ta versiya
  qatori), menyu matni "Prototip v0.13", mashq tavsifi butun arsenalni aytadi.
