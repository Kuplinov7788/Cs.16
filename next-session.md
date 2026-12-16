# Next session — handoff

> Oxirgi yangilanish: 2026-12-16, S-006 yakuni (TASK 008, 0.4.0). Oldingi handoff'lar quyida "Tarix" bo'limida saqlangan.

## Keyingi vazifa
**Phase 2 — TASK 009: granatalar (HE — radius zarari, flash — ko'rish chizig'i, smoke — hajm va ko'rinishni to'sish), otish fizikasi.**
Avval `task.md` ga 009.1–009.n rejasini yoz (TASK 008 namunasi: shared → game-logic → runtime → render/UI → e2e).

TASK 009 uchun tayyor asos:
- Qurol union'i (D-030): granata uchun uchinchi `kind` (`grenade`) qo'shiladi; slot 4. `stepWeapons` har `kind` uchun alohida
  qadam (`stepMelee` namunasi), natijada `shots` / `strikes` kabi yangi ro'yxat (masalan `throws`).
- Fizika: `PhysicsWorld.createProjectile` (CCD) tayyor; portlash radiusi uchun ko'rish chizig'i — `castBullet`/ray.
- Render: viewmodel (`VIEWMODELS` + `VIEWMODEL_FOR_CATEGORY`) — granata modeli shu yerga qo'shiladi; `viewmodelPose` ga otish harakati.
- Flash/smoke effektlari: soya tashlamasin (D-027), smoke — shaffof hajm; HUD oq ekran — DOM overlay (prizma overlay namunasi).

TASK 007 dan qolgan (Phase 5 bilan): o'yinchi HP/o'limi + spectator kamera, harakatlanuvchi hitbox'lar (har tick poza, cho'kish).

TASK 005 qoldig'i — yopildi (0.3.2): BR-003, BR-008 (D-031), BR-015 (D-032), BR-016. Ochiq faqat Low: BR-026 va uchinchi tomon.

## Boshlashdan oldin
1. `MASTER_PROMPT.md` §3 tartibida o'qi: `AI_MEMORY.md` → shu fayl → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
2. `npm install` (kerak bo'lsa), so'ng `npm run verify` — hammasi yashil bo'lishi kerak (oxirgi: 218/218 test, `check:node`, e2e 64/64 ikkala rejimda).
3. Brauzerda tekshirish: `npm run dev` → `http://localhost:3000/play`; avtomatik: `npm run build && npm run test:e2e`.

## Tuzoqlar (o'qimasdan kod yozma)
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
