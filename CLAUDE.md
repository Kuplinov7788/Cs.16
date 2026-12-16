# CLAUDE.md — Claude Code uchun kirish nuqtasi

Asosiy ko'rsatma: **[MASTER_PROMPT.md](MASTER_PROMPT.md)** (qoidalar, ish jarayoni, Definition of Done).
Bu fayl faqat Claude Code'ga xos qisqa eslatmalar; MASTER_PROMPT bilan zid bo'lsa — MASTER_PROMPT ustun.

## QONUN — har sessiya boshida majburiy o'qish (Emirhan, 2026-12-16)
Har yangi sessiyada (shu jumladan kontekst siqilgandan keyin davom etganda ham), **birorta kod yoki buyruqdan oldin**,
quyidagilar shu tartibda, to'liq o'qiladi. Istisno yo'q, "vazifa kichik" degan bahona ham qabul qilinmaydi.
1. `CLAUDE.md` — shu fayl, to'liq.
2. `MASTER_PROMPT.md` — asosiy qoidalar, ish jarayoni, Definition of Done.
3. `AI_MEMORY.md` → `next-session.md` → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.
4. Qolgan root `*.md`: `changelog.md`, `AGENTS.md`, `AGY.md` (boshqa agentlar bilan ziddiyat bo'lmasligi uchun).

Sessiyadagi birinchi javobda shunday qator bo'lishi shart: `O'qildi: CLAUDE.md, MASTER_PROMPT.md, … (N ta fayl)`.
Fayl juda katta bo'lsa, u bo'laklab, oxirigacha o'qiladi. Faqat sarlavhalarni ko'rib chiqish "o'qildi" hisoblanmaydi.
Qaror qabul qilingan savol qayta muhokama qilinmaydi (`decisions.md`).

**Kod bilan majburlanadi (D-036):** `.claude/settings.json` hook'lari (`scripts/hooks/doc-law.mjs`) — sessiya boshida va har
siqilishdan keyin o'qilganlar nolga tushadi; 12 hujjat Read bilan oxirigacha o'qilmaguncha Bash/Edit/Write bloklanadi.
Bloklansa — chetlab o'tma, hujjatlarni o'qi. To'siqning o'zini tuzatish (shu skript va hook sozlamasi) doim ochiq.

## Buyruqlar (repo root'dan)
```bash
npm install                # barcha workspace'lar
npm run dev                # http://localhost:3000  (o'yin: /play)
npm run typecheck          # barcha workspace'lar + scripts/e2e .mjs (checkJs), tsc --noEmit
npm run test               # Vitest (shared, game-logic, game-physics, web runtime)
npm run check:boundaries   # import chegaralari (packages: faqat .ts bilan relative import, D-031)
npm run check:node         # packages oddiy Node'da: import + qisqa simulyatsiya (D-031)
npm run lint               # ESLint (apps/web + packages, *.mjs)
npm run build              # Next.js production build
npm run test:e2e           # build'dan keyin: brauzer smoke test (next start + tizim Chrome)
npm run test:e2e:dev       # xuddi shu, next dev rejimida (React StrictMode)
npm run test:hooks         # qonun to'sig'i (D-036): node --test scripts/hooks/
npm run verify             # boundaries + typecheck + test + test:hooks + check:node + build
```

E2E skrinshotlari: `artifacts/e2e/` (git'ga kirmaydi). `apps/web/AGENTS.md` ni Next.js avtomatik yaratadi (D-025).

## Claude Code uchun eslatmalar
- Katta o'zgarishdan oldin reja → kichik commit'lar.
- "Tayyor" deyishdan oldin yuqoridagi tekshiruvlarni ishga tushir va natijani `qlindi.md` ga yoz.
- Sessiya oxirida `task.md`, `qlindi.md`, `AI_MEMORY.md`, `changelog.md`, `next-session.md` yangilanadi.
