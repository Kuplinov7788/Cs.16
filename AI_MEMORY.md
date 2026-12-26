# AI_MEMORY — CS Tactical FPS

> Loyihaning **hozirgi holati** uchun yagona manba. Har sessiya oxirida yangilanadi.
> Eski sessiyalar tarixi pastdagi "Sessiyalar tarixi" bo'limida saqlanadi (o'chirilmaydi).

## Hozirgi holat (2026-12-26, S-012 — TASK 017 yakuni)

- **Versiya:** 0.13.0 — single-player harakat/fizika + qurollar (11 ta o'q otuvchi: to'pponchalar, PP, drobovik, avtomatlar, snayperlar,
  pulemyot — D-042; pichoq, 3 xil granata) +
  zarar modeli + birinchi shaxs qurol modellari + raundlar (mashq nishonlariga qarshi) + bomba (A va B saytlari) + pul, xarid,
  scoreboard + xarita tanlash (registr, tomonli spawn'lar, raund xaritasi validatori) + **Map 1 "Sarob"** (cho'l shaharchasi) +
  **Map 2 "Sohil"** (qirg'oq qishlog'i) + birlashtirilgan xarita mesh'lari (draw call 45/89 → 24/29) + **ovoz** (protsedural Web Audio,
  3D joylashuv, balandlik sozlamasi — D-041) + kategoriyali xarid menyusi va har qurolning o'z modeli (D-042).
- **Faza:** Phase 2 ✅ (006–009; o'yinchi o'limi va harakatlanuvchi hitbox'lar — Phase 5). Phase 3 ✅ nishonlarga qarshi
  (010 raundlar · 011 bomba · 012 pul/xarid/scoreboard; 5v5 va defuse o'yinda — bot'lar bilan). D-017 (15 raund) — default, tasdiq ochiq.
  **Phase 4:** 013 ✅ format + tanlash (D-038), 014 ✅ Map 1 "Sarob" (D-039), 015 ✅ Map 2 "Sohil" + performance (D-040); bot
  navigatsiya grafi — Phase 5 bilan. **Foydalanuvchi navbati (S-009):** TASK 016 ovoz ✅ (0.12.0, D-041) → TASK 017 barcha qurollar ✅ (0.13.0, D-042) → Phase 5.
- **Ochiq bug'lar:** faqat Low — BR-026 (0.43–0.47 m to'siqda tebranish; 0.9.0 dan xarita validatori ushlaydi) va uchinchi tomon
  BR-004/006/018. TASK 005 va TASK 007 review'i to'liq yopildi (0.3.2). BR-028 (e2e poygasi) 0.12.0 da, BR-031 va BR-032 (e2e poygalari) 0.13.0 da tuzatildi. Tafsilot: `bug-report.md`.
- **Keyingi:** Phase 5 — bot AI: bo'linish taklifi `next-session.md` da, foydalanuvchi tasdig'ini kutadi (oldingi fazalardagidek).
- **Qoida:** `CLAUDE.md` "QONUN" — har sessiya boshida CLAUDE.md, MASTER_PROMPT.md va barcha root `*.md` to'liq o'qiladi.
  Claude Code'da hook bilan majburiy (D-036): o'qilmaguncha Bash/Edit/Write bloklanadi.
- **Repo:** `~/Desktop/Cs.16`, git `main`, remote `origin` → `github.com/Kuplinov7788/Cs.16` (public, 2026-12-22).

### Nima ishlaydi (dalil: `qlindi.md` Q-003…Q-007)
- `/` bosh menyu (xarita tanlash), `/play?map=<id>` (yo'q — default, noma'lum — xato oynasi) — "Training Yard" ("Mashq hovlisi"):
  devorlar, yashiklar, ramp, zinapoya (clip ramp), crouch tunnel, beton maydoncha; **"Sarob"** (`/play?mode=rounds&map=sarob`),
  **"Sohil"** (`/play?mode=rounds&map=sohil`).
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
- **TASK 017 (D-042, 0.13.0):** 11 ta o'q otuvchi (+ P-3 burst, D-50, S-5, S-9, D-12 drobovik — 9 pellet, M-4 —
  himoya, SR-2, MG-1), har birining o'z modeli va ovozi; xarid menyusi 5 bo'lim (B → raqam → raqam); HUD "×3"; mashqda istalgan
  slot-1 qurol.
- 3 ta mashq nishoni (hitbox + player clip, tekkanda chaqnaydi), devor/yerdagi o'q izlari.
- **TASK 008 (D-030):** Burgut SR-1 snayper (o'ng tugma — prizma 40°/15°, overlay, zoom sezgirligi, bolt'dan keyin prizma qaytadi),
  Tig' pichog'i (3; chap — tez zarba, o'ng — sanchish), pauza menyusida asosiy qurol tanlovi (AR-7 / SR-1), birinchi shaxs qurol
  modellari (deploy, reload, turtki, tebranish, chaqnash; devorga kirmaydi).
- **TASK 009 (D-033):** granatalar slot 4 da — Guldurak HE (7 m, devor to'sadi), Chaqin FB (ko'rlik masofa/burchakka qarab),
  Tuman SG (15 s bulut); bosib turish — cheka, qo'yib yuborish — otish (chap uzoq, o'ng yaqin); mashqda qaytariladi.
- **TASK 010 (D-034):** "Raundlar" (`/play?mode=rounds`): o'yinchi — Hujumchilar, nishonlar — Himoyachilar; muzlatish 5 s, raund
  1:55, eliminatsiya / vaqt, 15 raund (8 g'alaba), hisob/taymer/natija HUD'da, "Qaytadan boshlash".
- **TASK 011 (D-035):** bomba Zilzila Z-1 (slot 5) — A saytida chap tugmani 3 s bosib turish qo'yadi (o'yinchi joyida turadi), fuse
  40 s raund taymerini almashtiradi, portlash (18 m, devor to'smaydi) nishonlarni yiqitadi; G — tashlash, ustidan yurib olish.
- **TASK 012 (D-037):** raundlar $1000 + to'pponcha + pichoq bilan boshlanadi; kill (qurol turiga qarab), raund g'alaba/mag'lubiyat
  (seriya bilan), plant → pul; B — xarid menyusi (spawn zonasi, muzlatish + 20 s; ochiq paytda 1–5 sotib oladi), qurol keyingi
  raundga o'tadi (o'q to'ladi), restart/halftime — boshlang'ich pul; Tab — hisob jadvali; HUD'da pul va "+N".
- **TASK 013 (D-038):** spawn'lar tomonli (`SpawnPoint.team`), Training Yard'da himoyachilar spawn'i va zonasi, B sayti (rampa
  platformasi ustida); validator raund xaritasi qoidalari va BR-026 qirrasini tekshiradi; bosh menyuda xarita tanlash, Esc panelida
  xarita nomi.
- **TASK 014 (D-039):** Map 1 **Sarob** — 80 × 80 m cho'l shaharchasi: hujumchilar janubi-g'arbda, himoyachilar shimoli-sharqda
  (5 + 5 spawn), A — qal'a hovlisi (2 m minora, zinapoya), B — karvonsaroy (ayvon), markazda bozor (quduq, rastalar), g'arbda uzun
  ko'cha, janubda bozor ko'chasi; 5 nishon; yangi ko'rinishlar `adobe` (xom g'isht), `cloth` (soyabon). Binolar ASCII rejadan.
- **TASK 015 (D-040):** Map 2 **Sohil** — 72 × 88 m qirg'oq qishlog'i: hujumchilar janubda, himoyachilar shimolda (5 + 5), A —
  bandargoh (2 m yuk supasi, sharqqa chiquvchi zinapoya, konteyner), B — zaytun hovlisi (juvoz), markazda maydon, sharqda sohil
  yo'li, tor ko'chalar; oq suvoq, cherepitsa tom plitalari, ko'k darcha/eshiklar (faqat vizual), tosh yo'l; 5 nishon. Xarita
  `(look, soya)` bo'yicha birlashtirilgan mesh'larda (`mapMesh.ts`): draw call Training Yard 24, Sarob 29, Sohil 30.
- **Zarar modeli (D-029):** zonalar bosh ×4 / ko'krak ×1 / qorin ×1.25 / oyoq ×0.75; HP 100; tana zirhi + dubulg'a, qurol
  `armorPenetration`. Nishonlar: yaqin — zirhsiz, o'rta — zirh + dubulg'a, uzoq — zirh; o'lsa orqaga yiqiladi, o'q o'tib ketadi,
  3 s dan keyin turadi. HUD: zona, nishon HP/zirh, kill feed (5 ta, 5 s), hit marker turlari.
- **TASK 016 (D-041):** ovoz — qadamlar (sirt, tezlik; cho'kkanda jim), sakrash/qo'nish, har qurol ovozi, reload, bo'sh magazin,
  prizma, pichoq, o'q tegishi (devor — nuqtada; nishon — zirh/bosh/o'ldirish tasdig'i), granatalar, bomba "pip"i (tezlashadi, chiroq u
  bilan), portlashlar, raund/xarid signallari. Hammasi kod bilan sintez (fayl yo'q), dunyodagilar 3D joylashgan, birinchi klikdan
  keyin yoqiladi, menyuda pasayadi; Esc panelida balandlik (localStorage).
- Physics API: `castBullet` (hitscan, `ignoreTargetId`), `createHitbox` (zona, `setEnabled`), `createPlayerClip`, `createProjectile` (granata, CCD), `createSensorBox` (bombsite/buy zone).

### Nima YO'Q (hali qilinmagan)
O'yinchining HP/o'limi va spectator kamera (zarar manbai yo'q — Phase 5), harakatlanuvchi hitbox'lar (o'yinchi/bot), o'yinda defuse
(mantiq bor, bot'lar kerak), zirh/dubulg'a/kit xaridi menyuda (qoida bor, zarar manbai yo'q), qurolni yerga tashlash, bot AI, multiplayer (game-server), DB/Prisma,
akkaunt, private room, do'stlar, otish rejimini almashtirish va patronni bittalab solish (D-042 rad etgan), bot navigatsiya grafi, key rebinding UI, crouch-jump, grafik sozlamalari.

### Tekshiruv (oxirgi ishga tushirish: 2026-12-26, 0.13.0)
`check:boundaries` ✅ (152 fayl) · `typecheck` ✅ · `test` ✅ 433/433 · `test:hooks` ✅ 11/11 · `check:node` ✅ (training, sarob, sohil) ·
`lint` ✅ · `build` ✅ · `test:e2e` ✅ 143/143 · `test:e2e:dev` ✅ 143/143. Draw call/kadr (spawn'da, e2e): Training Yard 24, Sarob 29,
Sohil 30 (chegara 50).

## Loyiha qisqacha
- Brauzerda ishlaydigan 3D tactical FPS, 5v5, bomba qo'yish/zararsizlantirish, pul iqtisodi, 15 raund, bot AI,
  internet multiplayer, private xonalar, do'st taklifi.
- Stek: Next.js 16 + TS 6, R3F 9 + three r187 + drei 10, Rapier 0.21 (`-compat`), Zustand 5, Tailwind 4, Framer Motion,
  Zod 4; reja: Colyseus 0.18, PostgreSQL + Prisma 7.10.
- Kontent original (D-009): jamoalar — Hujumchilar / Himoyachilar; xaritalar — original layout; o'yin ichidagi nom "TACTICAL FPS".

## Kod xaritasi (qayerda nima)
| Joy | Mazmun |
|---|---|
| `packages/shared/src/config/` | **Barcha** tuning qiymatlari: movement, physics, controls, mouse, render, weapons, combat, targets (zona hitbox'lari), settings (Zod) |
| `packages/game-logic/src/combat/health.ts` | `HealthState`, `applyDamage` (zona × zirh/dubulg'a, o'lim) — sof funksiya |
| `packages/game-logic/src/movement/stepMovement.ts` | Harakat modeli (sof funksiya, client + kelajakda server) |
| `packages/game-logic/src/weapons/` | `stepWeapons` (otish/ammo/reload/almashtirish/recoil), `resolveShot`, spread, deterministik hash |
| `packages/game-logic/src/rules/match.ts` | Raund holat mashinasi `stepMatch` (sof, tick bilan, D-034, `planted` — D-035); qoidalar `shared/config/rules.ts` |
| `packages/game-logic/src/rules/bomb.ts` | Bomba: qo'yish, defuse, tashlash/olish, `bombsiteAt` (sof, D-035); buyum `WEAPONS.zilzila_z1` |
| `packages/game-logic/src/economy/` | `money.ts` (`addMoney`, `killRewardFor`, `roundPayout`), `buy.ts` (`buyTicksLeft`, `buyZoneAt`, `buy`, rad sabablari) — D-037; config `shared/config/economy.ts` |
| `apps/web/src/components/hud/EconomyPanel.tsx` | Pul paneli va xarid menyusi; `ScoreboardPanel.tsx` — Tab jadvali |
| `apps/web/src/components/game/BombView.tsx` | Sayt chizig'i/harfi va yerdagi bomba; HUD — `hud/BombPanel.tsx`, `RoundPanel.tsx` |
| `packages/game-logic/src/maps/trainingGround.ts` | Xarita ma'lumoti + `TRAINING_GROUND_LANDMARKS` (testlar uchun: saytlar, himoyachilar spawn'i) |
| `packages/game-logic/src/maps/sarob.ts` | Map 1 "Sarob": ASCII `PLAN` + `BLOCKS`, detallar, saytlar, spawn'lar, nishonlar; `SAROB_LANDMARKS` (yo'llar, minora) |
| `packages/game-logic/src/maps/build.ts` | `layoutSolids` (ASCII reja → birlashtirilgan qutilar, `roof` — tom plitasi), `stairs` (istalgan yo'nalish) va `stairsNorth` (pog'onalar + clip ramp, D-023, D-040) |
| `packages/game-logic/src/maps/sohil.ts` | Map 2 "Sohil": `PLAN` + `BLOCKS` (tom plitalari), supa va zinapoya, darcha/eshiklar (`collision: false`), saytlar, spawn'lar, nishonlar; `SOHIL_LANDMARKS` (yo'llar, supa) |
| `apps/web/src/game/render/mapMesh.ts` | `buildMapMeshes` — xarita qutilari `(look, castShadow)` bo'yicha bitta geometriyaga (world-UV va aylanish pishirilgan); `MapView` har guruhga bitta mesh (D-040) |
| `packages/game-logic/test/floorGrid.ts` | Testlar uchun yurish to'ri (ehtiyotkor) va Dijkstra masofalari — xarita "o'ynaladiganligi" testlari (D-039) |
| `packages/game-logic/src/maps/index.ts` | Registr `MAPS`, `MAP_IDS`, `DEFAULT_MAP_ID`; `queries.ts` — `spawnsFor`, `supportsRounds`; `validateMap.ts` (D-038) |
| `packages/shared/src/config/maps.ts` | `DEFAULT_MAP_RULES` (qirra, spawn masofasi, tolerance) + `validateMapRules` |
| `apps/web/src/game/runtime/playParams.ts` | `/play?mode=&map=` o'qish (`parsePlayParams`) va havola (`playHref`) |
| `packages/game-physics/src/PhysicsWorld.ts` | Rapier world, map colliderlar, query/projectile/sensor API |
| `packages/game-physics/src/CharacterBody.ts` | KCC capsule, stance, surface probe |
| `apps/web/src/game/runtime/GameRuntime.ts` | O'yin sikli (fixed 64 Hz), qurollar, nishonlar (HP/zirh, o'lim, respawn), o'q izlari, kamera (interpolatsiya + recoil), HUD snapshot |
| `apps/web/src/game/input/InputManager.ts` | Klaviatura/sichqoncha (tugmalar `Mouse<n>`), edge'lar, Pointer Lock |
| `apps/web/src/components/game/` | R3F: `GameShell`, `GameCanvas`, `MapView`, `Lighting`, `FirstPersonCamera`, `TargetsView` (yiqilish), `ImpactMarks` |
| `apps/web/src/game/render/targetModel.ts` | Nishon maketi zonalar bo'yicha (zirh/dubulg'a), yiqilish pivoti va `targetFallAmount` |
| `apps/web/src/game/runtime/movementPhysics.test.ts` | game-logic + real Rapier integratsiya testlari (qiyalik, ship) |
| `packages/shared/src/config/audio.ts` | `DEFAULT_AUDIO_CONFIG` (balandlik, menyuda pasayish, ovozlar chegarasi, masofa, qadam, "pip"), `WEAPON_SOUNDS`, `SURFACE_SOUNDS`, `bombBeepPeriod` (D-041) |
| `apps/web/src/game/audio/` | `recipes.ts` (hodisa → oscillator/shovqin qatlamlari, sof), `mix.ts` (`VoicePool`, `masterGain`, `listenerAxes`), `SoundEngine.ts` (Web Audio); R3F: `components/game/SoundSystem.tsx` |
| `apps/web/e2e/smoke.mjs` | Brauzer smoke test (`?debug=1` hook orqali), 143 tekshiruv; draw call o'lchovi (`drawCallsPerFrame`, chegara `MAX_DRAW_CALLS_PER_FRAME` 50) |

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
- **Zarar (D-029):** `damageAtDistance` yaxlitlamaydi; yaxlitlash faqat `applyDamage` da (zirhdan keyin). Zona multiplikatori zirhdan oldin.
- **Hitbox o'chirish:** `collider.setEnabled(false)` nur query'ga faqat keyingi `step()` da ta'sir qiladi — `castBullet` predicate bilan
  darhol filtrlaydi; yoqilgan hitbox esa keyingi step'da qaytadi (runtime'da respawn step'dan oldin).
- **Spawn'dan qaraganda** 1.2 m `cover-wall` uzoq nishonlarning qorni/oyog'ini to'sadi — testda zonani nishonga olishdan oldin yaqinlash.
- Yangi harakatlanuvchi soya tashlovchi — `gl.shadowMap.needsUpdate = true` faqat harakat kadrlarida (`TargetsView` namunasi).
- Kill feed/hit marker hodisalari store'ga darhol (10 Hz snapshot'ni kutmaydi); `GameShell` mount'da `hudStore.reset()`.
- **Raundlar (D-034):** match runtime yaratilganda emas, o'yinchi birinchi kirganda boshlanadi (`GameShell` effekti → `restartMatch`).
  Rounds rejimida nishon `respawnTargets` bilan turmaydi, faqat `resetRound` da; yangi o'lik holat qo'shsang — `resetRound` ga ham qo'sh.
  Raund vaqti tick'da (`ticksFor`); HUD soniyasi `Math.max(0, ceil)` (`-0` tuzog'i).
- **Bomba (D-035):** o'yinchining qurollari `freshWeapons()` dan (loadout + bomba, agar u o'yinchida bo'lsa) — respawn va
  `setSettings` bombani yo'qotmasin. `resetRound` da avval `armBomb()`, keyin `placeAtSpawn()`. Yangi qurol turi (`kind`) qo'shsang —
  `getDebugConfig` typecheck'da qizil bo'ladi, ataylab; yangi qurol id'si — `VIEWMODEL_FOR_WEAPON` da (D-042).
- **Qonun to'sig'i (D-036):** Bash/Edit "QONUN … bloklandi" desa — ro'yxatdagi hujjatlarni Read bilan oxirigacha o'qi, chetlab
  o'tma. Siqilishdan keyin hammasi qaytadan. Hook skripti `scripts/hooks/doc-law.mjs`, testlari `npm run test:hooks`.
- **Esc paneli (BR-027):** markazlash bolaning `m-auto` cheklari bilan; `items-center` + `overflow-y-auto` qaytarma — baland panel
  boshini yetib bo'lmaydigan joyga chiqaradi. Panelga qator qo'shsang — 720p e2e skrinshotini ko'r.
- **Iqtisod (D-037):** raund qurollari endi `freshWeapons()` emas: `resetRound(fresh)` — yangi match/halftime'da yangi loadout,
  aks holda `restockedWeapons()` (o'q to'la, bomba faqat shu raundda o'yinchida bo'lsa). Rounds'da killY respawn qurolni
  saqlaydi, `setSettings` mashq qurolini faqat `training` da o'zgartiradi. Menyu ochiq paytda `selectSlot` xaridga ketadi
  (`stepMenus`, `stepWeapons` dan oldin) — testda raqam bosishdan oldin menyu yopiqligini tekshir. Rounds runtime testlari
  AR-7/granata kutsa — `loadout: TRAINING_LOADOUT` ber. HUD'ga tick ichidagi o'zgarish (pul, menyu) — `hudDirty`.
- **Xaritalar (D-038):** saytli xarita = raund xaritasi: har spawn `team` bilan, har tomonga spawn va buy zone, spawn o'z zonasida
  va saytda emas — validator (`maps.test.ts`, `check:node`) ushlaydi. Yangi xarita: `MAPS` ga qo'sh, `uz.maps` ga nom/tavsif
  (typecheck talab qiladi), testda `validateMapDefinition(map)` → `[]`. O'yinchi spawn'i `spawnFor(playerTeam)` — `this.spawn`
  maydoni yo'q. 0.4–0.5 m qirrali to'g'ri quti — validator xatosi (BR-026); zinapoya pog'onalari `collision: false` + clip ramp.
  B sayti platforma ustida: HUD `onSite` hodisada yuboriladi — testda qo'yish boshlangandan keyin o'qi.
- **Sarob (D-039):** binoni o'zgartirsang — ASCII `PLAN` ni tahrirla (qator uzunligi bir xil), keyin `maps.test.ts` (yo'llar,
  himoyachilar ≤ 3/4, tom qoidasi) va runtime yo'l testlari (`SAROB_LANDMARKS`) qaytadan. Yurish to'ri ehtiyotkor: aylantirilgan
  quti (clip ramp) o'rab turgan doira bilan to'sadi — landmark'ni rampa yoniga qo'yma. Bino yoniga baland buyum qo'ysang — tom testi
  qizil bo'ladi (tomga chiqish). Yangi xarita nishoniga `uz.hud.targetNames` da nom (`uz.test`). E2E Sarob yo'li burchak nuqtasi
  `(24, 31)` orqali — to'g'ri chiziq uy burchagiga uriladi. Draw call bazasi e2e'da (`MAX_DRAW_CALLS_PER_FRAME`).
- **Mesh va Sohil (D-040):** xarita endi qutilar emas, `buildMapMeshes` guruhlari bo'lib chiziladi — yangi `SolidLook` qo'shsang:
  `textures.ts` (rassom, plitka, seed), `MapView` ROUGHNESS/METALNESS (typecheck talab qiladi). Harakatlanuvchi/buziladigan buyum
  xaritaning statik solid'i bo'lmasin (bitta mesh'ga pishiriladi). Euler tartibi XYZ fizika va render'da bir xil — aylantirilgan
  quti testi (`mapMesh.test.ts`). Sohil'ni o'zgartirsang — `maps.test.ts` (yo'llar, balans, tor ko'chalar, tomlar, darchalar
  devorda), runtime (`SOHIL_LANDMARKS`) va e2e yo'li (`SOHIL_MID_A_ROUTE` = `midToARoute`). Zinapoya: `stairs({ climb })`, `x, z` —
  pastki pog'onaning old qirrasi; landmark'ni clip ramp yoniga qo'yma (to'r ehtiyotkor). E2E'da o'yinga kirgandan keyingi sirt
  bir tick kechikadi (match qayta boshlanadi) — `waitSnap` bilan o'qi.
- **Qurollar to'plami (D-042):** menyu ikki bosqichli — runtime testida `pressKeys(input, run, MENU.rifles, 1)`, e2e tugmalarni
  `config().economy.menu` dan oladi (`categoryKey`, `keys.attack`). Yangi zarar manbai: bitta zarba — `damageTarget`; bir nechta
  bo'lak (pellet kabi) — `applyHit` har biriga, `reportHit` bir marta. `ShotRequest.pellet`: ovoz va `shotsFired` faqat `pellet === 0`.
  Jamoa quroli (`team`) boshqa tomon menyusida ko'rinmaydi; o'yinchi raundlarda hujumchi — M-4 faqat halftime testida.
  Model qurol id'si bo'yicha (`VIEWMODEL_FOR_WEAPON`, `ViewmodelState.weaponId`), yangi model — chaqnash stvol uchida (test).
  Mashq tanlovi `TRAINING_PRIMARIES` = barcha slot-1 o'q otuvchilari (test); P-3/D-50 faqat raundlarda xarid bilan.
  E2E qurol sonlarini (pellet, burst, narx, tugmalar) `config().arsenal` va `config().economy.menu` dan oladi; arsenal bo'limi
  yangi sahifada: 1-raundda $1000 bilan P-3, 2-raundda D-50 + HE + D-12, keyin S-5 — narxlar o'zgarsa pul yetishini qayta hisobla.
- **Ovoz (D-041):** runtime faqat `SoundEvent` yozadi (`this.sound(cue, position)`), Web Audio faqat `game/audio` da. Yangi hodisa turi —
  `SoundCue` ga, `recipes.ts` switch'iga (`never` — typecheck talab qiladi) va `recipes.test.ts` `SAMPLES` ga. Yangi qurol (TASK 017) —
  `WEAPON_SOUNDS` ga yozuv (typecheck talab qiladi; o'q otmaydigan — `null`). `AudioContext` faqat foydalanuvchi harakatidan keyin
  (`unlock()`): oldin yaratsang konsolga autoplay ogohlantirishi chiqadi va e2e qizil. Hodisa bir tick'da bir nechta holat
  o'zgarishini o'tkazib yuborishi mumkin (masalan, tez bosishda `grip` va otish bir qadamda) — runtime testida `tap` bilan tekshir.
  E2E'da ovozni eshitib bo'lmaydi — `__TACTICAL_DEBUG__.audio()` (holat, `played`, `byKind`, `master`); menyu pasaytirishi effektda,
  `waitSnap` bilan o'qi. Sohil e2e yo'li oxirida o'yinchi to'xtagan holda ichida bo'lguncha yuradi (BR-028).
- **E2E yo'l nuqtalari (BR-032):** kichik nuqtaga `walkThrough` bilan yur (sahifa har kadrda tekshiradi) — `walkTo` ning o'z tekshiruvi
  sikl boshida (0.8 s gacha), sprintda nuqtadan o'tib ketib, atrofida aylanib qoladi. `walkTo` faqat katta hudud (sayt ichi) uchun.

## Muhim fayllar
| Fayl | Nima uchun |
|---|---|
| `MASTER_PROMPT.md` | Qoidalar va ish jarayoni (asosiy manba) |
| `task.md` | Barcha vazifalar (checkbox) |
| `qlindi.md` | Bajarilgan ishlar jurnali (dalil bilan) |
| `architecture.md` | Modullar, import yo'nalishlari, protokol, xavfsizlik, dependency jadvali |
| `decisions.md` | Qarorlar D-001 … D-042 |
| `bug-report.md` | Audit natijalari va ochiq muammolar |
| `next-session.md` | Keyingi qadam |

## Sessiyalar tarixi
- **S-001 (2026-12-14):** loyiha hujjatlari yaratildi (planning) → monorepo arxitekturasi → TASK 001–003
  (o'ynaladigan prototip, 88 test, e2e 32/32) → mustaqil audit (TASK 004) → sessiya yakuni.
- **S-002 (2026-12-15):** TASK 005 — audit tuzatishlari: BR-001, 002, 005, 007, 009–014, 017 tuzatildi, BR-015 qisman,
  flaky e2e (BR-019) tuzatildi; 0.1.1; testlar 88 → 99, e2e 32 → 36. Ochiq: BR-003, 008, 015 (nonce), 016.
- **S-003 (2026-12-15):** Phase 2 bo'linishi tasdiqlandi → TASK 006 (qurol tizimi asosi): config, sof `stepWeapons`, hitscan,
  `PLAYER_CLIP`, nishonlar, HUD, o'q izlari; 143 test, e2e 46/46; 0.2.0.
- **S-004 (2026-12-16):** "ishni davom et" → TASK 007 (D-029): hitbox zonalari, `applyDamage` (HP/zirh/dubulg'a), nishon o'limi va
  respawn, kill feed, yiqilish animatsiyasi; 180 test, e2e 53/53; 0.3.0.
- **S-005 (2026-12-16):** loyiha tekshiruvi (audit 0 zaiflik, ochiq BR'lar amalda) + TASK 007 mustaqil review: 0 High/Medium,
  BR-020–BR-023 tuzatildi (respawn'dan oldin turish, bo'yin qutisi, tick tartibi testi, zirh min 1); 182 test; 0.3.1.
  TASK 008 rejasi `task.md` da, qurol modellari ma'lumoti `viewmodelModel.ts` (hali ulanmagan).
  Keyin "ochiq qolgan tasklar": BR-024, BR-016, BR-008 (D-031, Node type stripping), BR-015 (D-032, nonce CSP), BR-003
  (`stepAhead`), BR-025 qabul; 189 test, e2e 55/55; 0.3.2.
- **S-006 (2026-12-16):** "go go tezlashtir" → TASK 008 (D-030, 0.4.0); CLAUDE.md qonuni; TASK 009 granatalar (D-033, 0.5.0) —
  Phase 2 yopildi; "davom et" → Phase 3 bo'linishi, TASK 010 raundlar (D-034, 0.6.0); "run qlib ber va davom et" → TASK 011
  bomba (D-035, 0.7.0), BR-027 tuzatildi; "go" → qonun kod to'sig'i (D-036), TASK 012 iqtisod/xarid/scoreboard (D-037, 0.8.0) —
  Phase 3 yopildi; 318 test, e2e 106/106.
- **S-007 (2026-12-17):** "davom et ishni barcha codelarni oqib chiqgan xolda" → Phase 4 bo'linishi qabul qilindi (013/014/015),
  "run qlib ber" → dev server; TASK 013 xarita formati va tanlash (D-038, 0.9.0) — 335 test, e2e 110/110.
- **S-008 (2026-12-17):** "tasklarni davom etiir", "va run qlib ber" → TASK 014 Map 1 "Sarob" (D-039, 0.10.0) — 353 test,
  e2e 118/118; dev server ochiq qoldirildi.
- **S-009 (2026-12-17):** "nima ishlar qoldi", "run qlib ber", "ochiq tasklarni qilishni boshla, audio va barcha qurollarni taskga
  qo'sh" → TASK 016 (ovoz) va 017 (barcha qurollar) `task.md` ga; TASK 015 Map 2 "Sohil" + birlashtirilgan mesh'lar (D-040, 0.11.0)
  — 382 test, e2e 125/125; dev server ochiq.
- **S-010 (2026-12-18):** "tasklarni davom et va undan keyin menga run qlib ber" → ishchi daraxtda topilgan 016.1–016.2 tekshirildi
  va commit qilindi, TASK 016 ovoz yakunlandi (D-041, 0.12.0) — 410 test, e2e 133/133; tez bosishda cheka ovozi va BR-028 tuzatildi;
  dev server ochildi.
- **S-011 (2026-12-22):** "bag'larni yo'qot va GitHub'ga push qil" → to'liq tekshiruv, BR-029 (`test:hooks` Node 24) va BR-030
  (mashqda sayt belgisi) tuzatildi, `origin` ulandi va push qilindi.
- **S-012 (2026-12-26):** "o'zgarishimni tekshir, conflict bo'lmasa push va merge qil" → foydalanuvchining `task.md` dagi qo'lda
  yozgan qatorlari tekshirildi va push qilindi; faqat `main` branch, PR yo'q — merge qiladigan narsa yo'q edi. Keyin "ishni davom
  etiraver, har bir task bajarilganda GitHub'ga push qil" → TASK 017 barcha qurollar (D-042, 0.13.0) — 433 test, e2e 143/143;
  har band (017.1–017.5) tekshirilib push qilindi, BR-031 tuzatildi.
