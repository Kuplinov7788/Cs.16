# Next session — handoff

> Oxirgi yangilanish: 2026-12-16, S-006 yakuni (TASK 011, 0.7.0). Oldingi handoff'lar quyida "Tarix" bo'limida saqlangan.

## Keyingi vazifa
**Phase 3 — TASK 012: pul iqtisodi, xarid, scoreboard** (`task.md`). Rejani 012.x qadamlariga bo'lib boshlash:
- `shared`: iqtisod config (boshlang'ich pul, kill mukofoti qurol turiga qarab, raund g'alaba/mag'lubiyat, ketma-ket mag'lubiyat
  bonusi, plant bonusi, maksimum) — original qiymatlar (D-009); narxlar `WEAPONS[*].price` da bor; defuse kit (D-035 tayyor);
- `game-logic`: sof hamyon (raund natijasi, kill, plant → pul), xarid qoidasi (buy zone ichida, buy time ichida, slot band bo'lsa
  almashtirish, granata `maxCarry`); qurol raunddan raundga saqlanadi (o'lsa yo'qoladi — o'lim Phase 5);
- xarita: buy zone (spawn atrofi, sof AABB — bombsite kabi), `MatchRulesConfig.buyTimeSeconds`;
- UI: xarid menyusi (B), pul HUD'da, scoreboard (Tab); e2e.
- Ochiq savol (javob kutmaydi): D-017 (15 raund yoki MR15) — default config'da.

TASK 007 dan qolgan (Phase 5 bilan): o'yinchi HP/o'limi + spectator kamera, harakatlanuvchi hitbox'lar (har tick poza, cho'kish).

TASK 005 qoldig'i — yopildi (0.3.2): BR-003, BR-008 (D-031), BR-015 (D-032), BR-016. Ochiq faqat Low: BR-026 va uchinchi tomon.

## Boshlashdan oldin
1. `MASTER_PROMPT.md` §3 tartibida o'qi: `AI_MEMORY.md` → shu fayl → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
2. `npm install` (kerak bo'lsa), so'ng `npm run verify` — hammasi yashil bo'lishi kerak (oxirgi: 289/289 test, `test:hooks` 11/11, `check:node`, e2e 92/92 ikkala rejimda).
3. Brauzerda tekshirish: `npm run dev` → `http://localhost:3000/play`; avtomatik: `npm run build && npm run test:e2e`.

## Tuzoqlar (o'qimasdan kod yozma)
- Qonun to'sig'i (D-036): Bash/Edit/Write "QONUN … bloklandi" desa — ro'yxatdagi hujjatlarni Read bilan oxirigacha o'qi; har
  siqilishdan keyin qaytadan. Chetlab o'tma (to'siqni faqat buzilgan bo'lsa, `scripts/hooks/doc-law.mjs` orqali tuzat).
- Rapier: yangi collider'dan keyin `refreshQueries()` (D-022); yerda gravity push yo'q (D-020); spawn skin offset (D-021);
  zinapoyalar — clip ramp (D-023). Har tick: barcha `move()` → bitta `step()`.
- `shadows="percentage"` (D-024), `shadows={true}` emas.
- `apps/web/src/game/{runtime,input}` — React/three/zustand importsiz (`check:boundaries`, relative importlar ham tekshiriladi).
- Shadow map statik (D-027): qurol/granata/o'yinchi modeli soya tashlasa — `autoUpdate` ni qayta ko'r.
- Qurollar (D-028): balans — faqat `shared/config/weapons.ts`; spread deterministik (`hashUnit`), `Math.random` emas;
  hitscan — `castBullet` (`HitscanWorld`); yangi hitbox/clip'dan keyin `refreshQueries()`; granata: `createProjectile` (CCD).
- Qurol tezlik koeffitsiyenti harakatga ta'sir qiladi: tezlik testlari `speedScale` ni hisobga olsin (e2e snapshot'da bor).
- Nishon maketi `game/render/targetModel.ts` da, hitbox ichida turishi test bilan tekshiriladi; har nishon bitta mesh (draw call).
- Viewmodel (D-030): `Viewmodel.tsx` render'ni o'zi bajaradi (priority 1) — boshqa `useFrame(…, >0)` qo'shma, aks holda render
  ikki marta yoki tartibsiz bo'ladi. Yangi model qismi kameradan ≥ 0.1 m oldinda bo'lsin (test), aks holda ekranni to'sadi.
- React Compiler lint'i `useMemo` obyektini `useFrame` ichida o'zgartirishni taqiqlaydi: three resurslarini `useEffect` + `useRef`
  da yarat (`Viewmodel.tsx` namunasi).
- Granatalar (D-033): slot 4 bir nechta qurol id'sini ushlaydi (`slots[4]` — tanlangan tur, `grenades` — sonlar); yangi
  granata turi faqat `weapons.ts` ma'lumoti. Snaryadlar `updateGrenades()` da step'dan keyin o'qiladi.
- `test:e2e:dev` ikkinchi `next dev` ni ishga tushiradi: 3000-portda dev server ochiq bo'lsa "Another next dev server is already
  running" bilan yiqiladi — avval uni to'xtat (o'zing ochgan bo'lsa), keyin qayta ishga tushir.
- Raundlar (D-034): match o'yinchi birinchi kirganda boshlanadi (`GameShell` → `restartMatch`); rounds rejimida nishon faqat
  `resetRound` da turadi. Yangi holat (bomba, pul) qo'shsang — raund boshida tiklanishini `resetRound` da yoz va testda tekshir.
  Raund vaqti tick'larda (`ticksFor`), float emas.
- Bomba (D-035): o'yinchi qurollari `freshWeapons()` orqali (bomba yo'qolmasin); yangi qurol `kind` — `getDebugConfig` va
  viewmodel kategoriyasi typecheck'da qizil bo'ladi. Esc paneliga qator qo'shsang — BR-027 (720p skrinshot).
- `UserSettings` ga maydon qo'shilsa: `settingsStore` dagi `selectUserSettings` / `partialize` va `parseUserSettings` testlari ham.
- CSP nonce bilan `apps/web/src/security/csp.ts` + `src/proxy.ts` da (D-032): yangi tashqi resurs (font, CDN, WebSocket) qo'shilsa —
  shu yerda yangila; root layout'dagi `await connection()` ni olib tashlama (statik sahifada skriptlar bloklanadi, o'yin yuklanmaydi).
- E2E'da pointer lock'dan keyingi UI'ni darhol o'qima — `becomesVisible` / `waitForFunction` (BR-019).
- Packages oddiy Node'da (D-031): relative import doim mavjud `.ts` faylni nomlaydi (`./x/index.ts`), enum/namespace/parameter
  properties yo'q (`erasableSyntaxOnly`); `check:boundaries` va `check:node` ushlaydi.
- Xarita: pog'ona ≤ 0.4 m, sakrab o'tiladigan to'siq ≥ 0.5 m (BR-026); bordyur `stepAhead` bilan silliq (BR-003).
- `apps/web/AGENTS.md` — Next.js avtomatik fayli (D-025), o'chirma.
- Kontent original (D-009): jamoalar Hujumchilar/Himoyachilar, xaritalar original layout, real o'yin nomi/asset'lari ishlatilmaydi.
- E2E `KNOWN_WARNINGS` faqat `THREE.Clock` (BR-004); yangi warning chiqsa — tekshir, allowlist'ga avtomatik qo'shma.
- Zarar (D-029): yaxlitlash faqat `applyDamage` da; hitbox `setEnabled` nurga darhol (predicate), boshqa query'ga keyingi step'da.
- E2E oqimi: 1-o'q o'rta nishon boshiga (dubulg'a → 12 HP), 2-o'q o'ldiradi; keyingi spray o'lik nishondan o'tib devorga tegadi.
  O'rta nishon zirhi/joyi o'zgarsa — e2e va runtime testlarini qayta ko'r.

## Avtomatik tekshirilmagan (qo'lda sinash kerak)
Real sichqoncha hissi (DPI, flick — BR-001), fullscreen + Keyboard Lock (Ctrl+W), turli brauzerlar (Safari/Firefox), past FPS qurilmalar.

## Tarix
- **S-006 (TASK 010 dan keyin) handoff:** "TASK 011 — bomba." → foydalanuvchi "run qlib ber va ishni davom etir" dedi; TASK 011
  bajarildi (D-035), BR-027 tuzatildi, 0.7.0.
- **S-006 (TASK 009 dan keyin) handoff:** "Phase 3 — bo'linishni tasdiqlatish, keyin TASK 010." → foydalanuvchi "davom et" dedi,
  taklif qilingan bo'linish qabul qilindi, TASK 010 bajarildi (D-034), 0.6.0.
- **S-006 (TASK 008 dan keyin) handoff:** "Phase 2 — TASK 009: granatalar." → shu sessiyada foydalanuvchi "ishni davom et" /
  "tasklarni qilishni davom et" dedi, TASK 009 bajarildi (D-033), 0.5.0.
- **S-005 handoff:** "Phase 2 — TASK 008 (scope, pichoq, first-person qurol modeli; viewmodel drei `Hud` bilan)." → S-006 da
  foydalanuvchi "go go tezlashtir" dedi, TASK 008 bajarildi (D-030; drei `Hud` o'rniga o'z render zanjiri), 0.4.0.
- **S-003 handoff:** "Phase 2 — TASK 007 (hitbox, HP/armor, o'lim, kill feed)." → S-004 da foydalanuvchi "ishni davom et" dedi,
  TASK 007 bajarildi (D-029), 0.3.0.
- **S-002 handoff:** "Phase 2, TASK 006 dan (bo'linish tasdiqlanmagan)." → S-003 da foydalanuvchi bo'linishni tasdiqladi
  ("ok endi keyingilariga o't"), TASK 006 bajarildi, 0.2.0.
- **S-001 handoff:** "TASK 005 — audit tuzatishlari, foydalanuvchi tasdig'i bilan; keyin Phase 2." → S-002 da foydalanuvchi
  "davom et" dedi, TASK 005 bajarildi (11 tuzatildi, BR-015 qisman, 4 ochiq).
- **S-000 handoff:** "Monorepo arxitekturasini yaratish va dependency compatibility'ni real o'rnatish bilan tekshirish
  (`task.md` T-000.2 … T-000.8), so'ng TASK 001." → S-001 da bajarildi.
