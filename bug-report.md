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

### Critical
Topilmadi.

### High

#### BR-001 — Mouse spike filtri tez burilishlarni (flick) yo'qotadi · plausible · Ochiq
- **Fayl:** `apps/web/src/game/input/InputManager.ts` (`onMouseMove`), `packages/shared/src/config/mouse.ts` (`maxDeltaPerEvent: 400`).
- **Sabab:** |movementX/Y| > 400 bo'lgan event butunlay tashlanadi (clamp emas). Brauzer mousemove'larni kadr bo'yicha birlashtiradi,
  `unadjustedMovement` esa xom count beradi. Taktik sozlamada (800 DPI, ~40 sm/360°, sens ≈ 0.23) 400 count ≈ 11.5°/event →
  60 FPS da ~690°/s dan tez burilish butunlay yo'qoladi, nishonga olish "yopishib qoladi".
- **Tasdiqlash usuli:** real sichqoncha bilan sens 0.25, 60 Hz ekranda tez flick paytida `movementX` ni loglash.
- **Yechim:** faqat `pointerlockchange` dan keyingi ~100 ms ichidagi birinchi event(lar)ni tashlash (yoki faqat
  `unadjustedMovement`siz fallback yo'lida); boshqa paytda hech qachon tashlamaslik. Unit test bilan.

### Medium

#### BR-002 — Tik qiyalikka itarilganda saqlangan tezlik noto'g'ri · tasdiqlangan · Ochiq
- **Fayl:** `packages/game-physics/src/CharacterBody.ts` (`WALL_NORMAL_Y = 0.3`), `packages/game-logic/src/movement/stepMovement.ts` (hitWall bloki).
- **Sabab:** 0.3 ≤ |normal.y| ≤ 0.7 kontakt na devor, na ship deb hisoblanadi → gorizontal tezlik tuzatilmaydi.
  Chiqib bo'lmaydigan 46°–72° qiyaliklar shu oraliqqa tushadi.
- **Dalil:** 60° qiyalikka 3 s itarilganda state tezligi **4.20 m/s**, haqiqiy siljish **0.002 m/s** (probe, 2026-12-14).
  1 m yashik yuziga urilganda muammo takrorlanmadi (tezlik to'g'ri 0).
- **Ta'sir:** HUD tezligi noto'g'ri, sakrashda "soxta" momentum, kelajakda server reconciliation farqi (velocity — `PlayerMovementState` qismi).
- **Yechim:** gorizontal applied < desired bo'lsa tezlikni `appliedDelta/dt` ga tenglash (yoki `ny < cos(maxSlopeClimbAngle)` → blocking). Regression test.

#### BR-003 — Rapier autostep har pog'onada bir necha tick "qotadi" · tasdiqlangan · Qisman hal qilindi
- **Fayl:** `packages/game-physics/src/CharacterBody.ts` (`enableAutostep`), `stepMovement.ts` (hitWall'da tezlik reset).
- **Dalil:** izolyatsiyalangan testda 0.333 m pog'onalarda ~33 "stuck" tick (6 pog'ona); runtime'da tezlik reset bilan 3 s ichida
  2 m platformaga chiqib bo'lmadi (max y = 1.635 m). Sozlamalar (maxHeight 0.45/0.5, minWidth 0.05, snap 0) yaxshilamadi.
- **Hozirgi yechim:** zinapoyalarda ko'rinmas clip ramp (D-023) — Training Yard'da silliq (runtime testi o'tadi).
- **Qolgan:** ≤ 0.4 m to'siqlarda (bordyur) hitch saqlanadi. Yechim varianti: custom step-up yoki pog'onada tezlikni saqlash.

#### BR-005 — Ship ostida turishga ruxsat beriladi, lekin keyin harakat qotadi · tasdiqlangan · Ochiq
- **Fayl:** `packages/game-physics/src/CharacterBody.ts` (`canStand`).
- **Sabab:** tekshiruv capsule'i radiusi `skinWidth` ga kichraytirilgan → uchi feet + 1.80 m. Haqiqiy capsule uchi feet + 1.82 m,
  KCC yana 0.02 m bo'shliq saqlaydi → kerakli balandlik 1.84 m.
- **Dalil:** ship 1.835 m → "standing", 1 s da **0.033 m** siljidi (qotdi); 1.845 m va undan baland → 4.04 m (probe).
- **Yechim:** tekshiruv shakli tepada feet + skin + standingHeight + skin gacha yetishi kerak (pastki qismi yerdan yuqori qolgan holda). Testlar: 1.81, 1.83, 1.85 m.

#### BR-007 — Ctrl+W (cho'kib oldinga) tabni yopadi — xavfsizlik to'ri yo'q · tasdiqlangan (brauzer cheklovi) · Ochiq
- **Fayl:** `apps/web/src/components/game/GameShell.tsx`. D-010 bu xavfni qabul qilgan (C tugmasi, fullscreen + Keyboard Lock).
- **Yechim:** o'yin boshlangandan keyin `beforeunload` handler (`preventDefault`) — Chrome "Saytdan chiqasizmi?" so'raydi. D-010 ni to'ldiradi.

#### BR-008 — `packages/*` oddiy Node'da yuklanmaydi (server qayta foydalanishiga to'siq) · tasdiqlangan · Ochiq
- **Fayl:** har package `package.json` → `exports: ./src/index.ts`; manbada papka/kengaytmasiz importlar.
- **Dalil:** `node -e "import('@tactical/shared')"` → `ERR_UNSUPPORTED_DIR_IMPORT`; `@tactical/game-physics` → `ERR_MODULE_NOT_FOUND`.
- **Yechim (qaror kerak, Phase 6 dan oldin):** (a) build qadami (tsc/tsup → `dist`, `types`/`import` export shartlari) yoki
  (b) server `tsx`/bundler orqali ishlaydi va bu hujjatlashtiriladi. Ikkalasida ham Node import smoke test.

#### BR-017 — Sakrash balandligi config'dan ~5% yuqori · tasdiqlangan · Ochiq
- **Fayl:** `packages/game-logic/src/movement/stepMovement.ts` (jump tick).
- **Sabab:** diskret integratsiya: sakrash tick'ida gravity qo'llanmaydi → apex ≈ h + v₀·dt/2 = 1.05 + 0.05 m.
- **Dalil:** e2e apex **1.101 m** (config 1.05); unit test ±5% chegarasida zo'rg'a o'tadi.
- **Yechim:** `v₀ = sqrt(2gh) − g·dt/2` (yoki sakrash tick'ida ham gravity) va testni ±2% ga qattiqlashtirish.
- **Severity izohi:** Medium — keyinchalik yashik/devor balandliklari shu qiymatga qarab loyihalanadi.

### Low

| ID | Muammo | Fayl | Tasdiq | Yechim |
|---|---|---|---|---|
| BR-004 | `THREE.Clock` deprecation warning (×2–3) | `@react-three/fiber@9.8.2` ichida `new THREE.Clock()`; three r183+ | tasdiqlangan, uchinchi tomon | R3F yangilanishini kutish; e2e `KNOWN_WARNINGS` da hujjatlangan |
| BR-006 | `eslint@9.39.5` "no longer supported" ogohlantirishi | `apps/web/package.json` | tasdiqlangan | eslint-config-next plaginlari ESLint 10 ni qo'llaganda yangilash |
| BR-009 | Boundary check relative importlarni tekshirmaydi | `scripts/check-boundaries.mjs:90` | tasdiqlangan | relative yo'lni resolve qilib, maqsad papkani tekshirish |
| BR-010 | `respawn()` `FixedTimestep.advance()` ichida → accumulator −step | `GameRuntime.ts` (`tick`/`respawn`), `FixedTimestep.ts` | tasdiqlangan: alpha = −1, keyingi kadr 0 tick | respawn'ni advance'dan keyin bajarish yoki accumulator ≥ 0 clamp |
| BR-011 | Pauza/davom etishda butun 3D sahna qayta render | `GameShell.tsx` → `GameCanvas` | kod o'qildi | `memo(GameCanvas)` |
| BR-012 | WebGL xatosi o'yinning o'z xato overlay'iga tushmaydi | `/play` da error boundary yo'q | kod o'qildi | `app/play/error.tsx` yoki canvas atrofida boundary → GameShell `error` |
| BR-013 | Pointer lock rad etilganini faqat Promise orqali aniqlash | `InputManager.requestPointerLock` | plausible | `pointerlockerror` ni ham tinglash |
| BR-014 | Statik sahnada shadow map har kadr qayta chiziladi; overlay ostida ham to'liq render | `GameCanvas`, `Lighting` | kod o'qildi | `shadowMap.autoUpdate = false` + map yuklangach bir marta `needsUpdate`; pauzada `frameloop` sekinlashtirish |
| BR-015 | CSP va HSTS yo'q; `?debug` istalgan qiymat bilan yoqiladi | `next.config.ts`, `GameShell.tsx` | tasdiqlangan | CSP (`'wasm-unsafe-eval'` kerak), HSTS (prod), `?debug=1` aniq qiymat; hook faqat o'qish — xavf past |
| BR-016 | Tooling bo'shliqlari: web'da `types: ["node"]`, `e2e/*.mjs` va `scripts/*.mjs` typecheck/lint qilinmaydi, `packages/*` ESLint'siz | `apps/web/tsconfig.json`, root | tasdiqlangan | client uchun Node tiplarini ajratish, `checkJs`/lint qamrovini kengaytirish |
| BR-018 | Kelajakdagi upgrade tuzog'i: react 19.4 yoki TS 6.1 peer diapazonlarini buzadi | `@react-three/fiber` (react <19.4), `eslint-config-next` (TS <6.1) | tasdiqlangan | upgrade'dan oldin peer'larni tekshirish (D-003) |

### Audit "muammo topilmadi" deb tasdiqlagan sohalar
Next.js tuzilmasi (`dynamic(ssr:false)` client komponentda, hydration mismatch yo'q) · Rapier 0.21 API `.d.ts` ga mos
(`normal1` yo'nalishi, query signaturalari, `World.free()` KCC'ni ham bo'shatadi, `refreshQueries` asosli) · collision group matritsasi ·
KCC sensorlarni e'tiborsiz qoldiradi · tez tushishda tunneling yo'q · 6 ta input listener tozalanadi, StrictMode va async create poygasi
to'g'ri · teksturalar dispose qilinadi · dispose'dan keyin runtime metodlari no-op · klaviatura (`code`, blur/visibility/lock'da tozalash,
jump faqat bosishda) · kamera (YXZ, yaw/pitch belgilari D-008 ga mos) · HUD selector'lari (10 Hz) · fixed timestep (BR-010 dan tashqari) ·
dependency peer diapazonlari (bitta three va react nusxasi) · TS strict (`any`/`@ts-ignore` yo'q).

## Tuzatilgan (implementatsiya davomida, 0.1.0)
`qlindi.md` Q-006 ga qarang: scene query refresh, spawn skin offset, KCC micro-stutter, trigger↔player group, HUD 10 Hz,
`react-hooks/immutability`, PCFSoftShadowMap warning, favicon 404.
