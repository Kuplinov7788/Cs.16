# Next session — handoff

> Oxirgi yangilanish: 2026-12-14, S-001 yakuni. Oldingi handoff (S-000) quyida "Tarix" bo'limida saqlangan.

## Keyingi vazifa
**TASK 005 — audit tuzatishlari** (`task.md` 005.1–005.12, tafsilot `bug-report.md`).
- ⚠️ **Foydalanuvchi tasdig'isiz boshlama** (MASTER_PROMPT §4.12). Foydalanuvchidan so'ralgan savol:
  "TASK 005 dan keyin Phase 2 ni TASK 006 dan boshlaymi, yoki darhol TASK 006 ga o'taymi?" — javob hali yo'q.
- Tavsiya etilgan tartib: 005.1 (BR-001, High) → 005.2–005.5 (Medium) → Low'lar.
- Har tuzatish: avval regression test (qizil) → tuzatish → test (yashil) → `qlindi.md`, `bug-report.md` holati `Tuzatildi (0.1.x, dalil)`.

## Undan keyin — Phase 2 (qurollar), taklif qilingan bo'linish
1. **TASK 006** — qurol config (`shared/config/weapons.ts`), hitscan (`PhysicsWorld.raycast`, `bulletQuery`), reload, ammo, slot 1–5,
   mashq dummy'lari (nishon). Mantiq `game-logic` da (server qayta ishlatadi).
2. **TASK 007** — hitbox (bosh/tana/oyoq), HP/armor zarar modeli, o'lim/respawn, kill feed.
3. **TASK 008** — sniper scope, pichoq, first-person qurol modeli (original low-poly).
4. **TASK 009** — granatalar (HE, flash, smoke) va otish fizikasi (`createProjectile`).
Bu bo'linish hali foydalanuvchi tomonidan tasdiqlanmagan.

## Boshlashdan oldin
1. `MASTER_PROMPT.md` §3 tartibida o'qi: `AI_MEMORY.md` → shu fayl → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
2. `npm install` (kerak bo'lsa), so'ng `npm run verify` — hammasi yashil bo'lishi kerak (oxirgi: 88/88 test).
3. Brauzerda tekshirish: `npm run dev` → `http://localhost:3000/play`; avtomatik: `npm run build && npm run test:e2e`.

## Tuzoqlar (o'qimasdan kod yozma)
- Rapier: yangi collider'dan keyin `refreshQueries()` (D-022); yerda gravity push yo'q (D-020); spawn skin offset (D-021);
  zinapoyalar — clip ramp (D-023). Har tick: barcha `move()` → bitta `step()`.
- `shadows="percentage"` (D-024), `shadows={true}` emas.
- `apps/web/src/game/{runtime,input}` — React/three/zustand importsiz (`check:boundaries`). Relative importlarni skript hali
  tekshirmaydi (BR-009) — qo'lda e'tibor ber.
- `packages/*` oddiy Node'da yuklanmaydi (BR-008) — game-server boshlashdan oldin qaror kerak.
- `apps/web/AGENTS.md` — Next.js avtomatik fayli (D-025), o'chirma.
- Kontent original (D-009): jamoalar Hujumchilar/Himoyachilar, xaritalar original layout, real o'yin nomi/asset'lari ishlatilmaydi.
- E2E `KNOWN_WARNINGS` faqat `THREE.Clock` (BR-004); yangi warning chiqsa — tekshir, allowlist'ga avtomatik qo'shma.

## Avtomatik tekshirilmagan (qo'lda sinash kerak)
Real sichqoncha hissi (DPI, flick — BR-001), fullscreen + Keyboard Lock (Ctrl+W), turli brauzerlar (Safari/Firefox), past FPS qurilmalar.

## Tarix
- **S-000 handoff:** "Monorepo arxitekturasini yaratish va dependency compatibility'ni real o'rnatish bilan tekshirish
  (`task.md` T-000.2 … T-000.8), so'ng TASK 001." → S-001 da bajarildi.
