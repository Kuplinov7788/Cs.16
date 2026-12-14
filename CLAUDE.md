# CLAUDE.md — Claude Code uchun kirish nuqtasi

Asosiy ko'rsatma: **[MASTER_PROMPT.md](MASTER_PROMPT.md)** (qoidalar, ish jarayoni, Definition of Done).
Bu fayl faqat Claude Code'ga xos qisqa eslatmalar; MASTER_PROMPT bilan zid bo'lsa — MASTER_PROMPT ustun.

## Sessiya boshida
1. `AI_MEMORY.md` → `next-session.md` → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
2. Qaror qabul qilingan savolni qayta muhokama qilma (`decisions.md`).

## Buyruqlar (repo root'dan)
```bash
npm install                # barcha workspace'lar
npm run dev                # http://localhost:3000  (o'yin: /play)
npm run typecheck          # barcha workspace'lar, tsc --noEmit
npm run test               # Vitest (shared, game-logic, game-physics)
npm run check:boundaries   # import chegaralari
npm run build              # Next.js production build
npm run test:e2e           # build'dan keyin: brauzer smoke test (tizim Chrome)
```

## Claude Code uchun eslatmalar
- Katta o'zgarishdan oldin reja → kichik commit'lar.
- "Tayyor" deyishdan oldin yuqoridagi tekshiruvlarni ishga tushir va natijani `qlindi.md` ga yoz.
- Sessiya oxirida `task.md`, `qlindi.md`, `AI_MEMORY.md`, `changelog.md`, `next-session.md` yangilanadi.
