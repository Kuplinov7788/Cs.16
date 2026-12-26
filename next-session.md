# Next session — handoff

> Oxirgi yangilanish: 2026-12-18, S-010 (TASK 016, 0.12.0 — ovoz). Oldingi handoff'lar quyida "Tarix" bo'limida saqlangan.

## Keyingi vazifa
**TASK 017.5** (2026-12-26 holati): 017.1–017.4 ✅ va push qilingan (D-042; katalog, pellet, burst, jamoa, kategoriyali menyu va UI,
8 ta model — `VIEWMODEL_FOR_WEAPON`, HUD "×3", mashqda barcha slot-1 qurollar). Qolgani: 017.5 — e2e (raundlarda har bo'limdan
xarid va otish: P-3 burst — bitta bosishda 3 o'q va "×3", D-12 — bitta patron bir nechta iz, S-5/MG-1/SR-2; model skrinshotlari),
hujjatlar, 0.13.0 (`npm version 0.13.0 --workspaces --include-workspace-root --no-git-tag-version`, menyu matni v0.13). Pulga
e'tibor: raund 1 da $1000 — xaridlar uchun bir necha raund yoki "Qaytadan boshlash". Foydalanuvchi qoidasi: har band
tekshirilgach commit va `git push origin main`.

Quyida — 017 boshlanishidagi reja (tarix uchun):
**TASK 017 — Barcha qurollar** (`task.md` 017.1–017.5). Navbatni foydalanuvchi belgilagan (S-009): 016 ovoz ✅ → **017** → Phase 5
(bot'lar). Boshlash:
- 017.1 — reja va qaror (D-042): janr arsenali original nomlar bilan (D-009) — to'pponchalar (2–3), pistolet-pulemyotlar (2), drobovik
  (1–2), avtomatlar (har tomonga 1 tadan + mavjud AR-7), snayperlar (mavjud SR-1 + yarim avtomat?), pulemyot (1); narx va balans
  (zarar, otish tezligi, `armorPenetration`, tezlik koeffitsiyenti, spread/recoil); jamoaga xos qurollar (`BuyItem.team`); zirh,
  dubulg'a, defuse kit menyuga chiqadimi — zarar manbai Phase 5 da (MASTER_PROMPT §4.7) — qaror bilan.
- Qurol — faqat ma'lumot (`WEAPONS`, D-028) + `WEAPON_SOUNDS` (typecheck talab qiladi, D-041) + viewmodel modeli (`viewmodelModel.ts`,
  kategoriya — `VIEWMODEL_FOR_CATEGORY` typecheck'da qizil bo'ladi) + kill mukofoti turi (`killRewardFor`).
- Yangi mexanika: drobovik — bir o'qda bir nechta "pellet" (`stepWeapons` `shots` ga N ta, spread har pellet'ga deterministik
  `hashUnit(seed, shotIndex, pelletIndex)`), masofada tez so'nish; otish rejimlari (agar kerak bo'lsa). `resolveShot` pellet'lar bilan
  bir nechta tegish — kill feed/hit marker bir marta.
- Xarid menyusi 5 banddan ko'p → kategoriyalar (masalan 1 — to'pponchalar, 2 — SMG/drobovik, 3 — avtomatlar, 4 — snayper/pulemyot,
  5 — granatalar; ikkinchi raqam — band). `BUY_MENU` tekis ro'yxatdan daraxtga; e2e xarid oqimi o'zgaradi (B → 1 → 1).
- Slotlar: asosiy (1) — bitta, ikkinchi (2) — to'pponcha; sotib olingan asosiy eski asosiyni almashtiradi (yerga tashlash — keyin).
- Ochiq savol (javob kutmaydi): D-017 (15 raund yoki MR15) — default config'da.

TASK 012 dan qolgan (Phase 5 bilan): zirh/dubulg'a/defuse kit xaridi menyuga (qoida va config tayyor), qurolni yerga tashlash.
TASK 007 dan qolgan (Phase 5 bilan): o'yinchi HP/o'limi + spectator kamera, harakatlanuvchi hitbox'lar (har tick poza, cho'kish).

Ochiq bug'lar faqat Low: BR-026 va uchinchi tomon (BR-004/006/018).

## Boshlashdan oldin
1. `MASTER_PROMPT.md` §3 tartibida o'qi: `AI_MEMORY.md` → shu fayl → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
2. `npm install` (kerak bo'lsa), so'ng `npm run verify` — hammasi yashil bo'lishi kerak (oxirgi: 410/410 test, `test:hooks` 11/11, `check:node`, e2e 133/133 ikkala rejimda).
3. Brauzerda tekshirish: `npm run dev` → `http://localhost:3000/play` (Sohil: `/play?mode=rounds&map=sohil`); avtomatik: `npm run build && npm run test:e2e`.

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
- Bomba (D-035): o'yinchi qurollari `freshWeapons()` orqali (bomba yo'qolmasin); yangi qurol `kind` — `getDebugConfig`
  typecheck'da qizil bo'ladi; har qurol id'si — `VIEWMODEL_FOR_WEAPON` da (D-042). Esc paneliga qator qo'shsang — BR-027 (720p skrinshot).
- Iqtisod (D-037): raund boshida qurollar `resetRound(fresh)` — saqlanadi va to'ldiriladi (`restockWeapons`), yangi match/halftime'da
  yangidan. Menyu ochiq paytda 1–5 xarid qiladi — testda va e2e'da avval B bilan yopish. Rounds rejimi P-9 bilan boshlanadi: AR-7
  kutadigan runtime testlariga `loadout: TRAINING_LOADOUT`. Yangi xarita buy zone'siz bo'lsa xarid umuman ochilmaydi.
- E2E raundlar bo'limi: 1-raund to'pponcha bilan (`shootAllHeads(6)`, magazin bo'shasa R), 2-raundda B → 1, 3-raundgacha o'ynaydi;
  raund/muzlatish vaqtlari o'zgarsa — shu bo'lim vaqtini qayta ko'r.
- `UserSettings` ga maydon qo'shilsa: `settingsStore` dagi `selectUserSettings` / `partialize` va `parseUserSettings` testlari ham.
- CSP nonce bilan `apps/web/src/security/csp.ts` + `src/proxy.ts` da (D-032): yangi tashqi resurs (font, CDN, WebSocket) qo'shilsa —
  shu yerda yangila; root layout'dagi `await connection()` ni olib tashlama (statik sahifada skriptlar bloklanadi, o'yin yuklanmaydi).
- E2E'da pointer lock'dan keyingi UI'ni darhol o'qima — `becomesVisible` / `waitForFunction` (BR-019).
- Packages oddiy Node'da (D-031): relative import doim mavjud `.ts` faylni nomlaydi (`./x/index.ts`), enum/namespace/parameter
  properties yo'q (`erasableSyntaxOnly`); `check:boundaries` va `check:node` ushlaydi.
- Xarita: pog'ona ≤ 0.4 m, sakrab o'tiladigan to'siq ≥ 0.5 m (BR-026, validator ushlaydi); bordyur `stepAhead` bilan silliq (BR-003).
- Xaritalar (D-038): saytli xarita = raund xaritasi — har spawn `team` bilan, o'z buy zone'ida, saytda emas; tomonlar zonalari va
  saytlar kesishmaydi; spawn'lar ≥ 0.8 m. Yangi xarita — `MAPS` + `uz.maps` (typecheck talab qiladi) + `validateMapDefinition` testi.
  O'yinchi spawn'i `spawnFor(playerTeam)`; Training Yard e2e'si `/play?mode=rounds&map=training` va saytni id bo'yicha topadi
  (`bombsites[0]` ga tayanma). Esc paneliga qator qo'shsang — BR-027 (720p skrinshot).
- Sarob (D-039): binolar ASCII `PLAN` dan (`maps/sarob.ts`), qatorlar bir xil uzunlikda; o'zgartirsang — `maps.test.ts` (yo'llar,
  himoyachilar ≤ 3/4, tom qoidasi), runtime yo'l testlari va e2e yo'li (`SAROB_MARKET_ROUTE`) qayta. Yurish to'ri (`test/floorGrid.ts`)
  ehtiyotkor: aylantirilgan quti (clip ramp) doira bilan to'sadi. Bino yonidagi buyum tomdan sakrash + 0.3 m dan past bo'lsin.
  Yangi nishon — `uz.hud.targetNames` da nom (`uz.test`). Draw call chegarasi e2e'da `MAX_DRAW_CALLS_PER_FRAME` (50, D-040).
- Mesh va Sohil (D-040): xarita `buildMapMeshes` guruhlarida chiziladi — yangi `SolidLook`: `textures.ts` + `MapView` jadvallari
  (typecheck talab qiladi); harakatlanuvchi buyum statik solid bo'lmasin. Sohil o'zgarsa — `maps.test.ts`, runtime `SOHIL_LANDMARKS`
  va e2e `SOHIL_MID_A_ROUTE`. Zinapoya `stairs({ climb })`. E2E'da o'yinga kirgandan keyin sirt bir tick kechikadi — kut.
- Ovoz (D-041): runtime faqat `SoundEvent` yozadi, Web Audio faqat `game/audio` (React/three'siz, `check:boundaries`). Yangi hodisa
  turi — `SoundCue` + `recipes.ts` (switch `never`) + `recipes.test.ts` `SAMPLES`. Yangi qurol — `WEAPON_SOUNDS`. `AudioContext` faqat
  klikdan keyin (`unlock`), aks holda konsol ogohlantirishi → e2e qizil. Bir tick'da ikki holat o'zgarishi (tez bosish) — runtime
  testida `tap` bilan. E2E: `__TACTICAL_DEBUG__.audio()`; menyu pasaytirishi effektda — kut.
- E2E yo'llari (BR-028): sprintda haydovchi nuqtadan o'tib ketib, qaytib "yetishi" mumkin — oxirgi nuqtada o'yinchi to'xtagan holda
  ichida bo'lguncha yur (Sohil namunasi).
- `apps/web/AGENTS.md` — Next.js avtomatik fayli (D-025), o'chirma.
- Kontent original (D-009): jamoalar Hujumchilar/Himoyachilar, xaritalar original layout, real o'yin nomi/asset'lari ishlatilmaydi.
- E2E `KNOWN_WARNINGS` faqat `THREE.Clock` (BR-004); yangi warning chiqsa — tekshir, allowlist'ga avtomatik qo'shma.
- Zarar (D-029): yaxlitlash faqat `applyDamage` da; hitbox `setEnabled` nurga darhol (predicate), boshqa query'ga keyingi step'da.
- E2E oqimi: 1-o'q o'rta nishon boshiga (dubulg'a → 12 HP), 2-o'q o'ldiradi; keyingi spray o'lik nishondan o'tib devorga tegadi.
  O'rta nishon zirhi/joyi o'zgarsa — e2e va runtime testlarini qayta ko'r.

## Avtomatik tekshirilmagan (qo'lda sinash kerak)
Real sichqoncha hissi (DPI, flick — BR-001), fullscreen + Keyboard Lock (Ctrl+W), turli brauzerlar (Safari/Firefox), past FPS qurilmalar,
**ovoz** (sifat, balans, chap/o'ng va masofa hissi — quloq bilan; Safari/Firefox'da Web Audio).

## Tarix
- **S-009 handoff:** "TASK 016 — ovoz." → S-010 da foydalanuvchi "tasklarni davom et va undan keyin menga run qlib ber" dedi; ishchi
  daraxtda topilgan commit qilinmagan 016.1–016.2 tekshirilib commit qilindi, TASK 016 yakunlandi (D-041), 0.12.0, dev server ochildi.
- **S-008 handoff:** "TASK 015 — Map 2 va performance." → S-009 da foydalanuvchi "xali ochiq tasklar bor shularni qlishni boshla,
  audio ham qo'shish kerak, taskga qo'shib qo'y, undan keyin qurollarni barchasini" dedi; TASK 016/017 qo'shildi, TASK 015 bajarildi
  (Sohil, D-040), 0.11.0.
- **S-007 handoff:** "TASK 014 — Map 1: original cho'l shaharchasi." → S-008 da foydalanuvchi "tasklarni davom etiir" va "va run qlib
  ber" dedi; TASK 014 bajarildi (Sarob, D-039), 0.10.0, dev server ochiq qoldirildi.
- **S-006 (TASK 012 dan keyin) handoff:** "Phase 4 — bo'linishni taklif qilib tasdiqlatish." → S-007 da foydalanuvchi "davom et ishni
  barcha codelarni oqib chiqgan xolda" dedi, taklif qabul qilindi (013/014/015), TASK 013 bajarildi (D-038), 0.9.0.
- **S-006 (TASK 011 dan keyin, 2) handoff:** "TASK 012 — pul iqtisodi, xarid, scoreboard." → foydalanuvchi "go" dedi; avval
  qonun kod to'sig'i (D-036), keyin TASK 012 bajarildi (D-037), 0.8.0.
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
