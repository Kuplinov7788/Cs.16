# Next session — handoff

> Oxirgi yangilanish: 2026-12-15, S-002 yakuni. Oldingi handoff'lar quyida "Tarix" bo'limida saqlangan.

## Keyingi vazifa
**Phase 2 — qurollar, TASK 006 dan** (bo'linish quyida). ⚠️ Bo'linish hali foydalanuvchi tomonidan tasdiqlanmagan:
boshlashdan oldin so'ra yoki foydalanuvchi "davom et" desa — S-002 dagi kabi tavsiya etilgan yo'lni tanla va `qlindi.md` da qayd et.

TASK 005 qoldig'i (shoshilinch emas, Phase 2 ga to'sqinlik qilmaydi):
- 005.13 BR-016 tooling (Low) — kichik, Phase 2 orasida qilish mumkin.
- 005.11 BR-008 (Medium) — **game-server (Phase 6) dan oldin** qaror: packages build qadami yoki `tsx`.
- 005.12 BR-003 (Medium) — autostep hitch ≤ 0.4 m; xaritalar (Phase 4) dan oldin ko'rib chiqish.
- BR-015 nonce'li CSP — deploy oldidan.

## Phase 2 (qurollar), taklif qilingan bo'linish
1. **TASK 006** — qurol config (`shared/config/weapons.ts`), hitscan (`PhysicsWorld.raycast`, `bulletQuery`), reload, ammo, slot 1–5,
   mashq dummy'lari (nishon). Mantiq `game-logic` da (server qayta ishlatadi).
2. **TASK 007** — hitbox (bosh/tana/oyoq), HP/armor zarar modeli, o'lim/respawn, kill feed.
3. **TASK 008** — sniper scope, pichoq, first-person qurol modeli (original low-poly).
4. **TASK 009** — granatalar (HE, flash, smoke) va otish fizikasi (`createProjectile`).
Bu bo'linish hali foydalanuvchi tomonidan tasdiqlanmagan.

## Boshlashdan oldin
1. `MASTER_PROMPT.md` §3 tartibida o'qi: `AI_MEMORY.md` → shu fayl → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
2. `npm install` (kerak bo'lsa), so'ng `npm run verify` — hammasi yashil bo'lishi kerak (oxirgi: 99/99 test, e2e 36/36).
3. Brauzerda tekshirish: `npm run dev` → `http://localhost:3000/play`; avtomatik: `npm run build && npm run test:e2e`.

## Tuzoqlar (o'qimasdan kod yozma)
- Rapier: yangi collider'dan keyin `refreshQueries()` (D-022); yerda gravity push yo'q (D-020); spawn skin offset (D-021);
  zinapoyalar — clip ramp (D-023). Har tick: barcha `move()` → bitta `step()`.
- `shadows="percentage"` (D-024), `shadows={true}` emas.
- `apps/web/src/game/{runtime,input}` — React/three/zustand importsiz (`check:boundaries`, relative importlar ham tekshiriladi).
- Shadow map statik (D-027): qurol/granata/o'yinchi modeli soya tashlasa — `autoUpdate` ni qayta ko'r.
- Hitscan uchun: `PhysicsWorld.raycast` + `CollisionGroups.bulletQuery`; granata: `createProjectile` (CCD) — testlari bor.
- CSP: yangi tashqi resurs (font, CDN, WebSocket) qo'shilsa — `next.config.ts` dagi CSP'ni yangila, aks holda e2e konsol xatosi bilan yiqiladi.
- E2E'da pointer lock'dan keyingi UI'ni darhol o'qima — `becomesVisible` / `waitForFunction` (BR-019).
- `packages/*` oddiy Node'da yuklanmaydi (BR-008) — game-server boshlashdan oldin qaror kerak.
- `apps/web/AGENTS.md` — Next.js avtomatik fayli (D-025), o'chirma.
- Kontent original (D-009): jamoalar Hujumchilar/Himoyachilar, xaritalar original layout, real o'yin nomi/asset'lari ishlatilmaydi.
- E2E `KNOWN_WARNINGS` faqat `THREE.Clock` (BR-004); yangi warning chiqsa — tekshir, allowlist'ga avtomatik qo'shma.

## Avtomatik tekshirilmagan (qo'lda sinash kerak)
Real sichqoncha hissi (DPI, flick — BR-001), fullscreen + Keyboard Lock (Ctrl+W), turli brauzerlar (Safari/Firefox), past FPS qurilmalar.

## Tarix
- **S-001 handoff:** "TASK 005 — audit tuzatishlari, foydalanuvchi tasdig'i bilan; keyin Phase 2." → S-002 da foydalanuvchi
  "davom et" dedi, TASK 005 bajarildi (11 tuzatildi, BR-015 qisman, 4 ochiq).
- **S-000 handoff:** "Monorepo arxitekturasini yaratish va dependency compatibility'ni real o'rnatish bilan tekshirish
  (`task.md` T-000.2 … T-000.8), so'ng TASK 001." → S-001 da bajarildi.
