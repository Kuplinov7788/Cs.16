# Bug report — CS Tactical FPS

> Severity: **Critical** (o'yin ishlamaydi / xavfsizlik) · **High** (asosiy funksiya buzilgan) ·
> **Medium** (sezilarli, lekin aylanib o'tish mumkin) · **Low** (kosmetik / kichik).
> Holat: `Ochiq` | `Tuzatildi (versiya, dalil)` | `Qabul qilindi (sabab)`.
> Tasdiq: **tasdiqlangan** (takrorlandi) · **plausible** (mantiqan to'g'ri, real qurilmada tekshirish kerak).
> Qoida (MASTER_PROMPT §4.12): audit topilmalari avtomatik qayta yozilmaydi — TASK 005 orqali, foydalanuvchi tasdig'i bilan.

## Audit — 2026-12-14 (TASK 004)

**Kim:** mustaqil reviewer agent (faqat o'qish rejimi), topilmalarni asosiy sessiya qayta tekshirdi (`qlindi.md` Q-008).
**Qamrov:** arxitektura, Next.js, TypeScript, R3F, Rapier, player controller, klaviatura, sichqoncha, collision,
performance, memory leak, React render, xavfsizlik, dependency moslik.
**Natija:** Critical — 0 · High — 1 · Medium — 6 · Low — 11.
**TASK 005 (2026-12-15, 0.1.1):** 18 tadan 11 tasi tuzatildi (har birida avval qizil bo'lgan test yoki o'lchov), BR-015 qisman, 6 tasi ochiq — "Ochiq (TASK 005 qoldig'i)" jadvali. Qo'shimcha: BR-019 (flaky e2e) topildi va tuzatildi.

### Critical
Topilmadi.

### High

#### BR-001 — Mouse spike filtri tez burilishlarni (flick) yo'qotadi · plausible · Tuzatildi (0.1.1)
- **Fayl:** `apps/web/src/game/input/InputManager.ts` (`onMouseMove`), `packages/shared/src/config/mouse.ts` (`maxDeltaPerEvent: 400`).
- **Sabab:** |movementX/Y| > 400 bo'lgan event butunlay tashlanadi (clamp emas). Brauzer mousemove'larni kadr bo'yicha birlashtiradi,
  `unadjustedMovement` esa xom count beradi. Taktik sozlamada (800 DPI, ~40 sm/360°, sens ≈ 0.23) 400 count ≈ 11.5°/event →
  60 FPS da ~690°/s dan tez burilish butunlay yo'qoladi, nishonga olish "yopishib qoladi".
- **Tasdiqlash usuli:** real sichqoncha bilan sens 0.25, 60 Hz ekranda tez flick paytida `movementX` ni loglash.
- **Yechim:** faqat `pointerlockchange` dan keyingi ~100 ms ichidagi birinchi event(lar)ni tashlash (yoki faqat
  `unadjustedMovement`siz fallback yo'lida); boshqa paytda hech qachon tashlamaslik. Unit test bilan.
- **Tuzatildi:** katta delta faqat lock'dan keyingi `lockSpikeWindowMs` (100 ms) ichida tashlanadi. Dalil: `InputManager.test.ts`
  "keeps fast flicks later in the game" — oldin `dx 30` (600 count tashlangan), endi `dx 630`. Real sichqoncha bilan qo'lda sinash hali kerak.

### Medium

#### BR-002 — Tik qiyalikka itarilganda saqlangan tezlik noto'g'ri · tasdiqlangan · Tuzatildi (0.1.1)
- **Fayl:** `packages/game-physics/src/CharacterBody.ts` (`WALL_NORMAL_Y = 0.3`), `packages/game-logic/src/movement/stepMovement.ts` (hitWall bloki).
- **Sabab:** 0.3 ≤ |normal.y| ≤ 0.7 kontakt na devor, na ship deb hisoblanadi → gorizontal tezlik tuzatilmaydi.
  Chiqib bo'lmaydigan 46°–72° qiyaliklar shu oraliqqa tushadi.
- **Dalil:** 60° qiyalikka 3 s itarilganda state tezligi **4.20 m/s**, haqiqiy siljish **0.002 m/s** (probe, 2026-12-14).
  1 m yashik yuziga urilganda muammo takrorlanmadi (tezlik to'g'ri 0).
- **Ta'sir:** HUD tezligi noto'g'ri, sakrashda "soxta" momentum, kelajakda server reconciliation farqi (velocity — `PlayerMovementState` qismi).
- **Yechim:** gorizontal applied < desired bo'lsa tezlikni `appliedDelta/dt` ga tenglash (yoki `ny < cos(maxSlopeClimbAngle)` → blocking). Regression test.
- **Tuzatildi:** `CharacterBody` da normal.y < cos(46°) kontakt devor deb hisoblanadi. Dalil: `movementPhysics.test.ts` — 60° qiyalikda
  tezlik **4.2 → < 0.1 m/s**; 18° rampa hali to'liq tezlikda chiqiladi; `physicsWorld.test.ts` — `hitWall` endi `true`.

#### BR-003 — Rapier autostep har pog'onada bir necha tick "qotadi" · tasdiqlangan · Qisman hal qilindi
- **Fayl:** `packages/game-physics/src/CharacterBody.ts` (`enableAutostep`), `stepMovement.ts` (hitWall'da tezlik reset).
- **Dalil:** izolyatsiyalangan testda 0.333 m pog'onalarda ~33 "stuck" tick (6 pog'ona); runtime'da tezlik reset bilan 3 s ichida
  2 m platformaga chiqib bo'lmadi (max y = 1.635 m). Sozlamalar (maxHeight 0.45/0.5, minWidth 0.05, snap 0) yaxshilamadi.
- **Hozirgi yechim:** zinapoyalarda ko'rinmas clip ramp (D-023) — Training Yard'da silliq (runtime testi o'tadi).
- **Qolgan:** ≤ 0.4 m to'siqlarda (bordyur) hitch saqlanadi. Yechim varianti: custom step-up yoki pog'onada tezlikni saqlash.

#### BR-005 — Ship ostida turishga ruxsat beriladi, lekin keyin harakat qotadi · tasdiqlangan · Tuzatildi (0.1.1)
- **Fayl:** `packages/game-physics/src/CharacterBody.ts` (`canStand`).
- **Sabab:** tekshiruv capsule'i radiusi `skinWidth` ga kichraytirilgan → uchi feet + 1.80 m. Haqiqiy capsule uchi feet + 1.82 m,
  KCC yana 0.02 m bo'shliq saqlaydi → kerakli balandlik 1.84 m.
- **Dalil:** ship 1.835 m → "standing", 1 s da **0.033 m** siljidi (qotdi); 1.845 m va undan baland → 4.04 m (probe).
- **Yechim:** tekshiruv shakli tepada feet + skin + standingHeight + skin gacha yetishi kerak (pastki qismi yerdan yuqori qolgan holda). Testlar: 1.81, 1.83, 1.85 m.
- **Tuzatildi:** tekshiruv capsule'i tepasi feet + 1.84 m, pastki sferasi haqiqiy capsule bilan bir markazda (radius − skin).
  Dalil: ship 1.81 / 1.83 m → cho'kkan holda yuradi (oldin turib, 1 s da 0.11 m); 1.85 / 2.5 m → turib 4 m yuradi.

#### BR-007 — Ctrl+W (cho'kib oldinga) tabni yopadi — xavfsizlik to'ri yo'q · tasdiqlangan (brauzer cheklovi) · Tuzatildi (0.1.1)
- **Fayl:** `apps/web/src/components/game/GameShell.tsx`. D-010 bu xavfni qabul qilgan (C tugmasi, fullscreen + Keyboard Lock).
- **Yechim:** o'yin boshlangandan keyin `beforeunload` handler (`preventDefault`) — Chrome "Saytdan chiqasizmi?" so'raydi. D-010 ni to'ldiradi.
- **Tuzatildi:** `GameShell` — `started` bo'lgach `beforeunload`. Dalil: e2e "leaving a started game asks for confirmation" — tuzatishsiz
  FAIL ("no dialog"), tuzatish bilan PASS; o'yin boshlanmaguncha so'ralmaydi.

#### BR-008 — `packages/*` oddiy Node'da yuklanmaydi (server qayta foydalanishiga to'siq) · tasdiqlangan · Ochiq
- **Fayl:** har package `package.json` → `exports: ./src/index.ts`; manbada papka/kengaytmasiz importlar.
- **Dalil:** `node -e "import('@tactical/shared')"` → `ERR_UNSUPPORTED_DIR_IMPORT`; `@tactical/game-physics` → `ERR_MODULE_NOT_FOUND`.
- **Yechim (qaror kerak, Phase 6 dan oldin):** (a) build qadami (tsc/tsup → `dist`, `types`/`import` export shartlari) yoki
  (b) server `tsx`/bundler orqali ishlaydi va bu hujjatlashtiriladi. Ikkalasida ham Node import smoke test.

#### BR-017 — Sakrash balandligi config'dan ~5% yuqori · tasdiqlangan · Tuzatildi (0.1.1)
- **Fayl:** `packages/game-logic/src/movement/stepMovement.ts` (jump tick).
- **Sabab:** diskret integratsiya: sakrash tick'ida gravity qo'llanmaydi → apex ≈ h + v₀·dt/2 = 1.05 + 0.05 m.
- **Dalil:** e2e apex **1.101 m** (config 1.05); unit test ±5% chegarasida zo'rg'a o'tadi.
- **Yechim:** `v₀ = sqrt(2gh) − g·dt/2` (yoki sakrash tick'ida ham gravity) va testni ±2% ga qattiqlashtirish.
- **Severity izohi:** Medium — keyinchalik yashik/devor balandliklari shu qiymatga qarab loyihalanadi.
- **Tuzatildi:** `v₀ = sqrt(2gh) − g·dt/2`. Dalil: unit test ±1% (oldin 1.101 m → FAIL), qoldiq xato nazariy g·dt²/8 ≈ 0.6 mm.

### Low

| ID | Muammo | Fayl | Tasdiq | Yechim |
|---|---|---|---|---|
| BR-004 | `THREE.Clock` deprecation warning (×2–3) | `@react-three/fiber@9.8.2` ichida `new THREE.Clock()`; three r183+ | tasdiqlangan, uchinchi tomon | R3F yangilanishini kutish; e2e `KNOWN_WARNINGS` da hujjatlangan |
| BR-006 | `eslint@9.39.5` "no longer supported" ogohlantirishi | `apps/web/package.json` | tasdiqlangan | eslint-config-next plaginlari ESLint 10 ni qo'llaganda yangilash |
| BR-009 | Boundary check relative importlarni tekshirmaydi | `scripts/check-boundaries.mjs:90` | tasdiqlangan · **Tuzatildi (0.1.1)** | `relativeRoots`; 3 ta ataylab qo'yilgan relative buzilish ushlandi |
| BR-010 | `respawn()` `FixedTimestep.advance()` ichida → accumulator −step | `GameRuntime.ts` (`tick`/`respawn`), `FixedTimestep.ts` | tasdiqlangan: alpha = −1, keyingi kadr 0 tick · **Tuzatildi (0.1.1)** | advance ichidagi reset kadrni tugatadi; test: alpha −1 → 0 |
| BR-011 | Pauza/davom etishda butun 3D sahna qayta render | `GameShell.tsx` → `GameCanvas` | kod o'qildi · **Tuzatildi (0.1.1)** | `memo(GameCanvas)`, faqat `paused` o'tadi |
| BR-012 | WebGL xatosi o'yinning o'z xato overlay'iga tushmaydi | `/play` da error boundary yo'q | kod o'qildi · **Tuzatildi (0.1.1)** | `CanvasErrorBoundary`; e2e WebGL'siz brauzer → o'yin xato oynasi (tuzatishsiz FAIL) |
| BR-013 | Pointer lock rad etilganini faqat Promise orqali aniqlash | `InputManager.requestPointerLock` | plausible · **Tuzatildi (0.1.1)** | `pointerlockerror` → menyuda xabar; unit test |
| BR-014 | Statik sahnada shadow map har kadr qayta chiziladi; overlay ostida ham to'liq render | `GameCanvas`, `Lighting` | kod o'qildi · **Tuzatildi (0.1.1, D-027)** | draw call/kadr 54 → 28, pauzada 60 → 10 FPS, simulyatsiya 64 tick/s |
| BR-015 | CSP va HSTS yo'q; `?debug` istalgan qiymat bilan yoqiladi | `next.config.ts`, `GameShell.tsx` | tasdiqlangan · **Qisman (0.1.1)** | CSP (nonce'siz, Next.js qo'llanmasi + `'wasm-unsafe-eval'`), HSTS, `?debug=1` aniq. Ochiq: nonce'li CSP (`'unsafe-inline'` siz) — dinamik render talab qiladi |
| BR-016 | Tooling bo'shliqlari: web'da `types: ["node"]`, `e2e/*.mjs` va `scripts/*.mjs` typecheck/lint qilinmaydi, `packages/*` ESLint'siz | `apps/web/tsconfig.json`, root | tasdiqlangan | client uchun Node tiplarini ajratish, `checkJs`/lint qamrovini kengaytirish |
| BR-018 | Kelajakdagi upgrade tuzog'i: react 19.4 yoki TS 6.1 peer diapazonlarini buzadi | `@react-three/fiber` (react <19.4), `eslint-config-next` (TS <6.1) | tasdiqlangan | upgrade'dan oldin peer'larni tekshirish (D-003) |

### Audit "muammo topilmadi" deb tasdiqlagan sohalar
Next.js tuzilmasi (`dynamic(ssr:false)` client komponentda, hydration mismatch yo'q) · Rapier 0.21 API `.d.ts` ga mos
(`normal1` yo'nalishi, query signaturalari, `World.free()` KCC'ni ham bo'shatadi, `refreshQueries` asosli) · collision group matritsasi ·
KCC sensorlarni e'tiborsiz qoldiradi · tez tushishda tunneling yo'q · 6 ta input listener tozalanadi, StrictMode va async create poygasi
to'g'ri · teksturalar dispose qilinadi · dispose'dan keyin runtime metodlari no-op · klaviatura (`code`, blur/visibility/lock'da tozalash,
jump faqat bosishda) · kamera (YXZ, yaw/pitch belgilari D-008 ga mos) · HUD selector'lari (10 Hz) · fixed timestep (BR-010 dan tashqari) ·
dependency peer diapazonlari (bitta three va react nusxasi) · TS strict (`any`/`@ts-ignore` yo'q).

### Audit'dan keyin topilgan

#### BR-019 — E2E smoke'da flaky tekshiruvlar (test poygasi) · tasdiqlangan · Tuzatildi (0.1.1)
- **Fayl:** `apps/web/e2e/smoke.mjs`.
- **Sabab:** pointer lock o'zgargandan keyin DOM darhol o'qilardi (`isVisible()`, `textContent()`), lekin React render'i og'ir sahnada
  (swiftshader + blur) bir necha kadr kechikadi. Eski kodda ham takrorlandi (TASK 005 dan oldin).
- **Dalil:** ~3–4 ishga tushirishdan birida "sensitivity slider updates value — 1.00" yoki "menu overlay shown after Escape" FAIL;
  log: `2.50 (first read 1.00)` — qiymat bir necha kadrdan keyin to'g'ri bo'ladi.
- **Tuzatildi:** HUD, crosshair, overlay va slider qiymati shartni kutadi (`becomesVisible`, `waitForFunction`). Keyin `next start` 5/5 va `next dev` o'tdi.

## Review — 2026-12-16 (TASK 007, 0.3.0)

**Kim:** mustaqil reviewer agent (faqat o'qish, `git diff 186f55f..HEAD`), topilmalarni asosiy sessiya kod bo'yicha qayta tekshirdi.
**Natija:** Critical — 0 · High — 0 · Medium — 0 · Low — 5 (+1 o'zim topgan). Tuzatishlar 0.3.1 da, har biriga avval qizil bo'lgan
test (mutatsiya bilan tekshirildi).

#### BR-020 — Respawn'da hitbox'lar tik turadi, tana esa hali 0.3 s yotadi · tasdiqlangan · Tuzatildi (0.3.1)
- **Fayl:** `GameRuntime.ts` (`respawnTargets`), `targetModel.ts` (`targetFallAmount`).
- **Ta'sir:** turish animatsiyasi paytida yotgan tanaga o'q o'tib ketardi, bo'sh tik joyga esa tegardi; shu oynada qayta o'ldirilsa
  tana bir kadr tik turib, yana yiqilardi.
- **Tuzatildi:** turish animatsiyasi respawn'dan oldingi `targetRiseSeconds` da (`targetRespawnIn`), respawn tick'ida tana tik.
  Test: `targetFallAmount(…, respawnIn = 0)` = 0, qisqa o'limda sakrash yo'q.

#### BR-021 — Bosh hitbox'i bo'yin yonidagi havoni headshot deb hisoblaydi · tasdiqlangan · Tuzatildi (0.3.1)
- **Fayl:** `packages/shared/src/config/targets.ts`.
- **Ta'sir:** bosh qutisi ±0.13 m eni bilan 1.46 m dan boshlanardi, bo'yin esa ±0.05 m — yelka ustida har tomonda ~8 × 6 sm havo ×4 zarar.
- **Tuzatildi:** bosh zonasi ikki quti (bo'yin + bosh). Yangi teskari test: hitbox'ning har nuqtasi o'z zonasi bo'lagidan ≤ 4.5 sm;
  eski maket bilan qizil (6.6 sm).

#### BR-022 — "Respawn step'dan oldin" tartibini hech bir test ushlamasdi · tasdiqlangan · Tuzatildi (0.3.1)
- **Fayl:** `GameRuntime.test.ts`.
- **Tuzatildi:** o'q respawn tick'ining o'zida uziladi va tegadi. Mutatsiya: `respawnTargets()` `physics.step()` dan keyin → test qizil.

#### BR-023 — 1 balldan kam yutilgan zarba zirhni kamaytirmaydi; `armorPenetration` > 1 zirhni qaytarardi · tasdiqlangan · Tuzatildi (0.3.1)
- **Fayl:** `packages/game-logic/src/combat/health.ts`.
- **Ta'sir:** hozirgi qurollarda yo'q (eng kichik himoyalangan zarba ~6 ball yutadi), kelajakdagi kichik zarar manbasida bo'lardi.
- **Tuzatildi:** yutgan zarba kamida 1 ball zirh oladi; `armorPenetration` [0, 1] ga qisiladi. Unit test.

#### BR-024 — Config qiymatlari nusxalangan · tasdiqlangan · Ochiq (Low)
- `KillFeed.tsx` qurol nomini global `WEAPONS` dan oladi (runtime'ning `options.weapons` emas) — boshqa qurol to'plamida noto'g'ri nom.
- `e2e/smoke.mjs` da 3000 ms va 5000 ms (`respawnSeconds`, `killFeedSeconds` nusxasi). `.mjs` TS config'ni import qila olmaydi (BR-008).
- **Yechim:** kill hodisasiga qurol nomi/ID → runtime config; e2e qiymatlarni debug snapshot'dan o'qisin.

#### BR-025 — Yiqilgan nishon: tik player clip qoladi, yotgan tana orqali o'q yerga iz qoldiradi · plausible (kod o'qildi) · Ochiq (Low)
- O'lik nishon stand joyida ko'rinmas tik to'siq qoldiradi; yotgan tanaga otilgan o'q tanadan o'tib ostidagi yerda iz qoldiradi.
- Mashq nishoni uchun qabul qilinadigan; o'yinchi/bot jasadlari Phase 5 da alohida model bilan.

### Ochiq (TASK 005 qoldig'i)
| ID | Severity | Nima qoladi |
|---|---|---|
| BR-003 | Medium | ≤ 0.4 m to'siqlarda autostep hitch (zinapoyalar clip ramp bilan hal qilingan) |
| BR-008 | Medium | `packages/*` oddiy Node'da yuklanmaydi — game-server'dan oldin qaror (build qadami yoki `tsx`) |
| BR-015 | Low | Nonce'li CSP (`'unsafe-inline'` siz) |
| BR-016 | Low | Tooling: web'da `types: ["node"]`, `*.mjs` va `packages/*` lint/typecheck qamrovi |
| BR-004, BR-006, BR-018 | Low | Uchinchi tomon (R3F `THREE.Clock`, ESLint 9, kelajakdagi peer diapazonlari) — kuzatiladi (2026-12-16 qayta tekshirildi: hammasi amalda) |
| BR-024, BR-025 | Low | TASK 007 review qoldig'i (yuqorida) |

## Tuzatilgan (implementatsiya davomida, 0.1.0)
`qlindi.md` Q-006 ga qarang: scene query refresh, spawn skin offset, KCC micro-stutter, trigger↔player group, HUD 10 Hz,
`react-hooks/immutability`, PCFSoftShadowMap warning, favicon 404.
