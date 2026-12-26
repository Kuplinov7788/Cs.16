# Task list — CS Tactical FPS

> `[x]` — bajarildi **va tekshirildi** (dalil `qlindi.md` da). `[ ]` — bajarilmagan.
> `[~]` — qisman (sababi yonida yozilgan). Task ID'lar o'zgarmaydi.

## Phase 0 — Planning & Initialization

- [x] T-000.1 12 ta AI memory / loyiha hujjati yaratildi
- [x] T-000.2 Git repository (`main`) va `.gitignore`, `.editorconfig`, `.nvmrc`
- [x] T-000.3 Monorepo tuzilmasi: `apps/web`, `apps/game-server`, `packages/shared`, `packages/game-logic`, `packages/game-physics`, `docs`, `prisma`
- [x] T-000.4 Har modul mas'uliyati va import yo'nalishlari (`architecture.md` §2–3)
- [x] T-000.5 Client ↔ server protokol rejasi (`docs/protocol.md`)
- [x] T-000.6 Dependency compatibility — real o'rnatish bilan tekshirish (`architecture.md` §9)
- [x] T-000.7 `scripts/check-boundaries.mjs` — import chegaralarini avtomatik tekshirish
- [x] T-000.8 Root skriptlar: `dev`, `build`, `typecheck`, `test`, `test:e2e`, `check:boundaries`
- [x] T-000.9 CLAUDE.md qonuni hook bilan (D-036): `.claude/settings.json` + `scripts/hooks/doc-law.mjs`, `npm run test:hooks`

## Phase 1 — Core prototype

### TASK 001 — Initial 3D FPS prototype
- [x] 001.1 Next.js app (`apps/web`) + Tailwind + R3F Canvas
- [x] 001.2 3D environment: ground, devorlar, yashiklar (map data → mesh)
- [x] 001.3 Lighting + shadows (directional sun, shadow map)
- [x] 001.4 First-person kamera + spawn nuqta
- [x] 001.5 Pointer Lock (bosish → lock, Esc → pauza)
- [x] 001.6 WASD, Shift, Ctrl, Space boshqaruvi
- [x] 001.7 Basic HUD (crosshair, holat, FPS)
- [x] 001.8 Gravity, collision, ground detection, jump
- [x] 001.9 Test: `npm run dev`, brauzer, typecheck, production build

### TASK 002 — Professional FPS player controller
- [x] 002.1 Controller React UI'dan mustaqil modul (`game-logic/movement` + `GameRuntime`)
- [x] 002.2 Acceleration / deceleration, air control
- [x] 002.3 Walk / run (sprint) / crouch tezliklari config'da
- [x] 002.4 Crouch: collider va kamera balandligi silliq o'zgaradi; ship ostida turib bo'lmaydi
- [x] 002.5 Jump: coyote time + jump buffer
- [x] 002.6 Mouse sensitivity sozlamasi (UI + localStorage + Zod), invert Y
- [x] 002.7 Yaw 360° erkin, pitch ±89° bilan cheklangan
- [x] 002.8 Key binding'lar alohida config'da
- [x] 002.9 Unit testlar (movement, look)

### TASK 003 — FPS physics system (Rapier)
- [x] 003.1 `PhysicsWorld` — React'siz, Node'da ham ishlaydi
- [x] 003.2 `CharacterBody` (KCC): gravity, ground/wall/box collision, slope, autostep, snap-to-ground (autostep hitch: BR-003, zinapoyada clip ramp — D-023)
- [x] 003.3 Fixed timestep (64 Hz, accumulator, max sub-steps) + render interpolatsiya
- [x] 003.4 Collision groups (`WORLD`, `PLAYER`, `HITBOX`, `PROJECTILE`, `TRIGGER`, `DEBRIS`)
- [x] 003.5 Surface detection (material + normal)
- [x] 003.6 Reusable API: raycast (o'q), projectile (granata), sensor (bombsite)
- [x] 003.7 Safety net: `killY` dan pastga tushsa respawn
- [x] 003.8 Barcha qiymatlar config orqali
- [x] 003.9 Integration testlar (real Rapier)

### TASK 003+ — implementatsiya davomida qo'shilganlar
- [x] 003.10 Map flag'lari `collision` / `visible` (clip brush), zinapoya clip ramp (D-023)
- [x] 003.11 `PhysicsWorld.refreshQueries()` — scene query BVH yangilash (D-022)
- [x] 003.12 E2E smoke: `next start` va `next dev` rejimlari (D-026)
- [x] 003.13 ESLint (next core-web-vitals + typescript) toza

### TASK 004 — Audit (Senior Code Review)
- [x] 004.1 Audit hisoboti `bug-report.md` da (Critical 0 / High 1 / Medium 6 / Low 11) — topilmalar qayta tekshirildi (`qlindi.md` Q-008)
- [x] 004.2 Tuzatishlar — alohida tasdiqlangan task orqali: TASK 005 (2026-12-15 tasdiqlandi, asosiy qismi bajarildi)

### TASK 005 — Audit tuzatishlari (2026-12-15 tasdiqlandi; 0.3.2 da hammasi yopildi)
> Tuzatish faqat foydalanuvchi tasdig'idan keyin. Tavsiya etilgan tartib: High → Medium → Low.
- [x] 005.1 BR-001 (High) — mouse spike filtri faqat pointer lock o'zgargandan keyingi ~100 ms da; unit test — `a524015`
- [x] 005.2 BR-002 (Medium) — bloklangan harakatda tezlikni `appliedDelta/dt` ga tenglash; 60° qiyalik regression testi — `a524015`
- [x] 005.3 BR-005 (Medium) — `canStand` tekshiruv shakli to'liq balandlikda; ship 1.81 / 1.83 / 1.85 m testlari — `a524015`
- [x] 005.4 BR-017 (Medium) — sakrash `v₀ = sqrt(2gh) − g·dt/2`; apex testi ±2% — `a524015` (test ±1%)
- [x] 005.5 BR-007 (Medium) — o'yin davomida `beforeunload` (Ctrl+W xavfsizlik to'ri); D-010 ga qo'shimcha — `9c2cba1`, e2e
- [x] 005.6 BR-010 (Low) — respawn'dan keyin accumulator ≥ 0; regression test — `a524015`
- [x] 005.7 BR-009 (Low) — boundary check relative importlarni ham tekshiradi — `9c2cba1`
- [x] 005.8 BR-011 / BR-012 / BR-013 (Low) — `memo(GameCanvas)`, `/play` error boundary, `pointerlockerror` — `9c2cba1`
- [x] 005.9 BR-014 (Low) — statik shadow map (`autoUpdate = false`), pauzada render sekinlashadi — `e063a81`, D-027
- [x] 005.10 BR-015 (Low) — CSP (nonce'siz) + HSTS, `?debug=1` aniq qiymat — `5a459aa`; nonce'li CSP (`proxy.ts`, D-032) — 0.3.2
- [x] 005.13 BR-016 (Low) — `*.mjs` typecheck (checkJs), root ESLint (packages, `*.mjs`), brauzer kodida Node modullari taqiqlangan — 0.3.2
- [x] 005.11 BR-008 (Medium) — packages oddiy Node'da (native type stripping, `.ts` importlar, `check:node`), D-031 — 0.3.2
- [x] 005.12 BR-003 (Medium) — pog'ona devor deb hisoblanmaydi (`stepAhead`), bordyurda qotish 24→1 tick — 0.3.2

### Kelajakdagi movement yaxshilanishlari
- [ ] Crouch-jump: havoda cho'kkanda oyoq ko'tariladi (markaz anchor), baland yashikka chiqish
- [ ] Autostep hitch'ni yo'qotish (custom step-up yoki tezlikni saqlash) — BR-003
- [ ] Key rebinding UI (config tayyor: `DEFAULT_KEY_BINDINGS`)

## Phase 2 — Weapons & combat
> 2026-12-15: foydalanuvchi Phase 2 ni 4 taskka bo'lishni tasdiqladi (TASK 006 → 009).

### TASK 006 — Qurol tizimi asosi: config, hitscan, ammo/reload, slotlar, mashq nishonlari
- [x] 006.1 `shared`: qurol tiplari va config (zarar, otish oralig'i, magazin, zaxira, reload, deploy, narx, tezlik koeffitsiyenti,
      spread, recoil pattern); 2 ta original qurol (D-009); boshqaruv: chap tugma, R, 1–5, Q — `cab14aa`
- [x] 006.2 `game-logic`: `stepWeapons` (avtomat/yarim avtomat, otish tezligi, ammo, reload, almashtirish, deploy, spread,
      recoil, deterministik seed), `resolveShot` (masofa bo'yicha zarar), `stepMovement` ga qurol tezlik koeffitsiyenti; unit testlar — `cab14aa`
- [x] 006.3 `game-physics`: nishon hitbox'lari (`HITBOX`), `PLAYER_CLIP` layer (o'yinchini to'sadi, o'qni o'tkazadi), `castBullet`; testlar — `7226acb`
- [x] 006.4 Xarita: mashq nishonlari (`targets`), validatsiya — `7226acb`
- [x] 006.5 Runtime + input: otish tick'da, hit/impact hodisalari, HUD/debug snapshot, kamera recoil; sichqoncha tugmalari; testlar — `4681eae`
- [x] 006.6 Render + UI: nishon modellari (hit flash), o'q izlari, ammo paneli, hit marker, boshqaruv ro'yxati — `4681eae`
- [x] 006.7 E2E: otish, ammo, reload, almashtirish, nishonga tegish, devordagi iz (`4681eae`); hujjatlar, 0.2.0

### TASK 007 — Hitbox zonalari, HP/armor zarar modeli, nishon o'limi/respawn, kill feed
> Qaror: D-029. O'yinchi o'limi + spectator kamera — o'yinchiga zarar beradigan manba (bot'lar, Phase 5) bilan.
- [x] 007.1 `shared`: `HitZone` (bosh/ko'krak/qorin/oyoq), `CombatConfig` (zona multiplikatorlari, zirh qamrovi, zirh narxi),
      qurol `armorPenetration`, nishon zonalari maketi + respawn vaqti, `TargetSpawn.armor/helmet`; validatorlar va testlar — `a8a240e`
- [x] 007.2 `game-logic`: `HealthState`, `applyDamage` (zona × zirh/dubulg'a, o'lim), `resolveShot` zona multiplikatori va
      `ignoreTargetId`; xarita validatsiyasi (zirh); unit testlar — `a8a240e`
- [x] 007.3 `game-physics`: zonali hitbox (`zone` natijada), `setEnabled`, `castBullet` o'chirilgan hitbox va o'q egasini
      o'tkazib yuboradi (darhol, step kutmasdan); real Rapier testlari — `a8a240e`
- [x] 007.4 Runtime: nishonlar HP/zirh bilan, zonali hitbox'lar, o'lim (hitbox o'chadi), respawn taymeri, kill hodisasi,
      HUD/debug snapshot; integratsiya testlari — `a8a240e`
- [x] 007.5 Render + UI: nishon maketi zonalar bo'yicha (zirh/dubulg'a variantlari), yiqilish/turish animatsiyasi (soya shu
      paytda yangilanadi), HUD: zona va nishon HP/zirh, kill feed, hit marker turlari; maket testi — `2a5bd36`
- [x] 007.6 E2E (boshga tegish, zirh, o'ldirish, kill feed, respawn) — `2a5bd36`; hujjatlar, 0.3.0
- [x] 007.7 Mustaqil review tuzatishlari BR-020–BR-023 (respawn'dan oldin turish, bo'yin qutisi, tick tartibi testi, zirh minimal
      1 ball) — 0.3.1
- [x] 007.8 BR-024 — kill feed qurol nomi runtime config'idan, e2e qiymatlarni o'yindan o'qiydi (`config()` debug hook) — 0.3.2;
      BR-025 qabul qilindi (sabab `bug-report.md` da)

### TASK 008 — Snayper prizmasi, pichoq, birinchi shaxsdagi qurol modeli
> ✅ 0.4.0 (2026-12-16). Qaror: D-030. Nomlar original (D-009): **Burgut SR-1** (snayper, slot 1), **Tig'** (pichoq, slot 3).
- [x] 008.1 `shared`: qurol turi o'q otuvchi / sovuq qurol (union), prizma config (FOV darajalari, prizmasiz aniqlik jarimasi,
      prizmada yurish tezligi), pichoq zarbalari (yengil/og'ir: zarar, masofa, oraliq), 2 ta yangi qurol, `attack2` (o'ng tugma),
      render config: asosiy FOV; validatorlar va testlar
- [x] 008.2 `game-logic`: `stepWeapons` — o'ng tugma prizma darajalarini aylantiradi (reload/almashtirish/otish bekor qiladi,
      bolt'dan keyin qaytadi), pichoq zarbalari (o'q emas, qisqa nur, zona multiplikatorisiz), prizma FOV va sezgirlik; unit testlar
- [x] 008.3 Input + runtime: o'ng tugma (kontekst menyusiz), prizmada sezgirlik va FOV kamera pozasida, pichoqda o'q izi yo'q,
      mashq uchun asosiy qurol tanlash (AR-7 / SR-1), viewmodel holati API; integratsiya testlari
- [x] 008.4 Render + UI: FOV (silliq zoom), prizma overlay, birinchi shaxs qurol modeli (alohida sahna, devorga kirmaydi):
      deploy, reload, recoil, yurishda tebranish, pichoq silkinishi, o'q chaqnashi; pauza menyusida asosiy qurol; boshqaruv ro'yxati
- [x] 008.5 E2E (prizma, snayper zarbasi, pichoq, qurol tanlash, skrinshotlar), hujjatlar, 0.4.0 — 218 test, e2e 64/64 ikkala rejimda

### TASK 009 — Granatalar: portlovchi, ko'r qiluvchi, tutun
> ✅ 0.5.0 (2026-12-16). Qaror: D-033. Nomlar original (D-009): **Guldurak HE** (portlovchi), **Chaqin FB** (ko'r qiluvchi), **Tuman SG** (tutun) — slot 4.
- [x] 009.1 `shared`: qurol union'iga `grenade` turi (effekt, otish/yumshoq otish tezligi, fitil, radius, zarar, ko'r qilish,
      tutun hajmi/davomiyligi, ko'tarish soni), mashq loadout'iga granatalar; validator va testlar
- [x] 009.2 `game-logic`: `stepWeapons` — chekani tortish (tugma bosilganda), qo'yib yuborganda otish (chap — kuchli, o'ng — yumshoq,
      ikkalasi — o'rta), granata soni, 4 qayta bosilsa turini almashtirish, tugasa oldingi qurolga o'tish; sof funksiyalar: portlash
      zarari (masofa), ko'r qilish (masofa + qarash burchagi); unit testlar
- [x] 009.3 `game-physics` + runtime: `lineOfSight`; granata snaryadi (CCD, ko'zdan biroz oldinda, o'yinchi tezligi qo'shiladi), fitil
      / to'xtaganda portlash, HE — devor to'smagan nishonlarga zarar (zirh bilan), flash — o'yinchini ko'r qiladi, smoke — hajm;
      mashqda portlagan granata qaytariladi; integratsiya testlari
- [x] 009.4 Render + UI: uchayotgan granata, portlash effekti, tutun bulutlari, oq ekran (flash), qo'ldagi granata modeli va otish
      animatsiyasi, HUD'da granata soni, boshqaruv ro'yxati
- [x] 009.5 E2E (otish, portlash, ko'r bo'lish, tutun, skrinshotlar), hujjatlar, 0.5.0 — 240 test, e2e 69/69 ikkala rejimda

### Phase 2 — funksiyalar ro'yxati
- [x] Qurol config tizimi (damage, fire rate, spread, recoil, magazine, price, speed modifier) — TASK 006
- [x] Hitscan otish (`PhysicsWorld.castBullet`, `WORLD | HITBOX`) — TASK 006
- [x] Recoil pattern + spread (harakat/crouch/havo ta'siri) — TASK 006
- [x] Reload, ammo, qurol almashtirish (slot 1–5, Q — oldingi qurol) — TASK 006
- [x] Pichoq (melee) — TASK 008
- [x] Sniper scope (zoom darajalari, sensitivity multiplier, scope overlay) — TASK 008; first-person qurol modeli — TASK 008
- [x] Hitbox'lar (bosh/ko'krak/qorin/oyoq) va zarar multiplikatorlari — TASK 007
- [x] HP (100) va armor (kevlar, dubulg'a) zarar modeli — TASK 007
- [~] O'lim, spectator kamera — nishonlar o'ladi va qayta turadi (TASK 007); o'yinchi o'limi + spectator kamera — bot'lar bilan (Phase 5)
- [ ] Harakatlanuvchi hitbox'lar (o'yinchi/bot: har tick poza, cho'kish) — Phase 5
- [x] Granatalar: HE (zarar radiusi), flash (ko'rish chizig'i), smoke (hajm, ko'rinishni to'sish) — TASK 009
- [x] Granata otish fizikasi (`createProjectile`, sakrash, to'xtash) — TASK 009
- [x] Kill feed (UI, hodisa navbati) — TASK 007
- [x] First-person qurol modeli/animatsiyasi (original low-poly) — TASK 008 (granata — TASK 009)

## Phase 3 — Round & game rules
> 2026-12-16: Phase 3 bo'linishi — foydalanuvchi taklifga "davom et" dedi (S-006): TASK 010 raundlar (raqib — mashq nishonlari),
> TASK 011 bomba, TASK 012 pul iqtisodi + xarid + scoreboard. D-017 (15 raund) — default, tasdiq hali yo'q.

### TASK 010 — Jamoalar, raund holat mashinasi, g'alaba shartlari (nishonlarga qarshi)
> ✅ 0.6.0 (2026-12-16). Qaror: D-034. `/play?mode=rounds`, bosh menyuda "Raundlar".
- [x] 010.1 `shared`: `Team` (`attack` / `defense`), `MatchRulesConfig` (muzlatish, raund, raund oxiri vaqtlari, 15 raund, 8 g'alaba,
      7-raunddan keyin tomon almashishi; nishonlarga qarshi — almashmaydi), validator va testlar
- [x] 010.2 `game-logic`: `stepMatch` (sof, tick bilan): freeze → live → roundEnd → … → matchEnd; eliminatsiya, vaqt tugasa —
      himoyachilar; hisob guruhda qoladi (tomon almashganda ham); durang; unit testlar
- [x] 010.3 Runtime: `mode: 'rounds'` — muzlatishda harakat va otish yo'q (qarash bor), nishonlar raund oxirigacha yotadi, yangi raundda
      hamma joyiga (o'yinchi spawn'da, qurol va granatalar yangi), granata qaytarilmaydi, `restartMatch`, HUD/debug; integratsiya testlari
- [x] 010.4 UI: hisob, raund raqami, taymer, raund/match natijasi yozuvi; bosh menyuda "Raundlar"; pauza menyusida "Qaytadan
      boshlash"; match o'yinchi birinchi marta kirganda boshlanadi
- [x] 010.5 E2E (muzlatish, sichqoncha bilan uchta boshga o'q, raund g'alabasi, 2-raund, qaytadan boshlash), hujjatlar, 0.6.0 —
      257 test, e2e 79/79 ikkala rejimda

### TASK 011 — Bomba
> ✅ 0.7.0 (2026-12-16). Qaror: D-035. "Raundlar" rejimida o'yinchi bombani A saytiga qo'yadi.
- [x] 011.1 `shared`: bomba buyumi Zilzila Z-1 (slot 5; qo'yish 3 s, defuse 10 / kit bilan 5 s, portlash 500 / 18 m, olish radiusi
      va kechikish), `Bombsite` xarita turi, `MatchRulesConfig.bombSeconds` (40 s), "tashlash" tugmasi (G); validatorlar va testlar
- [x] 011.2 `game-logic`: sof bomba holati (tashish, qo'yish — saytda, yerda, tugma bosib turilsa; tashlash, olish — kechikish bilan;
      defuse — to'xtatilsa qaytadan, kit), `stepMatch` da `planted` faza, `detonation` / `defuse` sabablari; `removeWeapon` /
      `giveWeapon`; Training Yard'da A sayti; testlar
- [x] 011.3 Runtime: o'yinchi (hujumchi) raund boshida bombani oladi; qo'yayotganda joyida turadi; G bilan tashlash, ustidan yurib
      olish; portlash nishonlarni yiqitadi va raund hujumchilarga; yangi raundda bomba qaytadi; HUD/debug/viewmodel; integratsiya testlari
- [x] 011.4 Ko'rinish: yerda sayt chizig'i va harf, yerdagi bomba modeli (miltillovchi chiroq), katta portlash (ichidan ham ko'rinadi),
      tabloda bomba soati, "Bomba qo'yildi", qo'yish chizig'i, sayt maslahati, qo'ldagi qo'yish animatsiyasi; boshqaruv ro'yxati
- [x] 011.5 E2E (spawn'dan A saytiga yurish, tashlash va olish, qo'yish, portlash, 2-raundda bomba qaytadi), BR-027, hujjatlar,
      0.7.0 — 289 test, e2e 92/92 ikkala rejimda
- Defuse runtime'ga ulanmagan: nishonlarga qarshi o'yinchi faqat hujumchi; himoyachilar (bot'lar) — Phase 5, defuse kit — TASK 012.

### TASK 012 — Pul iqtisodi, xarid, scoreboard
> ✅ 0.8.0 (2026-12-16). Qaror: D-037. "Raundlar" rejimi to'pponcha + pichoq bilan boshlanadi, qolgani pulga.
- [x] 012.1 `shared`: `EconomyConfig` (boshlang'ich/maksimal pul, kill mukofoti qurol turiga qarab, raund g'alabasi sababiga qarab,
      mag'lubiyat + ketma-ket bonus, plant mukofoti va bonusi, zirh/dubulg'a/kit narxi), `BUY_MENU`, `MatchRulesConfig.buyTimeSeconds`,
      `BuyZone` xarita turi, raund boshlang'ich loadout'i, `buyMenu` (B) va `scoreboard` (Tab) tugmalari; validatorlar va testlar
- [x] 012.2 `game-logic`: sof hamyon (kill, raund natijasi, ketma-ket mag'lubiyat, plant), xarid qoidasi (buy zone, buy time, pul,
      bor/to'la, jamoa), `equipWeapon` (almashtirish + qo'lga olish), `restockWeapons` (raund boshi: o'q to'la, granata qolgani);
      Training Yard'da hujumchilar buy zone'i; testlar
- [x] 012.3 Runtime: pul va mag'lubiyat seriyasi, raunddan raundga qurollar, xarid menyusi holati (B; ochiq paytda 1–5 — xarid),
      qayta boshlash/tomon almashishida boshlang'ich pul; HUD (pul, xarid vaqti, menyu, scoreboard), debug; integratsiya testlari
- [x] 012.4 UI: pul paneli ("+N", xarid vaqti), xarid menyusi (narx, rad sababi), scoreboard (Tab; banner uning ostida yashirinadi),
      boshqaruv ro'yxati; raundlarda mashq qurol tanlovi yashiriladi — `c9b6c4f`
- [x] 012.5 E2E (pistol raundi, pul, xarid, "bor", scoreboard, qurol 3-raundda, restart puli, plant/portlash puli, skrinshotlar),
      hujjatlar, 0.8.0 — 318 test, e2e 106/106 ikkala rejimda

### Phase 3 — funksiyalar ro'yxati
- [x] Jamoalar: Hujumchilar (`attack`) / Himoyachilar (`defense`) (D-009) — TASK 010
- [ ] 5v5 slotlar, bot bilan to'ldirish
- [x] Raund state machine: freeze time → buy time → live → bomb planted → round end → match end — TASK 010, 011, 012 (buy time —
      muzlatish + jonli raundning birinchi 20 s)
- [x] Bomba: tashish, tushirish, olish, faqat bombsite'da qo'yish, plant vaqti — TASK 011 (sayt — sof AABB, sensor emas, D-035)
- [~] Defuse: vaqt, defuse kit bilan tezroq, to'xtatilsa qaytadan — TASK 011: mantiq va testlar; o'yinda — bot'lar bilan (Phase 5)
- [x] G'alaba shartlari (eliminatsiya, portlash, zararsizlantirish, vaqt tugashi) — TASK 010, 011 (zararsizlantirish — mantiqda)
- [~] Match formati: 15 raund (D-017 tasdiqlash), tomon almashishi — TASK 010: config (default), mantiq va testlar; nishonlarga qarshi
      tomon almashmaydi (D-034). D-017 tasdig'i ochiq
- [x] Pul iqtisodi: boshlang'ich pul, kill mukofoti, raund g'alaba/mag'lubiyat bonusi, ketma-ket mag'lubiyat bonusi, plant bonusi, maksimum — TASK 012
- [x] Buy menu (UI), buy zone (sof AABB, sensor emas — D-037), buy time — TASK 012 (zirh/kit menyuda yo'q: zarar manbai — Phase 5)
- [x] Scoreboard — TASK 012

## Phase 4 — Maps
> 2026-12-17: Phase 4 bo'linishi — foydalanuvchi "davom et ishni barcha codelarni oqib chiqgan xolda" dedi (S-007), `next-session.md`
> dagi taklif qabul qilindi deb talqin qilindi (S-002, S-006 dagidek): TASK 013 format + tanlash, TASK 014 Map 1, TASK 015 Map 2 +
> performance. Bot'lar (Phase 5) — keyin. S-009: foydalanuvchi navbatni belgiladi — 015 → **016 ovoz** → **017 barcha qurollar**, keyin Phase 5.

### TASK 013 — Xarita formati kengaytmasi va xarita tanlash
> ✅ 0.9.0 (2026-12-17). Qaror: D-038. Bosh menyuda xarita tanlanadi, `/play?map=<id>`; Training Yard'da ikkala tomon va B sayti.
- [x] 013.1 `shared`: `SpawnPoint.team` (ixtiyoriy; jamoasiz spawn — ikkala tomonniki), `MapRulesConfig` (pog'ona va sakrab
      o'tiladigan to'siq orasidagi bo'shliq — BR-026, spawn'lar orasidagi masofa, tegish chegarasi), validator va testlar — `80bf88c`
- [x] 013.2 `game-logic`: `spawnsFor`, `supportsRounds`, `DEFAULT_MAP_ID`; validator: saytli xaritada har spawn jamoali, har jamoaga
      spawn va buy zone, spawn o'z buy zone'ida, spawn saytda emas, saytlar va turli jamoa zonalari kesishmaydi, spawn'lar orasidagi
      masofa, 0.4–0.5 m to'siq (BR-026); Training Yard: himoyachilar spawn'lari va buy zone'i, B sayti (sharqiy platformada); testlar
      — `80bf88c`
- [x] 013.3 Runtime: o'yinchi o'z jamoasining spawn'ida (tomon almashsa — himoyachilar spawn'ida, o'z zonasida xarid), debug
      config'da xarita id va spawn'lar; integratsiya testlari (B saytiga qo'yish, sayt belgisi platforma balandligida) — `d62111a`
- [x] 013.4 UI: `/play?map=<id>` (noma'lum id — o'yinning xato oynasi), bosh menyuda xarita tanlash (registrdan; "Raundlar" faqat
      raund o'ynasa bo'ladigan xaritada), pauza menyusida xarita nomi; nomlar `uz.ts` da — `5df8a20`
- [x] 013.5 E2E (menyu havolalari, `?map=`, noma'lum xarita, A va B saytlari, spawn), hujjatlar, 0.9.0 — 335 test, e2e 110/110
      ikkala rejimda

### TASK 014 — Map 1: original "cho'l shaharchasi" — **Sarob**
> ✅ 0.10.0 (2026-12-17, S-008): foydalanuvchi "tasklarni davom etiir" dedi → `next-session.md` dagi TASK 014. Qaror: D-039.
> Layout original (D-009): spawn'lar diagonal (hujumchilar janubi-g'arbda, himoyachilar shimoli-sharqda), A — qal'a hovlisi
> (minora + zinapoya), B — karvonsaroy (ayvon), markazda bozor maydoni (quduq), g'arbda uzun ko'cha, janubda bozor ko'chasi.
- [x] 014.1 `shared`: yangi ko'rinishlar `adobe` (xom g'isht) va `cloth` (soyabon mato); xarita ma'lumoti ularni ishlatadi — `5655f51`
- [x] 014.2 `game-logic`: Sarob xaritasi — reja ASCII to'r (4 m katak) → binolar (bir xil belgilar birlashtiriladi), zinapoya (clip
      ramp, D-023), saytlar, buy zone'lar, 5 + 5 spawn, 5 nishon; registr; testlar: validator, to'r → binolar, yurish to'ri
      (spawn'lardan saytlarga yo'l bor, himoyachilar saytlarga oldinroq yetadi, yerdagi nishonlarga yo'l bor) — `5655f51`
- [x] 014.3 Web: yangi ko'rinishlar teksturasi, `uz.maps.sarob`, nishon nomlari (har xarita nishoniga nom — test), menyu matni
      ("3 ta nishon" emas); runtime integratsiya testlari (real Rapier): spawn, uzun ko'cha orqali A ga, bozor ko'chasi orqali B ga
      yurish, minoraga zinapoya, A va B ga bomba qo'yish — `af50b33`
- [x] 014.4 E2E: menyuda Sarob tanlash (havolalar), `/play?mode=rounds&map=sarob`, spawn'dan B saytiga yurib bomba qo'yish,
      draw call o'lchovi ikkala xaritada (Training Yard 45, Sarob 89 — TASK 015 uchun bazaviy), skrinshotlar — `6231276`
- [x] 014.5 Hujjatlar, 0.10.0 — 353 test, e2e 118/118 ikkala rejimda

### TASK 015 — Map 2 **Sohil** va performance
> ✅ 0.11.0 (2026-12-17, S-009): foydalanuvchi "xali ochiq tasklar bor shularni qilishni boshla" dedi → navbatdagi TASK 015. Qaror: D-040.
> Bazaviy o'lchov (0.10.0, e2e, spawn'da, headless Chrome): Training Yard 45, Sarob 89 draw call/kadr → 0.11.0: 24 / 29, Sohil 30.
- [x] 015.1 Performance: xaritaning statik qutilari bir xil ko'rinish (`look`) va soya bo'yicha bitta mesh'ga birlashtiriladi (world-UV
      saqlanadi, aylantirilgan qutilar ham); sof modul + test (cho'qqilar soni, chegaralar, ko'rinmas quti yo'q); e2e'da yangi o'lchov
      va qat'iyroq chegara (400 → 50); statik shadow map (D-027) buzilmaydi — `207c87a`
- [x] 015.2 `shared` + `game-logic`: yangi ko'rinishlar (oq suvoq, cherepitsa, tosh yo'l, bo'yalgan darcha); zinapoya istalgan yo'nalishda
      (`stairs`), reja blokiga tom plitasi (`roof`); Map 2 **Sohil** — original qirg'oq qishlog'i ASCII rejadan, 2 sayt, 5 + 5 spawn, 5 nishon;
      testlar (validator, yo'llar, himoyachilar ≤ 3/4, tor ko'chalar, tom qoidasi, tom plitalari, darchalar devorda) — `7e3cdd1`
- [x] 015.3 Web: teksturalar, `uz.maps.sohil`, nishon nomlari; runtime integratsiya testlari (real Rapier: sohil yo'li → A, mid → B,
      yuk supasiga sharqqa zinapoya, A va B ga bomba) — `84a0365` (teksturalar va matnlar `7e3cdd1` da)
- [x] 015.4 E2E: menyuda Sohil, spawn'dan mid va sharqiy tor ko'cha orqali A ga yurib bomba qo'yish, draw call uchala xaritada,
      skrinshotlar — `0b5ae74`
- [x] 015.5 Hujjatlar, 0.11.0 — 382 test, e2e 125/125 ikkala rejimda

### TASK 016 — Ovoz (audio)
> ✅ 0.12.0 (2026-12-18, S-010): foydalanuvchi "tasklarni davom et" dedi. Qaror: D-041. 2026-12-17 (S-009): foydalanuvchi "audio xam
> qo'shish kerak bo'ladi taskga qo'shib qo'y" dedi; Phase 8 dagi "Ovoz" bandi shu taskka oldinga olindi. Tovushlar original (D-009):
> kod bilan yaratiladi (Web Audio), tashqi fayl yo'q; keyin litsenziyali fayl qo'shish mumkin.
- [x] 016.1 Reja va qaror (D-041): ovoz hodisalari ro'yxati, config (`shared/config/audio.ts`: balandliklar, masofa so'nishi, qurol va
      sirt ovozlari, bomba "pip"i, menyuda pasayish), sozlama (umumiy balandlik, 0 — o'chiq; Zod, Esc panelida) — `32b96df`, 016.3 commit'i
- [x] 016.2 Runtime hodisalari (React'siz, halqa bufer `soundsSince`): qadam (sirt, masofa bo'yicha, cho'kkanda va sekin jim),
      sakrash/qo'nish, otish, reload, bo'sh magazin, qurol olish, prizma, pichoq, o'q tegishi (dunyo/nishon, zirh, bosh, o'ldirish),
      granata (cheka, otish, sakrash, portlash), bomba (qo'yish, "pip" — tezlashadi, chiroq u bilan, tashlash/olish), raund, xarid — `32b96df`
- [x] 016.3 Web Audio sintez (`game/audio`: retseptlar, `SoundEngine`), 3D joylashuv (equal-power panner, inverse masofa), ovozlar
      chegarasi (muhimlari doim), limiter, birinchi klikda yoqiladi, menyuda pasayadi; testlar (retsept, mixer) — `4952e02`
- [x] 016.4 E2E (+8: debug hook `audio()` — holat, chalingan/o'tkazilgan, turlar; klikdan oldin yo'q, konsolda xato yo'q, slayder),
      hujjatlar, 0.12.0 — 410 test, e2e 133/133 ikkala rejimda — `4952e02`, `2d2ad23`
- Avtomatik tekshirilmaydi: tovush "sifati", balans va 3D yo'nalish hissi — qo'lda eshitib ko'rish kerak.

### TASK 017 — Barcha qurollar
> ✅ 0.13.0 (2026-12-26, S-012). Qaror: D-042.
> 2026-12-17 (S-009): foydalanuvchi "undan keyin qurollarni barchasini qo'shib qo'yishing kerak bo'ladi" dedi. Janrning to'liq arsenali,
> nomlar va modellar original (D-009), qurol faqat ma'lumot (`WEAPONS`, D-028) + viewmodel modeli + ovozi (TASK 016).
> 2026-12-26 (S-012): foydalanuvchi "ishni davom ettiraver, har bir task bajarilganda GitHub'ga push qil" dedi. Qaror: D-042.
- [x] 017.1 Reja va qaror (D-042): 8 ta yangi qurol (Uchqun P-3 burst, Bars D-50, Shamol S-5, Bo'ron S-9, To'fon D-12 drobovik,
      Sunqor M-4 — himoya, Kalxat SR-2, Ajdar MG-1), narx va balans jadvali; AR-7 — hujum, M-4 — himoya; menyu 5 kategoriya; zirh/kit —
      Phase 5 (D-037 sababi)
- [x] 017.2 `shared`: kategoriyalar (`smg`, `shotgun`, `machinegun`), `pellets`/`pelletSpreadDeg`, `burst` rejimi, `team`, 8 ta qurol
      katalogda (+ ovozlari), kill mukofotlari, `BUY_CATEGORIES` + `buyCategoryItems` + validator; testlar 410 → 418 (mutatsiyalar qizil).
      Runtime hali eski tekis `BUY_MENU` da, yangi modellar o'rniga vaqtincha yaqin model (017.3–017.4 da almashadi)
- [x] 017.3 `game-logic` + runtime: pellet'lar (deterministik), burst navbati, jamoa bo'yicha xarid, kategoriyali menyu holati (B — orqaga/
      yopish), pellet zarbasi bitta hit marker/kill feed, HUD/debug; testlar 418 → 431, e2e 133 → 134 (mutatsiyalar: game-logic 7/7,
      runtime 12/12 qizil). Menyu UI (kategoriyalar) shu yerga olindi — HUD shakli o'zgargani uchun eski menyu bo'sh ko'rinardi. Tekis
      `BUY_MENU` olib tashlandi
- [x] 017.4 Ko'rinish: 8 ta yangi birinchi shaxs modeli (`VIEWMODEL_FOR_WEAPON: Record<WeaponId, …>` — har o'q otuvchining
      o'zi, granatalar umumiy), HUD'da burst "×3", mashqda asosiy qurol — barcha slot-1 o'q otuvchilari (Esc panelida o'raladi,
      720p skrinshot — BR-027); testlar 431 → 433 (mutatsiyalar 6/6 qizil), probe skrinshotlari har qurolda (ovozlar — 017.2 da)
- [x] 017.5 E2E (+9: yangi raundlar sahifasida har bo'limdan xarid — P-3 burst va "×3", D-50, HE, D-12 — bitta patron 9 ta iz,
      S-5 avtomat; M-4 hujumchiga kalitsiz; mashq tanlovi barcha slot-1 qurollar), debug config `arsenal` (pellet, burst — e2e
      nusxa saqlamaydi), e2e yo'l nuqtasi poygasi BR-032 tuzatildi, hujjatlar, 0.13.0 — 433 test, e2e 143/143 ikkala rejimda

### Phase 4 — funksiyalar ro'yxati
- [x] Map format kengaytmasi (zonalar: spawn, buy zone, bombsite A/B, rotation, ramp) — TASK 013 (spawn/buy zone ikkala tomonga,
      B sayti, validator qoidalari; rotation va clip ramp avvaldan bor)
- [x] Map 1: original "cho'l shaharchasi" (2 bombsite, mid, uzun yo'lak) — layout original (D-009) — TASK 014 **Sarob** (D-039)
- [x] Map 2: original "O'rta yer dengizi qishlog'i" (tor ko'chalar, 2 bombsite) — layout original — TASK 015 **Sohil** (D-040)
- [ ] Bot navigatsiya grafi (waypoint/navmesh) har xarita uchun
- [x] Map yuklash/tanlash UI — TASK 013 (bosh menyu, `/play?map=<id>`)
- [x] Performance: static geometry birlashtirish — TASK 015 (bir xil ko'rinish → bitta mesh; draw call 45/89 → 24/29). Instancing kerak
      bo'lmadi: xarita statik, birlashtirish yetarli (D-040)

## Phase 5 — Bot AI
- [ ] Navigatsiya (A* waypoint grafida)
- [ ] Ko'rish (raycast line-of-sight, FOV, eshitish)
- [ ] Behavior (state machine / behavior tree): patrol, hujum, bombsite'ga borish, plant, defuse, qochish
- [ ] Nishonga olish: reaksiya vaqti, aniqlik, recoil nazorati — qiyinlik darajalari
- [ ] Bot pul sarflashi (buy logic)
- [ ] Bot'lar serverda ishlaydi (multiplayer bilan bir xil yo'l)

## Phase 6 — Internet multiplayer
- [ ] `apps/game-server` workspace (Colyseus 0.18, Node ≥22)
- [ ] `match` room: 64 Hz authoritative loop
- [ ] Protokol Zod schema'lari (`packages/shared/src/protocol`)
- [ ] Client prediction + reconciliation
- [ ] Boshqa o'yinchilar interpolatsiyasi
- [ ] Lag compensation (hitscan rewind)
- [ ] Rate limit, input validatsiya, kick
- [ ] Reconnect (qisqa uzilishda qayta ulanish)
- [ ] Ping/latency ko'rsatkichi

## Phase 7 — Accounts, rooms, friends
- [ ] PostgreSQL + Prisma 7.10.x schema va migratsiya
- [ ] Auth (guest + akkaunt), session cookie
- [ ] Private room: kod + ixtiyoriy parol
- [ ] Do'stlar ro'yxati (so'rov, qabul, bloklash)
- [ ] Do'stni xonaga taklif qilish (lobby presence, muddatli taklif)
- [ ] Match tarixi va statistika

## Phase 8 — Polish
- [x] Ovoz: qadam (surface bo'yicha), qurol, UI — original/litsenziyali → **TASK 016** ga oldinga olindi (S-009), bajarildi (0.12.0, D-041)
- [~] Sozlamalar: grafik, ovoz, key rebinding — ovoz balandligi bor (TASK 016); grafik va key rebinding yo'q
- [ ] Menyu va UI animatsiyalari (Framer Motion)
- [ ] Wallhack'ga qarshi: PVS asosida pozitsiya yuborishni cheklash
- [ ] Performance profiling (draw calls, GC, physics vaqti)
- [ ] Original o'yin nomi va brend (D-009)

## Phase 9 — Deploy & ops
- [ ] CI: typecheck, test, boundaries, build, e2e
- [ ] Web hosting, game server hosting (WebSocket, TLS)
- [ ] PostgreSQL hosting, backup
- [ ] Monitoring va loglar



salom dunyo


