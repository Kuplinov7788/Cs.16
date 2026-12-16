# Next session — handoff

> Oxirgi yangilanish: 2026-12-16, S-005 yakuni (ochiq bug'lar yopildi, 0.3.2). Oldingi handoff'lar quyida "Tarix" bo'limida saqlangan.

## Keyingi vazifa
**Phase 2 — TASK 008: sniper scope (zoom, sensitivity multiplier, overlay), pichoq (melee), first-person qurol modeli/animatsiyasi.**
Bo'linish tasdiqlangan (2026-12-15): 006 ✅ · 007 ✅ · 008 · 009 granatalar. 008.1–008.5 rejasi `task.md` da (S-005);
qurol modellari ma'lumoti `apps/web/src/game/render/viewmodelModel.ts` da tayyor (git'da hali yo'q, 008.4 da ulanadi va test qilinadi).
Viewmodel uchun drei `Hud` (alohida sahna, `clearDepth`) — qurol devorga kirmaydi; R3F `useFrame` priority'si render'ni o'z qo'liga oladi.

TASK 008 uchun tayyor asos:
- Qurol — faqat ma'lumot (`shared/config/weapons.ts`, validator); snayper miltig'i va pichoq yangi `category` / maydonlar bilan
  qo'shiladi (scope darajalari, melee masofasi/zarari). Slot 3 — pichoq (konvensiya, `WeaponSlot`).
- Zarar: `resolveShot` → `applyDamage` (D-029). Pichoq zarbasi — qisqa nur (`castBullet`, kichik `rangeMeters`); hajmli zarba kerak
  bo'lsa `PhysicsWorld` ga shape query qo'shiladi (hozir yo'q, faqat `CharacterBody.canStand` ichida). Zona va zirh qoidasi bir xil.
- Scope: `applyLookDelta` sensitivity — zoom'da multiplier; FOV `GameCanvas` kamerasida (render config'ga qo'y); spread scope'da kamayadi.
- First-person qurol modeli: original low-poly (D-009), soya tashlamasin (statik shadow map, D-027) yoki `needsUpdate` namunasi.

TASK 007 dan qolgan (Phase 5 bilan): o'yinchi HP/o'limi + spectator kamera, harakatlanuvchi hitbox'lar (har tick poza, cho'kish).

TASK 005 qoldig'i — yopildi (0.3.2): BR-003, BR-008 (D-031), BR-015 (D-032), BR-016. Ochiq faqat Low: BR-026 va uchinchi tomon.

## Boshlashdan oldin
1. `MASTER_PROMPT.md` §3 tartibida o'qi: `AI_MEMORY.md` → shu fayl → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
2. `npm install` (kerak bo'lsa), so'ng `npm run verify` — hammasi yashil bo'lishi kerak (oxirgi: 189/189 test, `check:node`, e2e 55/55 ikkala rejimda).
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
- **S-003 handoff:** "Phase 2 — TASK 007 (hitbox, HP/armor, o'lim, kill feed)." → S-004 da foydalanuvchi "ishni davom et" dedi,
  TASK 007 bajarildi (D-029), 0.3.0.
- **S-002 handoff:** "Phase 2, TASK 006 dan (bo'linish tasdiqlanmagan)." → S-003 da foydalanuvchi bo'linishni tasdiqladi
  ("ok endi keyingilariga o't"), TASK 006 bajarildi, 0.2.0.
- **S-001 handoff:** "TASK 005 — audit tuzatishlari, foydalanuvchi tasdig'i bilan; keyin Phase 2." → S-002 da foydalanuvchi
  "davom et" dedi, TASK 005 bajarildi (11 tuzatildi, BR-015 qisman, 4 ochiq).
- **S-000 handoff:** "Monorepo arxitekturasini yaratish va dependency compatibility'ni real o'rnatish bilan tekshirish
  (`task.md` T-000.2 … T-000.8), so'ng TASK 001." → S-001 da bajarildi.
