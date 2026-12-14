# AGY.md — Google Antigravity (agy) agenti uchun kirish nuqtasi

Asosiy ko'rsatma: **[MASTER_PROMPT.md](MASTER_PROMPT.md)**. Bu fayl uni takrorlamaydi; zid joy bo'lsa — MASTER_PROMPT ustun.

## Sessiya boshida o'qish
`AI_MEMORY.md` → `next-session.md` → `task.md` → `qlindi.md` → `architecture.md` → `decisions.md` → `bug-report.md`.

## Antigravity uchun eslatmalar
- Bir vaqtda bir nechta agent ishlasa: har agent **alohida task** (`task.md` ID) oladi va faqat o'sha task fayllariga tegadi.
- Browser agent bilan tekshirishda: `npm run dev` → `http://localhost:3000/play` → "O'ynash uchun bosing" →
  WASD/Space/Ctrl (yoki C)/Shift, Esc → menyu. `?debug=1` bilan `window.__TACTICAL_DEBUG__.snapshot()` holatni o'qiydi.
  Avtomatik variant: `npm run test:e2e:dev`. Natijani `qlindi.md` ga "qo'lda tekshirildi" deb yoz.
- Artefakt (screenshot, plan) — `qlindi.md` dagi yozuvga havola bilan.
- Buyruqlar ro'yxati: `CLAUDE.md` → "Buyruqlar" (bir xil).
