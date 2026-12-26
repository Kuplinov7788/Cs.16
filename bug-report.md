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

#### BR-003 — Rapier autostep har pog'onada bir necha tick "qotadi" · tasdiqlangan · Tuzatildi (0.3.2)
- **Fayl:** `packages/game-physics/src/CharacterBody.ts` (`enableAutostep`), `stepMovement.ts` (hitWall'da tezlik reset).
- **Dalil:** izolyatsiyalangan testda 0.333 m pog'onalarda ~33 "stuck" tick (6 pog'ona); runtime'da tezlik reset bilan 3 s ichida
  2 m platformaga chiqib bo'lmadi (max y = 1.635 m). Sozlamalar (maxHeight 0.45/0.5, minWidth 0.05, snap 0) yaxshilamadi.
- **Hozirgi yechim:** zinapoyalarda ko'rinmas clip ramp (D-023) — Training Yard'da silliq (runtime testi o'tadi).
- **Qolgan:** ≤ 0.4 m to'siqlarda (bordyur) hitch saqlanadi. Yechim varianti: custom step-up yoki pog'onada tezlikni saqlash.
- **Ildiz sabab (0.3.2, probe bilan):** Rapier autostep o'zi ishlaydi — xom KCC o'zgarmas 4.2 m/s bilan 0.2–0.4 m bordyurga 1 tick'da
  chiqadi, lekin tick'dagi siljish kichik bo'lsa sekin (0.5 m/s → 31 tick). Kapsulaning yumaloq tagi qirraga qiya normal bilan
  tegadi (y 0.2–0.9) → `CharacterBody` uni devor deydi → `stepMovement` (BR-002) tezlikni `appliedDelta/dt` ≈ 0.15 m/s ga tushiradi
  → KCC sekin rejimga tushadi va halqa takrorlanadi. Tajriba: ko'tarilayotgan tick'da tezlik kesilmasa 24/41/73 → 1/1/3 tick.
- **Tuzatildi:** `CharacterBody.stepAhead()` — yerda turib "devor"ga tegilganda autostep tekshiruvlari takrorlanadi (yuqoriga
  `autostepMaxHeight`, oldinga `autostepMinWidth`, pastga; qo'nish nuqtasi ortidagi yuza ray bilan: yassi va oyoqdan
  ≤ `autostepMaxHeight`) → pog'ona devor emas, tezlik saqlanadi. Natija (qotgan tick'lar): 0.2 m 4→0, 0.3 m 24→1, 0.35 m 41→1,
  0.38 m chiqmasdi→3, 0.4 m chiqmasdi→5; 0.48 m to'siq va 60° qiyalikda tezlik hali 0 ga tushadi (BR-002 saqlanadi).
  Test: `movementPhysics.test.ts` (6 balandlik + chegaradan baland to'siq); mutatsiya: probe olib tashlansa 0.25 m → 13 tick (qizil),
  balandlik chegarasi olib tashlansa 0.48 m da tezlik 4.2 (qizil). Training Yard zinapoyalaridagi clip ramp (D-023) qoladi (silliqroq).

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

#### BR-008 — `packages/*` oddiy Node'da yuklanmaydi (server qayta foydalanishiga to'siq) · tasdiqlangan · Tuzatildi (0.3.2, D-031)
- **Fayl:** har package `package.json` → `exports: ./src/index.ts`; manbada papka/kengaytmasiz importlar.
- **Dalil:** `node -e "import('@tactical/shared')"` → `ERR_UNSUPPORTED_DIR_IMPORT`; `@tactical/game-physics` → `ERR_MODULE_NOT_FOUND`.
- **Tuzatildi (D-031):** Node native type stripping; relative importlar `.ts` bilan (79 ta, avtomatik), parameter properties
  oddiy maydonlarga, `erasableSyntaxOnly`. Himoya: `check:boundaries` (`.ts` siz import → xato, mutatsiya bilan tekshirildi) va
  `npm run check:node` (oddiy Node: import + Rapier bilan 1 s yurish + o'q + zarar). Uchala package yuklanadi (48/26/9 export).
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
| BR-015 | CSP va HSTS yo'q; `?debug` istalgan qiymat bilan yoqiladi | `next.config.ts`, `GameShell.tsx` | tasdiqlangan · **Tuzatildi (0.1.1 + 0.3.2)** | 0.1.1: CSP (nonce'siz), HSTS, `?debug=1` aniq. 0.3.2 (D-032): nonce'li CSP `proxy.ts` da, skriptlarda `'unsafe-inline'` yo'q, sahifalar dinamik. SRI (hash) sinab ko'rildi: App Router sahifasida 6 ta inline skript integrity'siz qoladi → yetarli emas. E2E: 12/12 skriptda nonce, keyingi so'rovda yangi nonce; mutatsiya (statik layout) → 0/16, o'yin yuklanmaydi → qizil |
| BR-016 | Tooling bo'shliqlari: web'da `types: ["node"]`, `e2e/*.mjs` va `scripts/*.mjs` typecheck/lint qilinmaydi, `packages/*` ESLint'siz | `apps/web/tsconfig.json`, root | tasdiqlangan · **Tuzatildi (0.3.2)** | `tsconfig.scripts.json` (`checkJs`, strict emas: nom/shakl xatolari; birinchi ishga tushirishdayoq `state.feet` xatosini ushladi), root `eslint.config.mjs` (packages — typescript-eslint, `*.mjs` — node+browser), `npm run lint`/`typecheck` ikkalasini ham ishga tushiradi. Node tiplari: Next'ning `global.d.ts` o'zi `/// <reference types="node" />` qiladi (tekshirildi), shuning uchun ajratish samarasiz — o'rniga brauzer kodida Node modullari boundary qoidasida taqiqlangan (`node:`, `fs`, `path`, `os`, `crypto`, …) |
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

#### BR-024 — Config qiymatlari nusxalangan · tasdiqlangan · Tuzatildi (0.3.2)
- `KillFeed.tsx` qurol nomini global `WEAPONS` dan oladi (runtime'ning `options.weapons` emas) — boshqa qurol to'plamida noto'g'ri nom.
- `e2e/smoke.mjs` da 3000 ms va 5000 ms (`respawnSeconds`, `killFeedSeconds` nusxasi). `.mjs` TS config'ni import qila olmaydi (BR-008).
- **Tuzatildi:** `KillEvent.weaponName` runtime'ning o'z qurol to'plamidan (test: boshqa nomli to'plam → kill feed'da shu nom);
  `?debug=1` hook'ida `config()` (loadout, tezliklar, ko'z balandligi, pitch chegarasi, respawn, kill feed) — e2e nusxa saqlamaydi.

#### BR-025 — Yiqilgan nishon: tik player clip qoladi, yotgan tana orqali o'q yerga iz qoldiradi · plausible (kod o'qildi) · Qabul qilindi
- O'lik nishon stand joyida ko'rinmas tik to'siq qoldiradi; yotgan tanaga otilgan o'q tanadan o'tib ostidagi yerda iz qoldiradi.
- **Qabul qilindi (sabab):** stand plitasi joyida qoladi va clip uning izini qoplaydi; clip'ni o'chirib-yoqish respawn paytida
  o'yinchini clip ichida qoldirishi mumkin (KCC penetratsiyadan yaxshi chiqmaydi). O'q jasaddan o'tishi — janr standarti.
  O'yinchi/bot jasadlari Phase 5 da alohida model bilan.

#### BR-026 — 0.43–0.47 m to'siqqa yurganda kapsula oldinga-orqaga tebranadi · tasdiqlangan · Ochiq (Low, avvaldan bor)
- Autostep chegarasidan biroz baland qirrada kapsulaning yumaloq tagi qisman chiqib, KCC uni orqaga itaradi (probe: tezlik 0 ↔ 2 m/s).
  0.3.1 da ham bor (HEAD bilan solishtirildi), BR-003 tuzatishi keltirib chiqarmagan.
- **Yechim:** xarita qoidasi — pog'ona ≤ 0.4 m, sakrab o'tiladigan to'siq ≥ 0.5 m (`architecture.md` §6); kerak bo'lsa xarita validatori.
- **0.9.0 (D-038):** qoida xarita validatorida — 0.4–0.5 m qirrali quti test va `check:node` da xato (`DEFAULT_MAP_RULES`).
  Fizik tebranish o'zi qoladi (Low), lekin yangi xaritaga bunday to'siq kirmaydi.

#### BR-027 — Esc paneli ekrandan baland bo'lsa "O'ynash" tugmasiga yetib bo'lmaydi · tasdiqlangan · Tuzatildi (0.7.0)
- **Qayta hosil qilish:** 1280×720, boshqaruv ro'yxatiga 2 qator (5, G) qo'shilgach `/play` — e2e: `locator.click: … element is
  outside of the viewport`; skrinshot `02-play-overlay`: sarlavha va tugma ekran ustida, panel aylantirilmaydi.
- **Sabab:** tashqi konteyner `flex items-center justify-center overflow-y-auto` — kontent balandroq bo'lsa ikki tomonga teng
  toshadi, yuqoriga toshgan qismga scroll yetmaydi. Avvaldan bor edi; panel 720 px'ga zo'rg'a sig'ib turgani uchun ko'rinmagan.
- **Tuzatildi:** markazlash bolaning `m-auto` cheklari bilan (joy bo'lsa markazda, bo'lmasa yuqoridan va aylantiriladi).
  Himoya: e2e (720p) tugmani bosadi; skrinshot ko'rildi.

## TASK 016 davomida topilgan (2026-12-18, 0.12.0)

#### BR-028 — E2E: Sohil yo'lida o'yinchi A saytining ichki qismidan sirpanib chiqadi · tasdiqlangan · Tuzatildi (0.12.0)
- **Fayl:** `apps/web/e2e/smoke.mjs` (Sohil bo'limi, `walkTo`).
- **Qayta hosil qilish:** `next start` da 5 ishga tushirishdan 2 tasida "Sohil: walked … onto site A" FAIL — o'yinchi z −19.35/−19.43
  da (sayt −29…−19, tekshiruv ichki 0.8 m chegarani talab qiladi), HUD "A saytidasiz", bomba keyin A ga qo'yiladi.
- **Sabab (log bilan):** sprintda haydovchi har iteratsiyada (`aimAtPoint` 3 × 120 ms gacha) 2–3 m yuradi va 0.8 m radiusli nuqtadan
  o'tib ketadi, keyin qaytib (janubga, tezlik z +5.07, yaw ≈ −π) "yetdi" deydi; oxirgi bo'lak darhol tugaydi va qo'yib yuborilgan
  o'yinchi janubga sirpanib ichki qismdan chiqadi. Avvaldan bor poyga; ovoz qo'shilgach sahifa biroz og'irlashib, tez-tez ko'rindi.
  O'yin xatosi emas.
- **Tuzatildi:** oxirgi yaqinlashish o'yinchi to'xtagan holda ichida bo'lguncha (3 urinish, keyingilari sprintsiz). Keyin `next start`
  133/133 ×2, `next dev` 133/133.

## 2026-12-22 tekshiruvi (S-011)

#### BR-029 — `npm run test:hooks` Node 24 da yiqiladi · tasdiqlangan · Tuzatildi (S-011)
- **Fayl:** root `package.json` (`node --test scripts/hooks/`).
- **Dalil:** Node 24.20 da `Cannot find module '…/scripts/hooks'` → `verify` exit 1; `engines.node` ≥ 22.18 bo'lgani uchun bu xato.
  Node 26 papka argumentini qabul qilgan, shuning uchun avval ko'rinmagan.
- **Tuzatildi:** `node --test scripts/hooks/*.test.mjs` → 11/11, `verify` yashil.

#### BR-030 — Mashq rejimida bombasiz saytlar yerga chizilardi · tasdiqlangan (foydalanuvchi xabari, 0.12.0) · Tuzatildi (S-011)
- **Fayl:** `GameRuntime.ts` (`bombsiteMarkers`). Bomba yo'q rejimda sayt belgisi "qo'yish buzilgan" taassurotini berardi (MASTER_PROMPT §4.7).
- **Tuzatildi:** belgilar faqat bomba bo'lganda (`bombDef`); runtime testi `bombsiteMarkers` → `[]` (mashq), e2e 133/133.

## TASK 017 davomida topilgan (2026-12-26)

#### BR-031 — E2E: portlashdan keyin 2-raundni real vaqt bilan kutish · tasdiqlangan (1/4) · Tuzatildi (017.3)
- **Fayl:** `apps/web/e2e/smoke.mjs` ("round 2 gives the bomb back to the player").
- **Qayta hosil qilish:** `next start` da 4 ishga tushirishdan 1 tasida FAIL — bomba hali `exploded`; keyingi tekshiruv (portlash g'alabasi
  puli, $4550) o'tgan, ya'ni raund natijasi to'g'ri, faqat 2-raund kutish oynasiga sig'magan. Qolgan 3 tasi va `next dev` — PASS.
- **Sabab:** tekshiruv `roundEndSeconds` + 2 s real vaqt kutardi; portlashdan keyin dasturiy renderer (swiftshader) og'ir kadrlarni
  chizadi (olov shari, yiqilayotgan nishonlar soya xaritasini qayta chizadi — D-027) va fixed timestep kadrga 8 tick bilan cheklangani
  uchun o'yin vaqti real vaqtdan orqada qoladi. Avvaldan bor poyga (TASK 017 kodi bu bo'limga tegmaydi), mashina yuklanganda ko'rinadi.
  O'yin xatosi emas.
- **Tuzatildi:** kutish chegarasi `roundEndSeconds` + 10 s (faqat sekin holatda uzoqroq kutadi).

#### BR-032 — E2E: yo'l nuqtasi atrofida aylanib qolish (Sarob, Sohil yo'llari) · tasdiqlangan · Tuzatildi (017.5)
- **Fayl:** `apps/web/e2e/smoke.mjs` (`walkTo`, `aimAtPoint`).
- **Qayta hosil qilish:** `test:e2e:dev` da 3 ishga tushirishdan 1 tasida "Sarob: walked … onto site B" va "Sohil: walked … onto site A"
  (+ ularning qo'yish tekshiruvlari) FAIL — o'yinchi yo'l nuqtasidan 1.4–1.9 m narida 25 s turgan. Skrinshotdagi taymer o'yin vaqti real
  vaqtga tengligini ko'rsatdi (sekinlik emas). Probe (Sohil yo'li, e2e haydovchisi, har siklni yozib): dev 3/6, `next start` 1/3
  tiqilib qoldi — o'yinchi nuqtaning ikki tomonida (masalan (0.70, 25.54) ↔ (3.17, 26.91), nuqta (2, 26)) har 0.8 s da 2.8 m yurib
  tebranadi.
- **Sabab:** haydovchi masofani faqat sikl boshida tekshiradi; sikl (snapshot, 3 tagacha × 120 ms burilish, 80 ms) 0.8 s gacha cho'ziladi
  va sprintda 1.6 m dan (0.8 m radius diametri) ko'p yuriladi. Nuqtadan o'tib ketilgach har siklda 180° burilish kerak — burilish yana
  to'liq 3 qadam oladi, tebranish o'zini ushlab turadi. 0.11.0 dan beri o'zgarmagan haydovchi poygasi; o'yin xatosi emas. TASK 017
  uni tez-tez chiqaradimi — o'lchanmagan.
- **Tuzatildi:** `walkThrough` — nuqtadan o'tishni sahifa har kadrda tekshiradi (`waitForFunction`, `polling: 'raf'`; tebranishda ham
  o'yinchi nuqtadan ~0.2 m o'tadi), o'tilgach burilish to'xtaydi; uchala yo'l (Training Yard, Sarob, Sohil). Probe: eski haydovchi
  sikl +300 ms bilan 3/3 tiqildi, yangisi 3/3 o'tdi; tabiiy tezlikda dev 4/4, `next start` 4/4 (~12 s).

### Ochiq (TASK 005 qoldig'i)
| ID | Severity | Nima qoladi |
|---|---|---|
| BR-004, BR-006, BR-018 | Low | Uchinchi tomon (R3F `THREE.Clock`, ESLint 9, kelajakdagi peer diapazonlari) — kuzatiladi (2026-12-16 qayta tekshirildi: hammasi amalda) |
| BR-026 | Low | 0.43–0.47 m to'siqda tebranish — xarita qoidasi bilan chetlab o'tiladi; 0.9.0 dan validator ushlaydi (D-038) |

## Tuzatilgan (implementatsiya davomida, 0.1.0)
`qlindi.md` Q-006 ga qarang: scene query refresh, spawn skin offset, KCC micro-stutter, trigger↔player group, HUD 10 Hz,
`react-hooks/immutability`, PCFSoftShadowMap warning, favicon 404.
