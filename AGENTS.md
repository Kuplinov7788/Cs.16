# AGENTS.md — Repository Guidelines (Codex va boshqa agentlar)

Asosiy ko'rsatma: **[MASTER_PROMPT.md](MASTER_PROMPT.md)**. Zid joy bo'lsa — MASTER_PROMPT ustun.

## Project Structure
- `apps/web` — Next.js client (UI, R3F rendering, `GameRuntime`, input, HUD).
- `apps/game-server` — Colyseus server (📋 reja, hali workspace emas).
- `packages/shared` — tiplar, config, Zod schema, math. Hech qaysi workspace'ga bog'liq emas.
- `packages/game-logic` — deterministik qoidalar (movement, look, maps). Faqat `shared` ga bog'liq.
- `packages/game-physics` — Rapier (world, character, queries). Faqat `shared` + Rapier.
- `docs/` — protokol; `prisma/` — DB reja; root `*.md` — AI memory.
Import qoidalari: `architecture.md` §3. Tekshiruv: `npm run check:boundaries`.

## Build, Test, Dev
```bash
npm install
npm run dev               # localhost:3000
npm run typecheck
npm run test
npm run check:boundaries
npm run lint
npm run build
npm run test:e2e          # build'dan keyin (next start)
npm run test:e2e:dev      # next dev rejimida
npm run check:node        # packages oddiy Node'da (D-031)
npm run test:hooks        # Claude Code hook'lari (D-036)
npm run verify            # boundaries + typecheck + test + test:hooks + check:node + build
```
`apps/web/AGENTS.md` — Next.js 16 avtomatik yaratadigan fayl (D-025); loyiha qoidalari root'dagi hujjatlarda.

## Coding Style
- TypeScript strict (`tsconfig.base.json`), ESM, 2 space indent.
- Fayl nomlari: klass — `PascalCase.ts`, funksiya modul — `camelCase.ts`, React komponent — `PascalCase.tsx`.
- Config qiymatlari faqat `packages/shared/src/config/` da. Magic number yo'q.
- `packages/*` ichida React, DOM, three.js, Next.js import qilinmaydi.

## Testing
- Vitest: `packages/*/test/*.test.ts` va `apps/web/src/**/*.test.ts` (runtime integration, Node). Xatti-harakat o'zgarsa — regression test qo'shiladi.
- E2E smoke: `apps/web/e2e/smoke.mjs` (playwright-core + tizim Chrome).
- Avtomatik test va qo'lda tekshirilmagan jonli integratsiya alohida yoziladi.

## Commits
- Kichik, mazmunli commit'lar; xabar inglizcha, imperative (`Add physics world`, `Fix crouch ceiling check`).
- Secret, `.env`, `node_modules`, build artefaktlar commit qilinmaydi.

## Handoff
Sessiya oxirida: `task.md`, `qlindi.md`, `AI_MEMORY.md`, `changelog.md`, `next-session.md` (+ kerak bo'lsa `architecture.md`, `decisions.md`, `bug-report.md`).
