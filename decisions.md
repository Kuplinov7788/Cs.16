# Decisions — CS Tactical FPS

> Qabul qilingan qarorlar (ADR uslubida). Qaror o'zgarsa, eskisi o'chirilmaydi:
> "Holat: almashtirildi → D-xxx" deb belgilanadi va yangi qaror qo'shiladi.
> Status: `Qabul qilindi` | `Vaqtinchalik (default)` | `Almashtirildi`.

---

## D-001 — Texnologiya steki
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi (foydalanuvchi belgilagan)
- **Qaror:** Web browser; Next.js + TypeScript; Three.js + React Three Fiber + Drei; Rapier physics;
  Colyseus + WebSocket; Node.js backend; PostgreSQL + Prisma; Zustand; Tailwind CSS; Framer Motion; Zod.
- **Sabab:** foydalanuvchi talabi.

## D-002 — Monorepo: npm workspaces
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** npm workspaces (`apps/*`, `packages/*` — ro'yxat root `package.json` da aniq yozilgan).
- **Sabab:** npm 11 tizimda bor, pnpm yo'q; qo'shimcha vosita (Turborepo/Nx) hozircha kerak emas.
- **Oqibat:** workspace faqat `package.json` bo'lgan papka. Hali kodi yo'q modul (game-server) workspace emas.

## D-003 — TypeScript 6.0.x (7.0 emas)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `typescript@~6.0.3`.
- **Sabab:** npm'da `latest` = 7.0.2 (Go'da yozilgan native compiler). Next.js build vaqtida TypeScript'ning JS API'sidan
  foydalanadi; 7.0 bilan moslik kafolatlanmagan. 6.0 — JS asosidagi oxirgi barqaror major.
- **Qayta ko'rish:** Next.js TS 7 ni rasman qo'llab-quvvatlaganda.

## D-004 — Rapier to'g'ridan-to'g'ri (`@dimforge/rapier3d-compat`), `@react-three/rapier` emas
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Fizika `packages/game-physics` da, React'siz, sof Rapier API bilan.
- **Sabab:** (1) server-authoritative — xuddi shu fizika kodi Node.js serverda ishlashi kerak;
  (2) fizika React render loop'dan ajratilishi kerak; (3) fixed timestep'ni o'zimiz boshqaramiz.
  `-compat` paketida WASM base64 ichida — bundler sozlamasiz brauzerda ham, Node'da ham ishlaydi.

## D-005 — Kinematic Character Controller + capsule
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** O'yinchi — `kinematicPositionBased` rigid body + capsule collider, harakat Rapier
  `KinematicCharacterController` (autostep, snap-to-ground, slope limit) orqali.
- **Sabab:** dynamic body FPS uchun "sirpanchiq" va prognoz qilib bo'lmaydigan; KCC deterministik va
  server/client'da bir xil natija beradi (prediction uchun muhim).

## D-006 — Fixed tick 64 Hz, render interpolatsiya
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Simulyatsiya 64 Hz fixed timestep (accumulator, max sub-step limit). Kamera pozitsiyasi ikki tick
  orasida interpolatsiya qilinadi. Sichqoncha bilan qarash (yaw/pitch) **har kadrda** qo'llanadi.
- **Sabab:** FPS'ga bog'liq bo'lmagan fizika; multiplayer'da server tick bilan bir xil qadam.

## D-007 — Server-authoritative multiplayer
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi (implementatsiya Phase 6 da)
- **Qaror:** Client faqat input (tugmalar, yaw/pitch, seq) yuboradi. Server simulyatsiya qiladi, zarar, pul, raund,
  bomba holatini hal qiladi. Client: prediction + reconciliation (o'z o'yinchisi), interpolatsiya (boshqalar).
  Hitscan uchun serverda lag compensation.
- **Sabab:** cheat'ga qarshi asosiy himoya; adolatli o'yin.

## D-008 — O'lchov birliklari va koordinatalar
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** metr, sekund, radian. Y — yuqori. `yaw = 0` → -Z yo'nalishiga qaraydi. O'yinchi pozitsiyasi — **oyoq nuqtasi**.

## D-009 — Original kontent (intellektual mulk)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:**
  - Janr mexanikalari (5v5, bomba, iqtisod, raundlar) — erkin foydalaniladi.
  - Mavjud tijorat o'yinlarining **nomi, logotipi, xarita layout'i, modeli, teksturasi, ovozi** ko'chirilmaydi.
  - Xaritalar faqat **muhit g'oyasidan** ilhomlanadi: "cho'l shaharchasi" va "O'rta yer dengizi qishlog'i" —
    layout original, 2 ta bombsite standart janr tuzilmasi bilan.
  - Jamoalar o'yin ichida: **Hujumchilar (Attackers)** — bomba qo'yadi; **Himoyachilar (Defenders)** — zararsizlantiradi.
    Kodda: `attack` / `defense`.
  - O'yin ichidagi nom: hozircha neytral "TACTICAL FPS"; ommaga chiqishdan oldin original brend tanlanadi.
  - Grafik: 2000-yillar low-poly retro uslubi, protsedural (kod bilan yaratilgan) teksturalar.
- **Sabab:** huquqiy xavfsizlik va loyihaning mustaqil mahsulot bo'lishi.

## D-010 — Crouch: Ctrl + C (muqobil)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Crouch = `ControlLeft`/`ControlRight` va muqobil `KeyC`. Pauza menyusida "To'liq ekran" tugmasi:
  fullscreen + Keyboard Lock API (Chromium) — `Ctrl+W` tabni yopib yuborishining oldini oladi.
- **Sabab:** brauzerlar `Ctrl+W` ni `preventDefault` bilan to'xtatishga ruxsat bermaydi (fullscreen + keyboard lock'dan tashqari).

## D-011 — Xarita = sof ma'lumot (`MapDefinition`)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Xarita geometriyasi (box solid'lar, material, spawn nuqtalar) — `packages/game-logic/src/maps/` da sof data.
  Renderer (web), fizika (game-physics) va kelajakda server shu bitta manbadan foydalanadi.

## D-012 — UI holati: Zustand, HUD 10 Hz
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** O'yin simulyatsiyasi React state'da saqlanmaydi (`GameRuntime` klassida). HUD uchun snapshot Zustand
  store'ga ~10 Hz bilan yoziladi — keraksiz React render'lar oldini olish uchun.

## D-013 — Sozlamalar Zod bilan validatsiya
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Foydalanuvchi sozlamalari (`mouseSensitivity`, `invertY`) `packages/shared` dagi Zod schema bilan tekshiriladi,
  `localStorage` da saqlanadi. Noto'g'ri qiymat → default.

## D-014 — Test strategiyasi
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Unit/integration — Vitest (har package'da). Brauzer smoke e2e — `playwright-core` + tizimdagi Google Chrome
  (`channel: 'chrome'`, alohida brauzer yuklab olinmaydi). Arxitektura chegaralari — `scripts/check-boundaries.mjs`.

## D-015 — game-server va prisma keyinroq
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `apps/game-server/` va `prisma/` hozir faqat reja (README). Kod Phase 6–7 da yoziladi. Soxta/bo'sh kod yozilmaydi.
- **Dependency moslik (2026-12-14 tekshirildi):** `colyseus@0.18.x` (Node ≥22) + client `@colyseus/sdk@0.18.x`;
  Prisma `latest` tegi hozir `8.0.0-rc` — **barqaror 7.10.x** ishlatiladi.

## D-016 — Grafik: protsedural retro teksturalar
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Teksturalar `CanvasTexture` orqali kodda yaratiladi (shovqin, plita, yog'och yashik), `NearestFilter` bilan retro ko'rinish.
  Tashqi asset'lar keyin, litsenziyasi tekshirilgan holda qo'shiladi.

## D-017 — Match formati: 15 raund
- **Sana:** 2026-12-14 · **Holat:** Vaqtinchalik (default), Phase 3 da foydalanuvchi bilan tasdiqlanadi
- **Default:** maksimum 15 raund; 8 g'alaba qozongan jamoa yutadi; 7-raunddan keyin tomonlar almashadi.
- **Ochiq savol:** "15 raund" — jami 15 raundmi yoki har tomonga 15 tami (MR15)?
- **TASK 010 (2026-12-16):** default amalga oshirildi — `DEFAULT_MATCH_RULES` (`maxRounds` 15, `halftimeAfterRound` 7). MR15 kerak
  bo'lsa — config'da `maxRounds: 30`, `halftimeAfterRound: 15` (mantiq o'zgarmaydi; juft formatda durang mumkin). Tasdiq hali yo'q.

## D-018 — Harakat modeli
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Default harakat — yurish (walk); `Shift` — yugurish (sprint); `Ctrl` — crouch. Gorizontal tezlik
  acceleration/deceleration bilan maqsad tezlikka yaqinlashadi; havoda cheklangan air-control, momentum saqlanadi.
  Sakrash: coyote time + jump buffer. Barcha qiymatlar `packages/shared/src/config/movement.ts` da.

## D-019 — Collision groups
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Rapier 32-bit interaction groups: `WORLD`, `PLAYER`, `HITBOX`, `PROJECTILE`, `TRIGGER`, `DEBRIS`.
  Preset'lar `packages/game-physics/src/collisionGroups.ts` da. Bullet raycast: `WORLD | HITBOX`; granata: `WORLD`;
  trigger (bombsite, buy zone) — sensor.

---

## D-020 — Yerda turganda gravity "push" berilmaydi
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi (o'lchov asosida)
- **Qaror:** `stepMovement` da o'yinchi yerda (`grounded`) bo'lsa vertikal tezlik 0; yerga yopishib turishni Rapier
  `snapToGround` ta'minlaydi. Gravity faqat havoda qo'llanadi.
- **Sabab (dalil):** har tick kichik pastga harakat berilganda Rapier KCC tekis yerda tick'larning **14/384 (3.6%)** ida
  gorizontal harakatni yo'qotdi (micro-stutter). Push olib tashlangach — **0/384**. Regression test: `packages/game-physics/test/physicsWorld.test.ts`
  → "walking on flat ground never loses a tick".

## D-021 — Capsule oyoqdan `skinWidth` yuqorida spawn qilinadi
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `CharacterBody` capsule markazini `feet + skinWidth + height/2` da joylashtiradi; `getFeetPosition()` buni qaytarib ayiradi.
- **Sabab (dalil):** capsule yerga aynan tegib yaratilganda KCC uni penetratsiya deb hisobladi: personaj 3 sm yerga botdi
  (y = -0.032) va gorizontal harakat to'liq bloklandi.

## D-022 — Xarita yuklangach scene query'lar zero-dt step bilan yangilanadi
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `PhysicsWorld.refreshQueries()` — `timestep = 0` bilan bitta `step()`. `loadMap()` uni avtomatik chaqiradi.
- **Sabab (dalil):** Rapier 0.21 da raycast/shape query broad-phase BVH orqali ishlaydi va BVH faqat `step()` ichida
  yangilanadi; yuklangandan keyin darhol qilingan raycast `null` qaytardi. Alohida "update scene queries" API yo'q.

## D-023 — Zinapoya: vizual pog'onalar + ko'rinmas clip ramp
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `MapBox` ga `collision?: boolean` va `visible?: boolean` qo'shildi. Zinapoya pog'onalari faqat vizual,
  ustidan ko'rinmas ramp (clip brush) o'tadi — janrda keng tarqalgan usul. Autostep kichik to'siqlar (≤ 0.4 m) uchun qoladi.
- **Sabab (dalil):** Rapier autostep 0.333 m pog'onalarda har pog'onada bir necha tick "qotadi"; runtime'da devorga urilganda
  tezlik nolga tushgani sabab 3 s ichida platformaga chiqib bo'lmadi (max y = 1.635 m / 2.0 m). Clip ramp bilan silliq.

## D-024 — Soyalar: `PCFShadowMap` (`shadows="percentage"`)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Sabab:** R3F `shadows={true}` → `PCFSoftShadowMap`; three r187 da u olib tashlangan va konsolga warning chiqaradi.

## D-025 — Next.js yaratgan `apps/web/AGENTS.md` commit qilinadi
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `next dev` bu faylni avtomatik yaratadi/tiklaydi (`node_modules/next/dist/server/lib/generate-agent-files.js`).
  Daraxt toza turishi uchun commit qilinadi. Loyiha qoidalari uchun asosiy manba baribir root `MASTER_PROMPT.md`.

## D-026 — E2E ikki rejimda
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `npm run test:e2e` — production (`next start`); `npm run test:e2e:dev` — `next dev` (React StrictMode
  ikki marta mount qiladi → runtime yaratish/dispose poygasi ham tekshiriladi). Ma'lum uchinchi tomon warning'lari
  faqat `KNOWN_WARNINGS` ro'yxati orqali (har biri `bug-report.md` ga havola bilan) o'tkaziladi.

## D-027 — Statik shadow map va pauzada sekin render
- **Sana:** 2026-12-15 · **Holat:** Qabul qilindi (BR-014)
- **Qaror:** shadow map xarita yuklangach bir marta chiziladi (`gl.shadowMap.autoUpdate = false`), chunki quyosh, shadow kamerasi
  va barcha soya tashlovchilar statik. Menyu overlay ochiq bo'lsa R3F `frameloop="demand"` + har 100 ms `invalidate()`
  (`DEFAULT_RENDER_CONFIG.pausedFrameIntervalMs`); simulyatsiya fixed timestep bilan 64 tick/s da davom etadi.
- **O'lchov:** draw call/kadr 54 → 28; pauzada 60 → 10 FPS; simulyatsiya 64 tick/s (o'zgarmadi).
- **Qayta ko'rish sharti:** dinamik soya tashlovchilar (o'yinchi modellari, granatalar, bomba) qo'shilganda — `autoUpdate`
  qaytariladi yoki o'zgarishda `needsUpdate = true`; dinamik ob'ektlar uchun `castShadow` alohida hal qilinadi.

## D-028 — Qurol tizimi: data config + sof `stepWeapons` + `HitscanWorld`
- **Sana:** 2026-12-15 · **Holat:** Qabul qilindi (TASK 006)
- **Qaror:**
  - Qurollar faqat ma'lumot: `packages/shared/src/config/weapons.ts` (`WeaponDefinition` + `validateWeaponDefinition`, test katalogni tekshiradi).
    Nomlar original (D-009): **Lochin AR-7** (avtomat, slot 1), **Qalqon P-9** (yarim avtomat to'pponcha, slot 2).
  - Mantiq sof funksiya: `stepWeapons(state, input, aim, ctx, dt) → { state, shots }` (`game-logic`) — client va kelajakdagi server
    bir xil kodni ishlatadi. Tartib: almashtirish → reload jarayoni → reload so'rovi → otish → recoil tiklanishi.
  - Otish oralig'i qoldiq bilan (`cooldown += interval`): 600 rpm = aniq 10 o'q/s (64 Hz da 6–7 tick oralig'i). Tick'dan qisqa bosish ham
    bitta o'q (edge `attackPressed`). Yarim avtomat faqat bosishda. Bo'sh magazinda bosish — reload. Almashtirish reload'ni bekor qiladi, deploy vaqti.
  - Spread deterministik: `hash(seed, shotIndex)` → disk ichida tekis taqsimot; `Math.random` yo'q (server/client mos keladi).
    Inaccuracy = base + harakat × (tezlik / runSpeed) + havo; cho'kkanda × `crouchMultiplier`.
  - Recoil: har o'q pattern bo'yicha ko'rinishni siljitadi (cheklangan), o'q joriy recoil bo'yicha ketadi — birinchi o'q aniq.
    Kamera `look + recoil` ni ko'rsatadi, ya'ni crosshair keyingi o'q markazida. Otilmasa recoil `recoveryDegPerSecond` bilan qaytadi.
  - Dunyoga qarshi o'q `HitscanWorld` interfeysi orqali (`shared`), `PhysicsWorld.castBullet` amalga oshiradi (`CharacterCollider` kabi
    dependency inversion). `resolveShot`: zarar = damage × falloff^(masofa/10), faqat `targetId` bo'lsa.
  - Yangi collision layer `PLAYER_CLIP` (6): faqat o'yinchini to'sadi; o'q, granata va world query o'tadi (nishon tagligi, kelajakda clip brush'lar).
  - O'yinchi tezligi × faol qurol `moveSpeedMultiplier` (`stepMovement` ning `speedScale` parametri).
- **Sabab:** janrda hitscan standart va server uchun arzon; deterministik spread va sof funksiya prediction/reconciliation'ga tayyor;
  config'dagi ma'lumot balansni koddan ajratadi.
- **Rad etilgan:** sekin projectile o'q (janrga mos emas, server qimmat); `Math.random` spread (client/server farqlanadi);
  faqat vizual recoil (o'q yo'nalishi bilan bog'liq bo'lishi kerak).
- **Cheklovlar / keyingi:** o'q boshlanishi tick pozitsiyasidagi ko'z, kamera esa interpolatsiyalangan (≤ 1 tick, yugurishda ~6 sm);
  multiplayer'da o'q egasining o'z hitbox'i chiqarib tashlanadi va bosh/tana/oyoq hitbox'lari bo'ladi — TASK 007.
  Mashq nishoni hozircha bitta hitbox (0.5 × 1.8 × 0.3 m) + player clip; vizual maket hitbox ichida (test).

## D-029 — Zarar modeli: hitbox zonalari, zirh/dubulg'a, nishon o'limi va kill feed
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (TASK 007)
- **Qaror:**
  - Zonalar: `head` / `chest` / `stomach` / `legs` (`shared/types/combat.ts`). Multiplikatorlar (`DEFAULT_COMBAT_CONFIG`): bosh ×4,
    ko'krak ×1, qorin ×1.25, oyoq ×0.75 — masofa bo'yicha kamayishdan keyin, zirhdan oldin qo'llanadi (`resolveShot`).
  - Zirh (`applyDamage`, `game-logic/combat`, sof funksiya): ko'krak/qorin — tana zirhi, bosh — dubulg'a (zirh > 0 bo'lsa), oyoq —
    himoyasiz. Himoyalangan zonada sog'liqqa `armorPenetration` ulushi o'tadi (qurol xususiyati: AR-7 0.77, P-9 0.52), qolganini zirh
    yutadi va har yutilgan zarar uchun 0.5 ball yo'qotadi (yaxlitlanadi; yutgan zarba kamida 1 ball, `armorPenetration` [0, 1] ga
    qisiladi — 0.3.1); zirh yetmasa, faqat to'lay oladigan qismini yutadi. HP butun son, har zarba
    kamida 1; "yetkazilgan zarar" qolgan HP dan oshmaydi; o'lik tanaga zarba hech narsani o'zgartirmaydi.
  - Hitbox'lar ma'lumot: `DEFAULT_TARGET_CONFIG.hitboxes` (lokal koordinata, zonalar ustma-ust, oraliqsiz, kesishmaydi — validator);
    vizual maketning har bo'lagi o'z zonasi hitbox'i ichida va aksincha, hitbox'ning har nuqtasi ko'rinadigan bo'lakdan ≤ 4.5 sm
    (render testlari). Zona bir nechta qutidan iborat bo'lishi mumkin: bosh = tor bo'yin + bosh (0.3.1, bo'yin yonidagi havo
    headshot emas). Player clip alohida, o'zgarmagan.
  - Physics: hitbox `zone` ni qaytaradi; `setEnabled(false)` (o'lik tana). Rapier query BVH faqat `step()` da yangilanadi
    (tekshirildi: probe), shuning uchun o'q nuri o'chirilgan hitbox'lar va o'q egasining hitbox'larini (`ignoreTargetId`)
    filter predicate bilan **darhol** o'tkazib yuboradi.
  - Mashq nishonlari "dushman" vazifasini bajaradi: HP 100, xaritadagi zirh/dubulg'a (`TargetSpawn.armor/helmet`: yaqin — yo'q,
    o'rta — zirh + dubulg'a, uzoq — zirh). O'lganda hitbox'lar o'chadi, 3 s dan keyin to'liq HP/zirh bilan turadi (hitbox'lar step'dan
    oldin yoqiladi). Kill hodisasi (`onKill`) → kill feed (5 ta, 5 s), hit marker turi (oddiy / bosh / o'ldirish).
  - Render: o'lgan nishon orqaga, yer sathidagi orqa qirra atrofida yiqiladi (yerga kirmaydi — test). Turish animatsiyasi respawn'dan
    **oldingi** `targetRiseSeconds` da o'ynaydi (`targetRespawnIn`), shuning uchun hitbox'lar qaytgan tick'da tana tik turadi (0.3.1;
    avval tana respawn'dan keyin 0.3 s yotgan holda bo'lardi va o'q bo'sh joyga tegardi).
    D-027 kengaytmasi: soya xaritasi faqat nishon harakatlanayotgan kadrlarda qayta chiziladi (`needsUpdate`).
- **Sabab:** janr standarti (bosh — xavfli, zirh — iqtisodiy qaror); sof funksiya server va client'da bir xil; zonalar ma'lumot sifatida
  bo'lgani uchun o'yinchi/bot hitbox'lari ham shu tizimga tushadi.
- **Rad etilgan:** bitta hitbox + y balandligi bo'yicha zona aniqlash (qiyshiq/cho'kkan tanada noto'g'ri); `collider.setEnabled` ning
  o'zi (keyingi step'gacha nur hali tegadi); zirhni foiz bilan kamaytirish (zirh ballari tugashi modellashtirilmaydi).
- **Balans:** AR-7 bilan 36 m dan dubulg'asiz boshga bitta o'q — o'lim, dubulg'ali boshga — 12 HP qoladi (unit test). O'yin sinovida sozlanadi.
- **Keyingi:** o'yinchi/bot uchun harakatlanuvchi hitbox'lar (har tick poza, cho'kish) va o'yinchi o'limi + spectator kamera — Phase 5
  (bot'lar, o'yinchiga zarar manbai paydo bo'lganda).

## D-030 — Snayper prizmasi, pichoq, birinchi shaxs qurol modeli
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (TASK 008, 0.4.0)
- **Qaror:**
  - Qurol — `FirearmDefinition | MeleeDefinition` union (`kind`); umumiy maydonlar (slot, deploy, tezlik, `armorPenetration`, narx).
    Original nomlar (D-009): **Burgut SR-1** (snayper, slot 1, bolt, 115 zarar, pen 0.97), **Tig'** (pichoq, slot 3).
  - Prizma (`scope`): o'ng tugma darajalarni aylantiradi (FOV 40° → 15° → o'chiq). Prizmasiz otish `unscopedSpreadDeg` (4°) jarimasi,
    prizmada tezlik ×0.6. Reload va qurol almashtirish prizmani o'chiradi; deploy/reload paytida yoqilmaydi. Bolt: prizmali o'qdan keyin
    prizma tushadi va keyingi o'q tayyor bo'lganda (`fireIntervalSeconds`) o'sha darajaga qaytadi; bolt paytida o'ng tugma qaytishni
    bekor qiladi; oxirgi o'q qaytarmaydi. Sichqoncha sezgirligi zoom bilan `tan(fov/2) / tan(base/2)` ga ko'paytiriladi.
  - Pichoq: chap tugma — yengil (40, 1.6 m, 0.45 s, tutib turilsa takrorlanadi), o'ng — og'ir (70, 1.3 m, 1.1 s); ikkalasi bosilsa
    yengil. Zarba — ko'z pozitsiyasidan qarash yo'nalishida qisqa nur (`castBullet`, spread/recoil yo'q), qat'iy zarar: masofa va zona
    multiplikatorisiz, zirh zona bo'yicha amal qiladi (pen 0.85). O'q izi qoldirmaydi.
  - Mashq: asosiy qurol tanlanadi (AR-7 / SR-1) — `UserSettings.trainingPrimary` (Zod, localStorage), pauza menyusida; darhol kuchga
    kiradi (yangi o'qlar). Loadout: asosiy + to'pponcha + pichoq.
  - Render: asosiy FOV `RenderConfig.baseFovDeg` (75°), zoom eksponensial (`zoomSharpness`). Prizma overlay — HUD (DOM), prizma
    holati o'zgargan tick'da HUD darhol yuboriladi (10 Hz kutilmaydi). Qurol modeli (viewmodel) — o'z sahnasi va kamerasi (FOV 60°),
    dunyodan keyin `clearDepth` bilan chiziladi (`useFrame` priority 1): devorga kirmaydi, zoom uni cho'zmaydi; prizmada yashiriladi.
    Animatsiya sof funksiya (`viewmodelPose`): deploy, reload, otish turtkisi + recoil, yurish tebranishi, pichoq silkinishi/sanchish,
    o'q chaqnashi. Har model bitta mesh (vertex colors), soya tashlamaydi (D-027 statik shadow map buzilmaydi). Qismlar kameradan
    ≥ 0.1 m oldinda (test).
- **Rad etilgan:** pichoq uchun hajmli shape query (hozir nur yetarli; bot'lar bilan qayta ko'riladi), drei `Hud` (o'z render
  zanjirimiz soddaroq va dunyoni ham shu yerda chizadi), prizma overlay'ni WebGL'da chizish (DOM arzon va HUD bilan bir joyda).
- **Himoya:** `game-logic` unit testlari (zoom sikli, bolt qaytishi, bekor qilish, pichoq zarbalari), runtime integratsiya testlari
  (FOV, sezgirlik, HUD darhol, snayper headshot, pichoq masofasi), `viewmodelModel.test.ts`, e2e (pichoq, qurol tanlash, prizma).

## D-031 — Packages oddiy Node'da: native type stripping, build qadamisiz (BR-008)
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (foydalanuvchi: "ochiq qolgan tasklarni bajarishni boshlaver")
- **Qaror:**
  - `packages/*` manbasi (`exports: ./src/index.ts`) Node'da to'g'ridan-to'g'ri ishlaydi: Node ≥ 22.18 TypeScript'ni o'zi
    "strip" qiladi (`engines.node`). Build qadami, `dist/`, `tsx` yoki loader yo'q; game-server (Phase 6) ham shunday ishlaydi.
  - Shartlar (har biri avtomatik himoyalangan):
    - relative importlar mavjud `.ts` faylni nomlaydi (`./config/index.ts`, `./aim.ts`) — `check:boundaries` (`explicitTsImports`);
      `allowImportingTsExtensions` (`tsconfig.base.json`, `noEmit`);
    - faqat o'chiriladigan TS sintaksisi (enum, namespace, parameter properties yo'q) — packages'da `erasableSyntaxOnly`;
    - `npm run check:node` (`scripts/check-node-import.mjs`, `verify` ichida): uchala package'ni oddiy Node'da import qiladi,
      Rapier WASM bilan xaritada 1 s yurish, o'q nuri va zarar modelini ishga tushiradi.
  - Next.js (`next build` / `next dev`) va Vitest `.ts` importlarni o'zgarishsiz qabul qiladi (tekshirildi: build, e2e 54/54 ikkala rejimda).
- **Sabab:** kod bir joyda va bir shaklda — client bundler orqali, server Node orqali, sinxronlanadigan `dist/` yo'q; qo'shimcha dependency yo'q.
- **Rad etilgan:** (a) `tsc`/`tsup` bilan `dist/` + export shartlari — ikki nusxa, dev'da build kerak; (b) `tsx` — qo'shimcha
  dependency va server'da loader; Node'ning o'zi yetarli.
- **Cheklov:** Node type stripping `node_modules` ichidagi `.ts` ni qabul qilmaydi; workspace symlink real yo'lga (`packages/…`)
  ochiladi, shuning uchun ishlaydi. Packages npm'ga nashr qilinsa, build qadami kerak bo'ladi (hozir `private`).

## D-032 — Nonce'li Content Security Policy va dinamik render (BR-015)
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi
- **Qaror:** CSP `apps/web/src/proxy.ts` da har so'rovga yangi nonce bilan (Next.js 16 qo'llanmasi "Adding a nonce with Proxy").
  `script-src 'self' 'nonce-…' 'strict-dynamic' 'wasm-unsafe-eval'` (+ dev'da `'unsafe-eval'`) — inline skript nonce'siz ishlamaydi.
  `style-src` da `'unsafe-inline'` qoladi: server HTML'dagi `style` atributlari (React, framer-motion, R3F canvas) nonce ola olmaydi.
  Barcha sahifalar dinamik (`await connection()` root layout'da) — Next nonce'ni faqat render paytida qo'ya oladi.
- **Sabab:** XSS bo'lsa ham begona inline skript bajarilmaydi. Narxi — sahifalar statik emas (har so'rovda SSR, CDN keshi yo'q);
  sahifalar kichik (menyu, o'yin qobig'i), multiplayer uchun Node server baribir kerak (Phase 6).
- **Rad etilgan:** SRI (`experimental.sri`, statik qoladi) — sinab ko'rildi: App Router sahifasida 6 ta inline skript (`self.__next_f`)
  integrity'siz qoladi, `'unsafe-inline'` siz o'yin yuklanmaydi; nonce'siz CSP (0.1.1 holati) — inline skriptlarga ochiq.
- **Himoya:** `csp.test.ts` (direktivalar), e2e (har skriptda nonce, har so'rovda yangi nonce, konsolda CSP xatosi yo'q).

## D-033 — Granatalar: portlovchi, ko'r qiluvchi, tutun
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (TASK 009, 0.5.0)
- **Qaror:**
  - Qurol union'iga `grenade` turi (`effect`: `explosive` / `flash` / `smoke`). Original nomlar (D-009): **Guldurak HE** (×1),
    **Chaqin FB** (×2), **Tuman SG** (×1). Hammasi slot 4 da: 4 — tanlangan tur (qolgani bor bo'lsa), 4 ni qayta bosish — keyingi tur.
  - Otish: tugma bosilganda cheka tortiladi (`grip`), hamma tugma qo'yib yuborilganda otiladi; chap — kuchli (15 m/s), o'ng —
    yumshoq (7 m/s), ikkalasi — o'rtacha. Yo'nalish — qarash + 6° yuqoriga, o'yinchi tezligi qo'shiladi. Granata ko'zdan 0.3 m
    oldinda paydo bo'ladi (devor yaqin bo'lsa, undan oldinda). Tur tugasa — otish harakatidan keyin keyingi tur, hech narsa qolmasa
    — oldingi qurol. Cheka tortilgan holda qurol almashtirilsa, granata qo'lda qoladi (sarflanmaydi).
  - Snaryad — Rapier dinamik shar, CCD bilan, faqat dunyodan sakraydi (`createProjectile`). Portlash: HE/flash — fitil 1.6 s;
    smoke — kamida 1 s dan keyin tezlik ≤ 0.4 m/s bo'lganda, eng kechi 6 s. `killY` dan pastga tushgan granata portlamaydi.
  - HE: zarar markazda 98, radius 7 m da chiziqli 0 gacha; nishonning ko'krak markaziga ko'rish chizig'i (`lineOfSight`, faqat
    statik dunyo) bo'lmasa zarar yo'q; zirh `chest` zonasi bo'yicha (pen 0.5). O'yinchiga o'z granatasidan zarar yo'q — o'yinchi
    HP'si hali yo'q (Phase 5).
  - Flash: ko'rlik = `maxBlindSeconds` (4 s) × masofa omili (22 m da 0) × burchak omili (qarash yo'nalishidan 55° ichida 1, orqada
    0.15); ko'rish chizig'i bo'lmasa 0. Oq ekran oxirgi 1.2 s da so'nadi; yangi kuchsizroq flash uzoqroq ko'rlikni qisqartirmaydi.
  - Smoke: radius 3.6 m, 15 s; 1.2 s da o'sadi va oxirida shuncha vaqtda yupqalashadi. Bulut shaffof emas (ko'rinishni to'sadi);
    o'q tutundan o'tadi (janr odati), bot'lar ko'rishi Phase 5 da shu hajmni hisobga oladi.
  - Mashq: portlagan granata egasiga qaytadi (`refillGrenades`, standart true).
  - Render: uchayotgan granata (aylanadi), olov shari (HE to'q sariq, flash oq), tutun — bitta `InstancedMesh` dagi shaffof
    bo'lmagan bo'laklar (`smokeModel.ts`, deterministik, o'rtasi yopiq — test). Soya tashlamaydi (D-027). Oq ekran — DOM overlay, har
    kadr runtime'dan (`FlashOverlay`), HUD store'siz. Qo'ldagi granata modeli va otish/yumshoq otish animatsiyasi.
- **Rad etilgan:** tugma bosilganda darhol otish (janrda cheka tortib, qo'yib yuborganda otiladi; aniq nishonlash uchun kerak);
  tutunni sprite/partikl bilan chizish (shaffof, ko'rinishni ishonchli to'smaydi, tartiblash muammosi); portlash uchun point light
  (yorug'lik soni o'zgarsa shader qayta kompilyatsiya, D-027).
- **Himoya:** `game-logic` unit testlari (otish holati, turlar, zarar/ko'rlik/tutun formulalari, portlash sharti), `lineOfSight`
  fizika testi, runtime integratsiya testlari (devor orqasida HE zarari va flash yo'q, qarash burchagi, tutun hayoti, qaytarish),
  `smokeModel.test.ts`, e2e (portlash, oq ekran, tutun, skrinshotlar).

## D-034 — Raundlar: sof holat mashinasi, nishonlarga qarshi rejim
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (TASK 010, 0.6.0; Phase 3 bo'linishiga foydalanuvchi "davom et" dedi)
- **Qaror:**
  - Raund qoidasi — sof funksiya `stepMatch(state, { alive }, rules, dt)` (`game-logic/rules`), vaqt butun tick'larda (client va
    kelajakdagi server bir xil hisoblaydi). Fazalar: `freeze` → `live` → `roundEnd` → (`freeze` …) → `matchEnd`. Bomba holatlari — TASK 011.
  - G'alaba: hujumchilar qolmasa — himoyachilar (ikkala tomon bir tick'da yiqilsa ham); himoyachilar qolmasa — hujumchilar; vaqt
    tugasa — himoyachilar. Raund oxirida o'ldirish natijani o'zgartirmaydi. Muzlatishda hech narsa hal bo'lmaydi.
  - Hisob guruh (`Squad` 0/1) bo'yicha: tomonlar almashganda guruh hisobini saqlaydi (`swapped` — `round > halftimeAfterRound`).
    Match `roundsToWin` (15 dan 8) ga yetganda yoki `maxRounds` tugaganda tugaydi; juft formatda teng bo'lsa — durang.
  - Config (`shared/config/rules.ts`): muzlatish 5 s (xarid TASK 012 da qo'shiladi), raund 115 s, raund oxiri 5 s, D-017 formati.
  - Nishonlarga qarshi rejim (`/play?mode=rounds`, `TARGET_ROUNDS_RULES`): o'yinchi — 0-guruh, doim hujumchi; nishonlar — himoyachilar.
    Tomon almashmaydi: nishonlarning maqsadi yo'q, himoyada vaqtni kutish bilan yutilardi. O'yinchi tirik hisoblanadi (HP'si Phase 5 da).
  - Runtime: muzlatishda yurish/sakrash va otish/prizma/cheka bloklanadi (input baribir o'qiladi — muzlatishda bosilgan tugma
    keyin otmaydi), qarash va cho'kish bor. Raundda nishon qayta turmaydi; yangi raund (`roundStart`) — o'yinchi spawn'da, yangi
    qurollar va granatalar, hamma nishon to'liq HP/zirh bilan, uchayotgan granata va tutun yo'qoladi. Granata raund ichida qaytarilmaydi.
  - Match o'yinchi birinchi marta o'yinga kirganda (pointer lock) boshidan boshlanadi — simulyatsiya menyu ostida ham ishlaydi (D-027),
    aks holda 1-raund menyu o'qilayotganda o'tib ketardi (e2e mutatsiya bilan tasdiqlandi). Keyin Esc bilan menyu ochilsa ham soat
    yuradi (multiplayer'dagidek). Pauza menyusida "Qaytadan boshlash" (`restartMatch`).
  - HUD: hisob (Siz · tomon), raund N/15, taymer (oxirgi 10 s qizil), raund/match natijasi yozuvi; faza o'zgarganda HUD darhol
    yuboriladi, soniyalar butun (React render sekundiga bir marta).
- **Rad etilgan:** Phase 5 (bot'lar) ni oldinroq olish — raund qoidasini bot'larsiz ham to'liq sinash mumkin, bot'lar keyin shu
  mashinaga ulanadi; raund vaqtini float'da sanash (mashinalar orasida tick farqi); menyuda soatni to'xtatish (multiplayer'da bo'lmaydi).
- **Himoya:** `match.test.ts` (9), `config.test.ts` (qoidalar validatori), runtime integratsiya testlari (5: muzlatish, g'alaba va
  2-raund — nishonga o'q yana tegadi, vaqt va match oxiri + qaytadan boshlash, granatalar), e2e (8 tekshiruv). Mutatsiyalar 9/9 qizil.

## D-035 — Bomba: sof holat, raund taymerini almashtiradigan fuse, nishonlarga qarshi qo'yish
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (TASK 011, 0.7.0)
- **Qaror:**
  - Bomba — qurol katalogidagi buyum (`kind: 'bomb'`, slot 5, Zilzila Z-1, original nom D-009): tanlash, tortish vaqti, HUD va kill
    feed qurol tizimidan keladi; `stepWeapons` uni faqat ushlab turadi. Qo'yish, tashlash, olish, defuse — raund qoidasi
    (`game-logic/rules/bomb.ts`, sof, tick bilan): `stepPlant`, `stepDefuse`, `dropBomb` / `canPickUpBomb` / `pickUpBomb`.
  - Qo'yish: bomba qo'lda, tortib bo'lingan, chap tugma bosib turilgan, oyoq saytda, yerda va raund `live` — `plantSeconds` (3 s)
    davomida; biri buzilsa progress noldan. Qo'yayotganda o'yinchi joyida turadi (yurish/sakrash bloklanadi, qarash bor). Bomba
    oyoq ostiga qo'yiladi, qo'ldan chiqadi (oldingi qurol tortiladi).
  - Fuse raund taymerini almashtiradi (`MatchRulesConfig.bombSeconds`, 40 s): `stepMatch` `planted` fazasi. Unda: defuse —
    himoyachilar (avval tekshiriladi), himoyachilar yiqilsa — hujumchilar, fuse tugasa — hujumchilar (`detonation`); hujumchilar
    yiqilishi endi ahamiyatsiz. Oxirgi tick'da tugagan qo'yish hisoblanadi; o'sha tick'da himoya yiqilsa — eliminatsiya g'alabasi.
  - Portlash: `explosion` (500, 18 m, chiziqli), devor to'smaydi (granatadan farqli — bomba katta, sayt atrofini butunlay qamraydi);
    zirh `armorPenetration` 0.5 bilan (D-029 qoidasi: zirh hamma narsadan qisman saqlaydi). Natija allaqachon hal bo'lgan.
  - Bombsite — xaritada o'q bo'yicha tekislangan quti (`MapDefinition.bombsites`), tekshiruv sof `bombsiteAt` (fizika sensori emas:
    server va testlar fizikasiz hisoblaydi, natija bir xil). Yerdagi belgi uchun pol balandligi nur bilan topiladi.
  - Tashlash (G, faqat qo'ldagi bomba): ko'rish yo'nalishida `dropSpeed` bilan fizik snaryad; tashlagan o'yinchi `pickupDelaySeconds`
    (1 s) olib bo'lmaydi, keyin oyog'i `pickupRadius` (1 m) ichida bo'lsa o'zi oladi (qo'lga emas, slotga).
  - Nishonlarga qarshi: o'yinchi doim hujumchi va bombachi; defuse runtime'ga ulanmagan (himoyachilar — bot'lar, Phase 5); defuse
    kit — TASK 012 (xarid).
- **Rad etilgan:** bombani `stepWeapons` ichida qo'yish (sayt — dunyo holati, qurol tizimi uni bilmasligi kerak); sensor collider
  (fizikasiz sof tekshiruv yetadi); portlashni devor bilan to'sish (bomba sayt atrofini to'liq qamrashi kerak); qo'yishni harakat
  bilan uzish (janrda qo'yayotgan o'yinchi to'xtaydi — tasodifiy siljish progressni o'chirmaydi).
- **Himoya:** `bomb.test.ts` (11), `match.test.ts` (+6), qurol testlari (+3), xarita validatori, runtime integratsiya testlari (8),
  e2e (13 tekshiruv: yurish, tashlash/olish, qo'yish, portlash, 2-raund). Mutatsiyalar 15/15 qizil.

## D-036 — CLAUDE.md qonuni kod bilan: Claude Code hook'lari
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (AIOS D128: matnli qoida ikkinchi marta buzilsa — kodda to'siq)
- **Qaror:** `.claude/settings.json` (repo'da) uchta hook, hammasi `scripts/hooks/doc-law.mjs`:
  - `SessionStart` (startup, resume, clear, compact) — sessiya jurnalini nolga tushiradi, qonun va o'qish tartibini kontekstga qo'yadi;
  - `PostToolUse` `Read` — qonundagi 12 hujjatdan biri o'qilsa, o'qilgan qatorlar oralig'ini jurnalga yozadi (bo'laklar qo'shiladi;
    Read natijasidagi `startLine`/`numLines`/`totalLines` so'ralgan `offset`/`limit` dan ustun);
  - `PreToolUse` `Bash|Edit|Write|NotebookEdit` — 12 tasi oxirigacha o'qilmaguncha exit 2 (blok, sababi va tartibi bilan).
  - Jurnal — sessiya id bo'yicha `$TMPDIR/claude-doc-law/<id>.log`, faqat qo'shib boriladi (parallel Read hook'lari bir vaqtda
    ishlaydi). O'qilgan hujjat keyin o'ssa ham o'qilgan hisoblanadi. Skript xato bersa yoki kirish buzuq bo'lsa — ruxsat (exit 0);
    skriptning o'zi va hook sozlamasini Edit/Write bilan tuzatish doim ochiq (Bash orqali emas).
- **Sabab:** qonun (CLAUDE.md, 2026-12-16) bir kunda ikki marta kontekst siqilgandan keyin bajarilmadi — xulosadagi "davom et"
  ko'rsatmasi qonundan ustun qo'yildi (AIOS `XATOLAR.md`). Eslatma yetmadi, shuning uchun harakat texnik jihatdan bloklanadi.
- **Rad etilgan:** faqat eslatma (SessionStart matni) — ikki marta yetmagani ko'rindi; global (`~/.claude/settings.json`) hook — qoida
  shu repo'niki, boshqa loyihalarda har Bash'ga ortiqcha jarayon; bitta JSON state fayli — parallel Read'larda o'qish yo'qolardi
  (5/5 sinovda 1–2 ta, test bilan tasdiqlandi va tuzatildi).
- **Himoya:** `npm run test:hooks` (`verify` ichida): 11 test (tartib, siqilish, qisman o'qish, natija vs so'rov, o'sgan fayl, boshqa
  fayl/tool/sessiya, tuzatish yo'li, CLI exit kodlari, parallel o'qish, eski format); mutatsiyalar qizil. Jonli: shu sessiyada hook
  Edit va Bash'ni blokladi, 12 hujjat o'qilgach ochdi.
- **Cheklov:** faqat Claude Code; Codex/Antigravity uchun qoida matnda (`AGENTS.md`, `AGY.md`).

## D-037 — Pul iqtisodi, xarid menyusi, scoreboard
- **Sana:** 2026-12-16 · **Holat:** Qabul qilindi (TASK 012; foydalanuvchi: "go")
- **Qaror:**
  - Iqtisod — config (`shared/config/economy.ts`, `DEFAULT_ECONOMY_CONFIG`) va sof funksiyalar (`game-logic/economy`): client va
    kelajakdagi server bir xil hisoblaydi (D-007: pul serverda). Qiymatlar original (D-009): boshlang'ich 1000, maksimum 12 000;
    kill mukofoti qurol turiga qarab (avtomat 250, snayper 150, to'pponcha 350, pichoq 1200, granata 350, bomba 0); raund g'alabasi
    sababiga qarab (eliminatsiya / vaqt 3000, portlash / zararsizlantirish 3300); mag'lubiyat 1500 + har ketma-ket mag'lubiyat uchun
    450 (4 qadamgacha, eng ko'pi 3300), g'alabada seriya nolga tushadi; bombani qo'ygan o'yinchiga 250; bomba qo'yilgan, lekin raund
    boy berilsa hujumchilarga +700. Zirh 600, dubulg'a +350 (to'liq zirh bo'lsa faqat dubulg'a narxi), defuse kit 300 (faqat himoyachi).
  - "Raundlar" rejimi to'pponcha (Qalqon P-9) + pichoq bilan boshlanadi (`ROUNDS_START_LOADOUT`), qolgani pulga. O'yinchi o'lmaydi
    (HP — Phase 5), shuning uchun qurollar raunddan raundga saqlanadi: raund boshida o'q otuvchi qurollar to'ladi (magazin + zaxira),
    ishlatilgan granata qaytmaydi. "Qaytadan boshlash" va tomon almashishi — boshlang'ich pul va loadout. Mashq rejimida iqtisod yo'q.
  - Xarid faqat o'z jamoasining buy zone'ida (`MapDefinition.buyZones`, bombsite kabi sof AABB, fizika sensori emas) va muzlatish +
    jonli raundning birinchi `buyTimeSeconds` (20 s) ichida; bomba qo'yilgach yopiq. Narx — `WEAPONS[*].price`.
  - Xarid menyusi klaviaturada: B ochadi/yopadi, ochiq paytda 1–5 qurol slotini emas, menyu bandini sotib oladi (pointer lock
    saqlanadi, qarash va otish ishlaydi). Ro'yxat `BUY_MENU` (≤ 5 band, tekis): Lochin AR-7, Burgut SR-1, Guldurak HE, Chaqin FB,
    Tuman SG. Xarid qilingan qurol qo'lga olinadi; slotdagi eski qurol almashtiriladi (yerga tashlash va olish — keyin). Granata +1,
    `maxCarry` gacha. Rad sabablari: pul yetmaydi, bor, to'la, jamoa, vaqt/joy. Menyu xarid yopilganda o'zi yopiladi.
  - Zirh, dubulg'a va defuse kit — config, qoida va testlar bor, menyuda yo'q: o'yinchiga zarar manbai (Phase 5) va himoyachi o'yinchi
    bo'lmaguncha ular hech narsa qilmaydi (MASTER_PROMPT §4.7).
  - Scoreboard: Tab bosib turilganda (raundlar rejimi) — hisob, raund, har o'yinchi/nishon qatori: o'ldirgan, o'lgan, tirik, pul
    (faqat o'z jamoasi). Match statistikasi "Qaytadan boshlash" bilan nolga tushadi.
- **Rad etilgan:** sichqoncha bilan bosiladigan menyu (pointer lock chiqadi → Esc menyusi bilan to'qnashadi, qayta qulflash klik
  talab qiladi); kill mukofoti har qurol uchun alohida (tur bo'yicha yetarli, keyin qo'shish oson); raund boshida o'q to'ldirmaslik
  (alohida "o'q sotib olish" kerak bo'lardi — janrning yangi avlodi kabi soddaroq); zirhni hozir menyuga qo'yish (ta'sirsiz tugma).
- **Amalga oshirildi (0.8.0):** runtime tick'ida menyular `stepWeapons` dan oldin (`stepMenus`: menyu ochiq bo'lsa raqam xaridga
  ketadi va qurol almashtirishga berilmaydi); raund oxirida ikkala guruh seriyasi yuradi (`payRound`), pul faqat o'yinchiga
  (nishonlarda pul yo'q); raund boshida tirik qolgan o'yinchiga `restockWeapons` (bomba faqat shu raundda o'yinchida bo'lsa).
  Scoreboard ochiq paytda markazdagi raund banneri yashirinadi (skrinshotda bir-biriga chiqqan edi).
- **Himoya:** `economy.test.ts` (18: pul, seriya, plant bonusi, buy time tick'lari, zona, narx, rad sabablari, `equipWeapon`,
  `restockWeapons`), `config.test.ts` (iqtisod va menyu validatorlari), runtime integratsiya testlari (7: start, menyu va xarid,
  zona, to'lovlar, qurol keyingi raundda, halftime, scoreboard), e2e (14 tekshiruv). Mutatsiyalar: game-logic 9/9, runtime 13/13
  qizil.

## D-038 — Xarita formati: tomonli spawn'lar, raund xaritasi qoidalari, xarita tanlash
- **Sana:** 2026-12-17 · **Holat:** Qabul qilindi (TASK 013, 0.9.0; Phase 4 bo'linishiga foydalanuvchi "davom et" dedi)
- **Qaror:**
  - `SpawnPoint.team` ixtiyoriy: berilmasa spawn ikkala tomonniki (erkin mashq xaritalari). `spawnsFor(map, team)` — tomonning
    spawn'lari va jamoasizlar, xarita tartibida. `supportsRounds(map)` — nishonli xarita (bot'largacha raqib — nishonlar, D-034).
  - **Saytli xarita = raund xaritasi**, validator (`validateMapDefinition(map, { combat, physics, rules })`, hammasi default
    config) talab qiladi: har spawn jamoali; har tomonga ≥ 1 spawn va ≥ 1 buy zone; spawn o'z tomoni zonasida (zona bo'lsa) va
    hech bir saytda emas; saytlar bir-birini, turli tomon zonalari bir-birini kesmaydi (bir tomon zonalari kesishishi mumkin);
    istalgan ikki spawn ≥ `minSpawnSpacing` (0.8 m — ikki kapsula + bo'shliq).
  - **BR-026 validatorda:** to'g'ri, to'qnashuvli qutining qirrasi = ust − uning ostidagi eng baland, o'zidan pastroq yuza
    (`contactTolerance` 5 sm ichida teng yuzalar bitta hisoblanadi). `autostepMaxHeight` (0.4) < qirra < `minObstacleHeight` (0.5)
    — xato. Ostida hech narsa bo'lmasa — tekshirilmaydi; aylantirilgan va ko'rinmas (clip) qutilar — o'z testlarida.
    Qiymatlar `shared/config/maps.ts` (`DEFAULT_MAP_RULES`, `validateMapRules` — physics config bilan moslik).
  - Runtime: o'yinchi spawn'i `spawnsFor(map, o'yinchi tomoni)[spawnIndex % n]`; mashqda va 1-raundda — hujumchi, tomon almashsa
    — himoyachilar spawn'i (va o'z zonasida xarid). Debug config'da `mapId` va `spawns`.
  - Xarita tanlash: registr `MAPS` / `MAP_IDS` / `DEFAULT_MAP_ID`; `/play?map=<id>&mode=rounds`. `map` yo'q — default xarita;
    noma'lum yoki bo'sh id (`__proto__`, katta harf ham) almashtirilmaydi — o'yinning o'z xato oynasi ("Bunday xarita yo'q"), hech
    narsa yuklanmaydi. Bosh menyuda registrdagi har xarita (nom va tavsif `uz.maps`, typecheck har xaritaga matn talab qiladi),
    "Raundlar" faqat `supportsRounds` xaritada. Esc panelida xarita nomi.
  - Training Yard: hujumchilar janubda (2 spawn), himoyachilar shimoli-sharqda (2 spawn, yuzi janubga) va ularning buy zone'i;
    **B sayti** sharqiy rampa platformasi ustida (oyoq platformada — ichida, yonidagi qumda — tashqarida).
- **Sabab:** Map 1 / Map 2 (TASK 014–015) va bot'lar (Phase 5) ikkala tomonni talab qiladi; xato xarita ma'lumotini o'yin emas,
  test ushlashi kerak (D-011); BR-026 o'lchov bilan tuzatib bo'lmaydi (KCC kapsula geometriyasi) — qoida bilan chetlab o'tiladi.
- **Rad etilgan:** noma'lum `?map=` da default xaritani ochish (eskirgan havola jimgina boshqa xaritaga olib boradi); xarita
  tanlashni pauza menyusida (o'yin ichida xarita almashtirish runtime'ni qayta yaratadi — menyudan yangi sahifa soddaroq);
  qirra qoidasini faqat hujjatda qoldirish (BR-026 — yangi xaritalarda takrorlanadi).
- **Himoya:** `maps.test.ts` (+9: registr, `spawnsFor`, raund qoidalari, qirralar), `config.test.ts` (+2), `economy.test.ts`,
  runtime integratsiya testlari (+2, 2 moslashtirildi: spawn, B saytiga qo'yish, halftime'da himoyachilar spawn'i), `playParams.test.ts`
  (4), `check:node` har xaritani tekshiradi, e2e (+4, 3 moslashtirildi). Mutatsiyalar: validator 12/12, runtime 3/3 (+1 ekvivalent) qizil.

## D-039 — Map 1 "Sarob": ASCII reja → binolar, yurish to'ri testlari, original layout
- **Sana:** 2026-12-17 · **Holat:** Qabul qilindi (TASK 014, 0.10.0; foydalanuvchi: "tasklarni davom etiir")
- **Qaror:**
  - **Layout (original, D-009):** 80 × 80 m shaharcha devor ichida. Spawn'lar diagonal: hujumchilar janubi-g'arbda, himoyachilar
    shimoli-sharqda. **A** — shimoldagi qal'a hovlisi: 2 m tosh minora (zinapoya bilan) va yashiklar; **B** — sharqdagi karvonsaroy:
    ayvon (ustunlar + tom), yashiklar, suv oxuri; markazda **bozor maydoni** (quduq, rastalar); g'arbda **uzun ko'cha** (A ga, > 40 m
    ochiq yo'lak); janubda **bozor ko'chasi** (B ga, karvonsaroy darvozasi orqali). Ko'rinishlar: tosh qal'a va devor, suvoqli uylar,
    xom g'isht (`adobe`) uylar va do'konlar, yo'l-yo'l soyabonlar (`cloth`). Mavjud o'yin xaritasidan nusxa yo'q — faqat janr
    tuzilmasi (2 sayt, mid, uzun yo'l).
  - **Binolar ASCII rejadan** (`maps/build.ts`, `layoutSolids`): 4 m katakli to'r, har belgi — blok turi (balandlik, ko'rinish, sirt).
    Bir xil belgilar ochko'z usulda to'rtburchaklarga birlashtiriladi (avval qator bo'yicha eni, keyin pastga) → kam quti (Sarob:
    20 bino qutisi, jami 71 solid, 70 ko'rinadigan). Qator uzunligi yoki noma'lum belgi — xato (throw). Id `${prefix}-${qator}-${ustun}`.
  - **Zinapoya** `stairsNorth` (`build.ts`): Training Yard'dagi bilan bir xil hisob — vizual pog'onalar (faqat eng yuqorisi to'qnashadi)
    + ko'rinmas clip ramp (D-023), testi bor (har pog'ona qirrasi ramp ustida).
  - **Yurish to'ri testlari** (`test/floorGrid.ts`, faqat test): 0.25 m to'r, ehtiyotkor — to'qnashuvli quti tagi bosh balandligidan
    past va usti autostep'dan baland bo'lsa to'sadi (kapsula radiusiga kengaytirilgan, aylantirilgan quti — o'rab turgan doira);
    Dijkstra (8 qo'shni, burchak kesmaydi). Qoidalar: har spawn ikkala saytga yetadi; **himoyachilar har saytga hujumchilar yo'lining
    ≤ 3/4 qismida yetadi** va hujumchi yo'li > 50 m (Sarob: A 24.5 / 67.4 m, B 34.6 / 65.0 m); uzun ko'cha ochiq; yerdagi nishonlarga
    yo'l bor; **tomga chiqib bo'lmaydi** — bino tomi > `minObstacleHeight` + 2 × sakrash, bino yonidagi (1 m) buyum tomdan
    sakrash + 0.3 m dan ko'proq past (xaritadan chiqish yoki tomdan otish yo'q).
  - Raund xaritasi (D-038): 5 + 5 spawn (1.5 m oraliq, o'z buy zone'ida), A 12 × 10 m, B 12 × 12 m, 5 nishon — A saytida (zirh +
    dubulg'a), minorada (zirh), bozorda, B saytida (zirh + dubulg'a), ayvonda (zirh); har nishonning HUD nomi `uz.hud.targetNames`
    da (test: har xaritaning har nishoni). Muhit: och osmon, qumli tuman 60–170 m, `shadowExtent` 60.
  - Draw call — har ko'rinadigan solid bitta mesh (TASK 015 gacha o'zgarmaydi). Bazaviy o'lchov e2e'da (WebGL `draw*` sanaladi):
    spawn'da Training Yard 45, Sarob 89; e2e chegara 400 (faqat portlashni ushlaydi).
- **Sabab:** xarita ma'lumot (D-011), shuning uchun uning "o'ynaladiganligi" ham test bilan tekshiriladi — brauzerga chiqmasdan
  yo'l, balans va tomga chiqish xatolari ushlanadi. ASCII reja binolarni o'qish va o'zgartirishni osonlashtiradi, qo'lda yozilgan
  koordinatalardagi tirqish/kesishish xatolarini yo'qotadi.
- **Rad etilgan:** har binoni qo'lda koordinata bilan yozish (Sarob'da ~20 bino, xatolar ko'p); tashqi muharrir/format (glTF, Tiled)
  — hozir dependency va import kodi kerak, keyin qayta ko'riladi; yurish to'rini runtime navmesh sifatida ishlatish — faqat test
  uchun ehtiyotkor model, bot navigatsiyasi (Phase 4/5) alohida.
- **Himoya:** `mapBuild.test.ts` (to'r → qutilar, qamrov, xato kirish, zinapoya), `maps.test.ts` (+6 Sarob), runtime integratsiya
  testlari (+5, real Rapier: spawn, uzun ko'cha → A, bozor ko'chasi → B, minora zinapoyasi, A va B ga bomba), `uz.test.ts` (2),
  `check:node` (Sarob validatori), e2e (+8). Mutatsiyalar qizil: uzun ko'chani yopish (to'r + runtime "stuck"), qal'a shimolidagi
  o'tishni yopish (himoyachilar 65.9 m — balans testi), shop yonida 2.4 m yashik (tom testi), nishon nomini o'chirish (`uz.test`).

## D-040 — Statik xarita birlashtirilgan mesh'larda; Map 2 "Sohil"; istalgan yo'nalishdagi zinapoya va tom plitasi
- **Sana:** 2026-12-17 · **Holat:** Qabul qilindi (TASK 015, 0.11.0; foydalanuvchi: "xali ochiq tasklar bor shularni qilishni boshla")
- **Qaror:**
  - **Performance:** xaritaning ko'rinadigan qutilari `(look, castShadow)` bo'yicha guruhlanadi va har guruh bitta `BufferGeometry`
    ga birlashtiriladi (`apps/web/src/game/render/mapMesh.ts`, `buildMapMeshes`, three `mergeGeometries`). Har quti avval o'z
    world-UV geometriyasi bilan quriladi (`createWorldUvBox` — tekstura plitkasi o'zgarmaydi), keyin pozitsiya va aylanish (Euler
    XYZ — fizika bilan bir xil) cho'qqilarga "pishiriladi". Ko'rinmas qutilar (clip ramp) kirmaydi; `ground` soya tashlamaydi
    (`NO_SHADOW_CAST`), soya qabul qiladi. Guruh chegaralari (bounding box/sphere) hisoblanadi. `MapView` har guruhga bitta
    `<mesh name="map-<kalit>">`, material ko'rinish bo'yicha. Natija (e2e, spawn'da): draw call/kadr **Training Yard 45 → 24,
    Sarob 89 → 29**, Sohil 30. E2E chegarasi 400 → **50** (`MAX_DRAW_CALLS_PER_FRAME`) — har quti yana alohida chizilsa qizil bo'ladi.
    Statik shadow map (D-027) o'zgarmadi: Sarob spawn skrinshoti 0.10.0 dagi bilan bir xil.
  - **Zinapoya istalgan yo'nalishda:** `stairs({ climb: 'north' | 'south' | 'east' | 'west', x, z, … })` (`maps/build.ts`) —
    D-023 dagi hisob (vizual pog'onalar + ko'rinmas clip ramp) aylantirilgan; `x, z` — eng pastki pog'ona old qirrasining o'rtasi.
    `stairsNorth` qoladi (Sarob o'zgarmagan) va `stairs({ climb: 'north' })` ga teng (test).
  - **Tom plitasi:** ASCII reja bloki (`LayoutBlock.roof`) bino ustiga shu izdagi plita qo'shadi (`<id>-roof`, o'z ko'rinishi bilan).
  - Yangi ko'rinishlar (`SolidLook`): `whitewash` (oq suvoq), `roofTile` (cherepitsa), `cobble` (tosh yo'l), `shutter` (bo'yalgan
    darcha/eshik) — protsedural teksturalar (D-016), roughness/metalness `MapView` da.
  - **Map 2 "Sohil" (original, D-009):** 72 × 88 m qirg'oq qishlog'i, tosh qoyalar ichida (9 m). Hujumchilar janubda, himoyachilar
    shimolda (5 + 5 spawn). **A** — shimoli-sharqdagi bandargoh: 2 m yuk supasi (g'arbdan sharqqa chiquvchi zinapoya), konteyner, past
    devor; **B** — g'arbdagi zaytun hovlisi: juvoz, bochkalar, yashiklar; markazda **maydon** (gulzor, arava); sharqda **sohil yo'li**
    (uzun yo'lak, 51 m ochiq); orasida 4 m li tor ko'chalar. Uylar 7 m va 5 m, oq suvoq, cherepitsa tom plitasi (0.3 m); omborlar
    6 m suvoq. Darcha va eshiklar — faqat vizual (`collision: false`, 8 sm, devorga yopishgan — test). Yer — tosh yo'l, sirt `concrete`.
    Yurish to'ri (D-039 qoidalari): A — hujumchilar 64.4 m, himoyachilar 29.7 m; B — 57.7 / 26.7 m (nisbat 0.46 ≤ 0.75).
    5 nishon: A saytida (zirh + dubulg'a), supada (zirh), maydonda, B saytida (zirh + dubulg'a), zaytunzorda (zirh).
- **Sabab:** 0.10.0 da har quti alohida draw call edi (Sarob 89) — Map 2 va keyingi xaritalar bilan chiziqli o'sardi; birlashtirish
  bir marta, yuklanganda, o'yin sikliga xarajatsiz. Sohil uchun zinapoya boshqa yo'nalishda va tom ko'rinishi kerak edi — umumiy
  yordamchilar, qo'lda koordinata emas (D-039 usuli).
- **Rad etilgan:** `InstancedMesh` — qutilar o'lchami har xil va UV dunyo koordinatasida, instancing uchun shader o'zgarishi kerak;
  birlashtirish soddaroq va yetarli. Butun xaritani bitta mesh qilish — ko'rinishlar har xil material. Qiya (ikki tomonli) tom —
  tomga chiqib bo'lmaydi (D-039 qoidasi), ko'chadan plita yetarli ko'rinadi, aylantirilgan quti yurish to'rini ehtiyotkor qiladi.
  Darchalarga collision — devordan 8 sm chiqqan to'siq kapsulani ilib qoladi.
- **Cheklov:** birlashtirilgan guruh bitta frustum culling birligi — ekrandan tashqaridagi uchburchaklar ham GPU'ga ketadi (xarita
  kichik: Sohil ~2.5 ming cho'qqi). Xarita o'zgarmas deb hisoblanadi; buziladigan/harakatlanuvchi buyumlar alohida mesh bo'ladi.
- **Himoya:** `mapMesh.test.ts` (7: har xaritada guruhlar, har ko'rinadigan quti bir marta, cho'qqilar soni, chegaralar, aylanish,
  UV, yer soya tashlamaydi), `mapBuild.test.ts` (+6: tom plitasi, 4 yo'nalish — old qirra, ramp tekisligi, normal), `maps.test.ts`
  (+8 Sohil: registr/validator, yo'llar, balans, sohil yo'li, tor ko'chalar, nishonlar, tom qoidasi, tom plitalari, darchalar),
  runtime integratsiya testlari (+5, real Rapier: spawn, sohil yo'li → A, mid → B, supaga sharqqa zinapoya, A va B ga bomba),
  `check:node` (Sohil validatori), e2e (+7). Mutatsiyalar qizil: aylanish e'tiborsiz, soya bayrog'i e'tiborsiz, ko'rinmas quti
  kiritilsa (3/3); sharq og'ishi teskari (1 test), iz o'qlari almashsa (5 test); eshik noto'g'ri tomonda, `h` blokda tom yo'q, sohil
  yo'lida yashik (3/3); runtime — zinapoya og'ishi teskari, sohil yo'li to'silsa ("stuck at … z 14.87") (2/2).

## D-041 — Ovoz: runtime hodisalari + protsedural Web Audio sintez
- **Sana:** 2026-12-18 · **Holat:** Qabul qilindi (TASK 016, 0.12.0; foydalanuvchi: "tasklarni davom et", navbat S-009 da belgilangan)
- **Qaror:**
  - **Hodisalar runtime'da, ovoz brauzerda.** `GameRuntime` (React'siz) tick ichida nima ovoz chiqarishini yozadi — `SoundEvent`
    (tur, `seq`, `tick`, joy: dunyoda yoki `null` — o'yinchining o'zi/signal) — halqa buferga (`AudioConfig.soundBuffer`, 128);
    brauzer har kadr `soundsSince(seq, visit)` bilan o'qiydi (uzoq to'xtashda eng eskilari yo'qoladi). Node testlari ovozsiz
    hodisani tekshiradi; kelajakda server shu hodisalarni boshqa o'yinchilarga yuboradi (D-007).
  - Hodisalar: qadam (yurilgan masofa bo'yicha, `strideMeters` 1.6 m, birinchisi yarim qadamdan keyin; sirt bo'yicha; cho'kkanda va
    `footstepMinSpeed` (2.5 m/s) dan sekin — jim, holat bo'yicha ham), sakrash/qo'nish (≥ 3 m/s), otish (qurol bo'yicha), bo'sh
    magazin, reload boshi/oxiri, qurol olish, prizma (faqat o'yinchi bosganda, bolt qaytishida emas), pichoq, o'q tegishi (dunyoda —
    nuqtada, sirt bo'yicha; nishonga — tasdiq: zirh/dubulg'a, bosh, o'ldirish), granata (cheka — bir tick'dagi tez bosishda ham,
    otish, sakrash — tezlik keskin o'zgarsa, portlash), bomba (qo'yish boshi, qo'yildi, "pip", tashlash, olish), raund (boshlanish,
    jonli, natija, match), xarid (menyu, sotib olish, rad).
  - **Bomba "pip"i** fuse oxiriga tomon tezlashadi (`bombBeepPeriod`: 1 s → 0.2 s chiziqli), yerdagi bomba chirog'i shu "pip" bilan
    yonadi (`BombPose.beepAge/beepPeriod`) — ko'rinish va ovoz bir manbadan.
  - **Sintez faqat `apps/web/src/game/audio`:** `recipes.ts` — har hodisaning retsepti (sof ma'lumot: oscillator/oq shovqin qatlamlari,
    filtr, envelope, balandlik; Node'da test), `mix.ts` — ovozlar chegarasi (`VoicePool`, `maxVoices` 24, muhim ovozlar — portlash,
    bomba, raund signallari — doim chaladi), master balandlik (`masterGain`: sozlama × menyu ochiq bo'lsa `menuVolumeScale` 0.25),
    quloq yo'nalishi (`listenerAxes`, D-008); `SoundEngine.ts` — Web Audio: umumiy shovqin buferi, `BiquadFilter`, envelope,
    dunyodagi ovozlar `PannerNode` (equal-power, inverse masofa: `refDistance` 3, `maxDistance` 60, `rolloff` 1.1), limiter
    (`DynamicsCompressor`). Fayl yo'q, AudioWorklet yo'q (modul skripti CSP'ga tegadi, D-032). `SoundSystem` (R3F, `FirstPersonCamera`
    dan keyin) har kadr listener'ni kameraga qo'yadi va yangi hodisalarni chaladi. `game/audio` — React/three'siz yadro
    (`check:boundaries`).
  - **Brauzer qoidasi:** `AudioContext` faqat foydalanuvchi harakatidan keyin — o'yin konteyneridagi birinchi `pointerdown`/`keydown`
    (va "O'ynash") uni yaratadi; undan oldingi hodisalar o'tkazib yuboriladi (o'yin ovozni kutmaydi), konsolda autoplay ogohlantirishi
    yo'q. Menyu ochiq — o'yin davom etadi (D-027, D-034), ovoz pasayadi.
  - **Sozlama:** `UserSettings.volume` (0–1, Zod, default 0.7, qadam 0.05), Esc panelida slayder ("o'chiq" — 0); slayder qo'yib
    yuborilganda qisqa namuna ovozi menyu pasaytirishisiz (haqiqiy balandlik). Ovozlar dizayni original (D-009): qurol ovozi
    `WEAPON_SOUNDS` (TASK 017 da yangi qurol ovozsiz kompilyatsiya bo'lmaydi), sirtlar `SURFACE_SOUNDS` (`shared/config/audio.ts`).
- **Sabab:** hodisa runtime'da bo'lsa, ovoz React render'iga bog'lanmaydi, testlanadi va server/multiplayer'ga o'tadi; protsedural sintez
  tashqi asset va litsenziya muammosisiz (D-009, D-016 ruhida), har ovoz bir xil bo'lmaydi (`seq` dan deterministik og'ish).
- **Rad etilgan:** callback'lar (`onSound`) — tick ichida React/Web Audio chaqirilmasin, kadrda bir marta o'qish arzon; tayyor ovoz
  fayllari — litsenziya, yuklash, D-009; AudioWorklet — CSP; HRTF panner — og'irroq, equal-power yetarli; ovozni menyu ochilganda
  to'liq o'chirish — raund menyu ostida davom etadi, o'yinchi bombani eshitishi kerak.
- **Himoya:** `config.test.ts` (+5: validator, `bombBeepPeriod`, sozlama), runtime integratsiya testlari (11, real Rapier: qadamlar
  qum/beton, sprint, cho'kish — past chegara bilan ham, sakrash/qo'nish, o'q/tegish/zirh, reload/bo'sh/olish/pichoq, prizma,
  granata, tez bosishda cheka, bomba "pip"i va chirog'i, raund/xarid signallari, halqa bufer), `recipes.test.ts` (9), `mix.test.ts` (3),
  e2e (+8: klikdan oldin ovoz yo'q, klik ovozni yoqadi, otish/tegish, qadamlar, granata, menyuda pasayish, slayder + namuna,
  saqlanish, raund va bomba ovozlari). Mutatsiyalar qizil: runtime 5/5 (bittasi avval yashil edi — test kuchaytirildi), audio 6/6.
- **Avtomatik tekshirilmaydi:** tovush sifati, balans va 3D yo'nalish "hissi" — headless brauzer chaladi, lekin eshitib bo'lmaydi.

## D-042 — Barcha qurollar: arsenal, drobovik "pellet"lari, burst rejimi, kategoriyali xarid menyusi, jamoa qurollari
- **Sana:** 2026-12-26 · **Holat:** Qabul qilindi (TASK 017.1; foydalanuvchi: "ishni davom ettiraver", navbat S-009 da belgilangan)
- **Qaror:**
  - **Arsenal (original nomlar, D-009):** mavjud 3 ta o'q otuvchi + 8 ta yangi. Qiymatlar o'yin sinovida sozlanadi, hammasi
    `WEAPONS` da (D-028), har biri validator va ovozga ega:

    | Id | Nom | Tur (slot) | Jamoa | Narx | Zarar | Pen | Otish | Magazin | Asosiy farq |
    |---|---|---|---|---|---|---|---|---|---|
    | `qalqon_p9` | Qalqon P-9 | to'pponcha (2) | ikkalasi | 200 | 26 | 0.52 | semi, 0.16 s | 13/52 | boshlang'ich (o'zgarmaydi) |
    | `uchqun_p3` | Uchqun P-3 | to'pponcha (2) | ikkalasi | 400 | 24 | 0.50 | **burst 3** × 0.055 s, 0.45 s | 18/72 | bosishga 3 o'q |
    | `bars_d50` | Bars D-50 | to'pponcha (2) | ikkalasi | 700 | 55 | 0.90 | semi, 0.27 s | 7/35 | og'ir: dubulg'ali boshga bitta o'q |
    | `shamol_s5` | Shamol S-5 | PP (1) | ikkalasi | 1200 | 25 | 0.60 | auto, 0.075 s | 30/120 | tez, yurganda aniq, yaqin masofa |
    | `boron_s9` | Bo'ron S-9 | PP (1) | ikkalasi | 1500 | 29 | 0.65 | auto, 0.085 s | 25/100 | og'irroq PP |
    | `tofon_d12` | To'fon D-12 | drobovik (1) | ikkalasi | 1100 | 9 × 24 | 0.50 | semi, 0.85 s | 7/32 | **9 pellet**, 35 m, tez so'nadi |
    | `lochin_ar7` | Lochin AR-7 | avtomat (1) | **hujum** | 2700 | 32 | 0.77 | auto, 0.1 s | 30/90 | (mavjud) |
    | `sunqor_m4` | Sunqor M-4 | avtomat (1) | **himoya** | 3000 | 30 | 0.70 | auto, 0.09 s | 30/90 | aniqroq, dubulg'ali boshga 1 o'q emas |
    | `kalxat_sr2` | Kalxat SR-2 | snayper (1) | ikkalasi | 1800 | 78 | 0.85 | bolt, 1.2 s | 10/30 | yengil, tez yuradi, prizma 40°/18° |
    | `burgut_sr1` | Burgut SR-1 | snayper (1) | ikkalasi | 4600 | 115 | 0.97 | bolt, 1.45 s | 5/20 | (mavjud) |
    | `ajdar_mg1` | Ajdar MG-1 | pulemyot (1) | ikkalasi | 5000 | 31 | 0.75 | auto, 0.08 s | 100/200 | sekin, uzoq reload, katta tarqoqlik |

    Yangi kategoriyalar: `smg`, `shotgun`, `machinegun` (o'q otuvchi). Kill mukofoti tur bo'yicha (D-037): PP 550, drobovik 800,
    pulemyot 250 (avtomat 250, snayper 150, to'pponcha 350 — o'zgarmaydi).
  - **Drobovik — bir o'qda N "pellet"** (`FirearmDefinition.pellets`, `pelletSpreadDeg`): bitta tetik — bitta patron, N ta
    `ShotRequest` (bir xil `shotIndex`, `pellet` indeksi). Yo'nalish: o'qning umumiy og'ishi (inaccuracy, D-028) + har pellet'ning
    `pelletSpreadDeg` doirasidagi deterministik og'ishi `hashUnit(seed, shotIndex, 2 + 2p / 3 + 2p)` — `Math.random` yo'q.
    Zarar har pellet'ga alohida (masofa, zona, zirh — har biri o'q kabi). Runtime bitta o'qning pellet'larini **bitta zarba**
    sifatida bildiradi: har nishonga bitta hit marker / tegish ovozi / "oxirgi zarba" (yig'indi zarar), kill feed bir marta
    (o'ldirgan pellet bo'yicha), devorga tegish ovozi bitta (izlar har pellet'ga).
  - **Burst rejimi** (`fireMode: 'burst'`, `burst: { shots, intervalSeconds }`): bosish (edge) navbatni boshlaydi, o'qlar
    `intervalSeconds` oralig'ida tetik qo'yib yuborilsa ham chiqadi; navbatdan keyingi navbat `fireIntervalSeconds` dan keyin.
    Almashtirish, reload yoki magazin tugashi navbatni bekor qiladi. Holat `WeaponsState.burstQueue`.
  - **Jamoa qurollari:** `WeaponBase.team?` — berilsa faqat shu tomon sotib oladi (`buyRefusal` → `team`), menyuda boshqa tomonga
    ko'rinmaydi. Avtomatlar jufti: hujum — AR-7, himoya — M-4. Hozir o'yinchi raundlarda doim hujumchi (D-034), shuning uchun M-4
    o'yinda faqat tomon almashadigan qoidalarda (runtime testlari) va mashqda; Phase 5 bilan to'liq ishlaydi.
  - **Xarid menyusi kategoriyalar bilan** (`BUY_MENU`: ≤ 5 kategoriya, har birida jamoa bo'yicha ≤ 5 band): 1 — To'pponchalar
    (P-9, P-3, D-50), 2 — Og'ir (D-12, MG-1), 3 — Pistolet-pulemyotlar (S-5, S-9), 4 — Miltiqlar (AR-7 | M-4, SR-2, SR-1),
    5 — Granatalar (HE, FB, SG). B — ochadi (kategoriyalar); raqam — kategoriya; raqam — xarid, keyin yana kategoriyalar (bir
    necha narsani tez olish: B 4 1, 5 1). Kategoriya ichida B — orqaga, kategoriyalarda B — yopish. Xarid tugasa o'zi yopiladi.
  - **Zirh, dubulg'a, defuse kit menyuga qo'yilmaydi** — D-037 sababi o'zgarmagan: o'yinchiga zarar manbai va himoyachi o'yinchi
    Phase 5 da (MASTER_PROMPT §4.7). Config, qoida va testlar tayyor; Phase 5 da 5-kategoriyaga qo'shiladi.
  - **Mashqda asosiy qurol tanlovi** barcha slot-1 o'q otuvchilari (AR-7, M-4, S-5, S-9, D-12, MG-1, SR-2, SR-1) — qurollarni
    pulsiz sinash uchun; `UserSettings.trainingPrimary` eski qiymatlari o'z kuchida.
  - **Ko'rinish va ovoz:** har o'q otuvchining o'z birinchi shaxs modeli (`VIEWMODEL_FOR_WEAPON: Record<WeaponId, …>` — yangi qurol
    modelsiz kompilyatsiya bo'lmaydi), har birining `WEAPON_SOUNDS` yozuvi (D-041). HUD: burst — o'q soni yonida "×3", drobovik —
    patronlar.
- **Sabab:** janrning to'liq arsenali (TASK 017), qurol faqat ma'lumot bo'lib qoladi; pellet va burst — `stepWeapons` ga kichik,
  sof, deterministik qo'shimcha (server bilan bir xil). 11 ta narsa 5 ta raqam tugmasiga sig'maydi — ikki bosqichli menyu klaviaturada
  qoladi (D-037 sababi: pointer lock saqlanadi).
- **Rad etilgan:** drobovikka bitta "keng" nur (zarar taqsimoti va masofa sezilmaydi); patronni bittalab solish (reload holat mashinasi
  murakkablashadi — butun magazin reload, keyin qayta ko'riladi); otish rejimini almashtirish tugmasi (har qurolning o'z rejimi
  yetarli); sichqoncha bilan bosiladigan menyu (D-037); yarim avtomat og'ir snayper (janrda balansni buzadi).
- **Bajarilishi:** 017.2 `shared` (turlar, katalog, menyu, validatorlar) → 017.3 `game-logic` + runtime (pellet, burst, jamoa,
  kategoriyali menyu, HUD) → 017.4 ko'rinish (modellar, ovozlar, menyu UI, mashq tanlovi) → 017.5 e2e, hujjatlar, 0.13.0.
- **Amalga oshirildi (017.2–017.3):** menyu `BUY_CATEGORIES` (`{ id, items }`, `buyCategoryItems(category, team)`,
  `validateBuyCategories`); tekis `BUY_MENU`/`validateBuyMenu` olib tashlandi. Menyu UI 017.3 ga olindi (HUD shakli o'zgardi). Runtime
  zarari ikki qadam: `applyHit` (HP/zirh, o'lim, kill puli) va `reportHit` (last hit, tegish ovozi, `onTargetHit`, `onKill`); o'qlar
  patron bo'yicha yig'iladi (`mergeHitReports`), pichoq va portlash — `damageTarget` (ikkalasi birga). Bo'sh kategoriya (tomon uchun)
  ochilmaydi. Disk ichida tekis: pellet radiusi `cone · sqrt(u)`.
- **Amalga oshirildi (017.4):** model qurol id'si bo'yicha (`VIEWMODEL_FOR_WEAPON`, `ViewmodelState.weaponId`; `category` maydoni
  olib tashlandi), granatalar bitta umumiy model; chaqnash stvol uchida (test). HUD `burstShots` ("×3"); drobovik magazini
  patronlarni sanaydi (alohida belgi kerak bo'lmadi). Mashq tanlovi `TRAINING_PRIMARIES` = barcha slot-1 o'q otuvchilari (test).
- **Amalga oshirildi (017.5, 0.13.0):** debug config `arsenal` — runtime'ning butun qurol to'plami `pellets` va `burstShots` bilan
  (`debugWeapon()`, loadout bilan umumiy): e2e 9 va 3 sonlarini nusxalamaydi (BR-024 ruhida). E2E har bo'limdan xarid va otadi (+9).
