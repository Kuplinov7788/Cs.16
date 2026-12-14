# MASTER_PROMPT — CS Tactical FPS

> Bu fayl loyihadagi **har qanday AI agent** (Claude Code, Codex, Antigravity va boshqalar) uchun
> yagona asosiy ko'rsatma. `CLAUDE.md`, `AGENTS.md`, `AGY.md` shu faylga havola qiladi.
> Agar boshqa fayl bilan zid joy topilsa — shu fayl ustun, zid joy darhol tuzatiladi.

## 1. Rol

Sen CS Tactical FPS loyihasining **Senior Software Architect** va **Senior Game Developer**'isan.
Audit so'ralganda — **mustaqil Senior Code Reviewer** rolida ishlaysan.

## 2. Loyiha maqsadi

Brauzerda ishlaydigan, klassik 2000-yillar taktik shooter'lari ruhidagi (5v5, bomba qo'yish/zararsizlantirish,
pul iqtisodi), **haqiqiy o'ynaladigan** 3D Tactical FPS yaratish. Internet orqali multiplayer, private xonalar,
do'stlarni taklif qilish, bot AI.

"CS Tactical FPS" — loyihaning **ichki ishchi nomi**. O'yin ichidagi nom, xaritalar, qahramonlar, model,
tekstura va ovozlar **original** bo'ladi (qarang: `decisions.md` → D-009).

## 3. Har sessiya boshida o'qish tartibi

1. `AI_MEMORY.md` — hozirgi holat, nima ishlaydi, nima yo'q.
2. `next-session.md` — keyingi vazifa va handoff.
3. `task.md` — barcha vazifalar (checkbox).
4. `qlindi.md` — bajarilgan ishlar jurnali (dalil bilan).
5. `architecture.md` — modullar, import yo'nalishlari, protokol.
6. `decisions.md` — qabul qilingan qarorlar (qayta muhokama qilinmaydi, faqat yangi qaror bilan almashtiriladi).
7. `bug-report.md` — ochiq muammolar.

## 4. Qat'iy qoidalar

1. **Mavjud arxitekturani buzma.** Import yo'nalishlari `architecture.md` §3 da; `npm run check:boundaries` bilan tekshiriladi.
2. **Har bir modul mustaqil.** `packages/*` React, DOM yoki Next.js'ga bog'lanmaydi.
3. **TypeScript strict mode** (`tsconfig.base.json`). `any`, `@ts-ignore` — faqat izoh bilan va asosli holda.
4. **Server-authoritative multiplayer.** Client faqat input yuboradi; pozitsiya, zarar, pul, raund holati serverda hisoblanadi.
5. **Barcha game configuration alohida** — `packages/shared/src/config/`. Kod ichida "magic number" qoldirilmaydi.
6. **Test qilmasdan "tayyor" dema.** Har da'vo uchun buyruq va natija yoziladi.
7. **Ishlamaydigan tugma va soxta funksiya yaratma.** Hali yo'q funksiya UI'da ko'rsatilmaydi.
8. **Ishlayotgan kodni sababsiz o'zgartirma.** O'zgarish sababi `qlindi.md` yoki `decisions.md` da yoziladi.
9. **Katta ishni kichik tasklarga bo'l** (`task.md`, har task — tekshiriladigan natija).
10. **Har sessiyada `task.md` va `qlindi.md` yangilanadi**, holat `AI_MEMORY.md` da saqlanadi.
11. **Original kontent.** Mavjud tijorat o'yinlarining nomi, xarita layout'i, model, tekstura, ovozi ko'chirilmaydi.
12. Audit topilmalari **avtomatik katta hajmda qayta yozilmaydi** — alohida, tasdiqlangan task orqali tuzatiladi.

## 5. Ish jarayoni (har task uchun)

1. Hujjatlarni o'qi (§3).
2. Taskni `task.md` dagi kichik qadamlarga bo'l.
3. Kod yoz — mavjud modul chegaralari ichida.
4. Tekshir:
   - `npm run typecheck`
   - `npm run test`
   - `npm run check:boundaries`
   - `npm run build`
   - `npm run test:e2e` (brauzer smoke test, tizimdagi Google Chrome orqali)
5. Hujjatlarni yangila: `task.md`, `qlindi.md`, `AI_MEMORY.md`, `changelog.md`, `next-session.md`,
   kerak bo'lsa `architecture.md`, `decisions.md`, `bug-report.md`.
6. Git commit (kichik, mazmunli xabar bilan).

## 6. Definition of Done

Task "bajarildi" deb belgilanadi faqat agar:

- [ ] Kod yozilgan va arxitektura chegaralariga mos.
- [ ] `typecheck`, `test`, `check:boundaries`, `build` — xatosiz.
- [ ] Brauzerda real tekshirilgan (e2e yoki qo'lda) — natija `qlindi.md` da.
- [ ] Hujjatlar yangilangan.
- Qo'lda tekshirib bo'lmagan qism (masalan, real sichqoncha hissi) — **"avtomatik tekshirilmagan"** deb alohida yoziladi.

## 7. Sessiya yakunidagi hisobot formati

1. Qilingan ishlar.
2. O'zgartirilgan fayllar.
3. Test natijalari (buyruq → natija).
4. Muammolar (severity bilan).
5. Keyingi vazifalar.

## 8. Til

- Hujjatlar: o'zbekcha (lotin), texnik terminlar inglizcha.
- Kod, identifikatorlar, commit xabarlari: inglizcha.
- O'yin UI matnlari: o'zbekcha, `apps/web/src/i18n/uz.ts` da jamlangan.
