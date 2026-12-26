# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/), versiyalash: SemVer (`0.x` — prototip davri).

## [Unreleased]

## [0.13.0] — 2026-12-26 — TASK 017: barcha qurollar (D-042)
### Added
- **Barcha qurollar:** 8 ta yangi qurol katalogda (Uchqun P-3, Bars D-50, Shamol S-5, Bo'ron S-9, To'fon
  D-12, Sunqor M-4, Kalxat SR-2, Ajdar MG-1) ovozlari bilan; drobovik bir o'qda 9 ta pellet otadi (har biri iz qoldiradi, nishonga
  bitta tegish va bitta kill feed); Uchqun P-3 bir bosishda 3 ta o'q (burst); AR-7 — hujumchilarniki, M-4 — himoyachilarniki.
- **Xarid menyusi bo'limlar bilan:** B — bo'limlar (To'pponchalar, Og'ir qurollar, Pistolet-pulemyotlar, Miltiqlar, Granatalar),
  raqam — bo'lim, yana raqam — sotib olish (keyin yana bo'limlar: B 4 1, 5 1); bo'limda B — orqaga, yuqorida B — yopish. Boshqa
  tomonning quroli ko'rinmaydi.
- **Har qurolning o'z birinchi shaxs modeli** (8 ta yangi: P-3, D-50, S-5, S-9, D-12, M-4, SR-2, MG-1); burst to'pponchada o'q soni
  yonida "×3"; mashqda (Esc) istalgan asosiy qurolni tanlash — 8 ta, pulsiz sinab ko'rish uchun.
- Testlar 410 → 433, e2e 133 → 143 (har bo'limdan xarid va otish: burst — bitta bosishda 3 o'q, drobovik — bitta patron 9 ta iz,
  PP bosib turilganda otadi; mashq tanlovida barcha asosiy qurollar).
### Fixed
- E2E: portlashdan keyin 2-raundni kutish sekin kadrlarda vaqtidan oldin tugardi (BR-031).
- E2E: Sarob va Sohil yo'llarida haydovchi yo'l nuqtasi atrofida aylanib qolardi — nuqtadan o'tishni endi sahifa har kadrda tekshiradi (BR-032).
- Mashq rejimida (bomba yo'q) saytlar yerga chizilmaydi — bomba yo'q joyda bo'yalgan sayt "qo'yish buzilgan" degan taassurot berardi.
- `npm run test:hooks` Node 22–24 da ham ishlaydi (papka o'rniga `scripts/hooks/*.test.mjs`; avval faqat Node 26 da) — BR-029.
### Changed
- Repo GitHub'ga ulandi: `origin` → `github.com/Kuplinov7788/Cs.16`.
- Menyu matnlari v0.13; mashq tavsifi butun arsenalni aytadi.

## [0.12.0] — 2026-12-18 — TASK 016: ovoz (D-041)
### Added
- **Ovoz** — hammasi kod bilan yaratiladi (oscillator va shovqin), fayl yo'q: qadamlar (qum, beton, yog'och, metallda har xil;
  yugurganda tez va baland, cho'kkanda jim), sakrash va qo'nish, har qurolning o'z ovozi (snayper eng baland va uzoq aks sadoli),
  bo'sh magazin, qayta o'qlash, qurol olish, prizma, pichoq, o'q devorga tekkan joyda, nishonga tekkanda tasdiq (zirhda "jiring",
  boshga, yiqitganda), granata chekasi, otish, sakrashi va portlashi, bomba qo'yish va "pip"i (oxiriga tomon tezlashadi — chirog'i
  ham u bilan miltillaydi), katta portlash, raund boshlanishi/natijasi, xarid.
- Dunyodagi ovozlar qayerdan kelsa, o'sha tomondan va masofaga qarab pastroq eshitiladi.
- Esc menyusida **ovoz balandligi** (0 — o'chiq), sozlamalarda saqlanadi; slayderni qo'yib yuborsangiz namuna ovozi. Menyu ochiq
  paytda o'yin ovozi pasayadi.
- Testlar 382 → 410, e2e 125 → 133 (birinchi klikgacha ovoz yo'q, klik yoqadi, otish, qadamlar, granata, menyu, slayder, bomba).
### Fixed
- E2E: Sohil yo'lida sayt chetida to'xtab qolish poygasi (BR-028).

## [0.11.0] — 2026-12-17 — TASK 015: Map 2 "Sohil" va performance (D-040)
### Added
- **Sohil** — original qirg'oq qishlog'i (bosh menyuda tanlanadi, `/play?mode=rounds&map=sohil`): hujumchilar janubda, himoyachilar
  shimolda. **A** — bandargoh (zinapoyali 2 m yuk supasi, konteyner), **B** — zaytun hovlisi (juvoz, bochkalar), markazda maydon,
  sharqda uzun sohil yo'li, orasida tor ko'chalar. Oq suvoqli uylar, cherepitsa tomlar, ko'k darcha va eshiklar, tosh yo'l.
  5 ta himoyachi nishon, har birining o'z nomi.
- Yangi teksturalar: oq suvoq, cherepitsa, tosh yo'l, bo'yalgan taxta.
- Xarita yordamchilari: zinapoya istalgan yo'nalishda, reja blokiga tom plitasi.
- Testlar 353 → 382, e2e 118 → 125 (Sohil menyuda, spawn'dan A ga yurib bomba qo'yish, draw call uchala xaritada).
### Changed
- **Performance:** xarita bir xil ko'rinishdagi qutilar bitta mesh qilib chiziladi — draw call/kadr Training Yard 45 → 24,
  Sarob 89 → 29 (Sohil 30); ko'rinish va soyalar o'zgarmadi. E2E chegarasi 400 → 50.
- `task.md`: yangi TASK 016 (ovoz) va TASK 017 (barcha qurollar) — foydalanuvchi navbati; menyu matnlari v0.11.

## [0.10.0] — 2026-12-17 — TASK 014: Map 1 "Sarob" (D-039)
### Added
- **Sarob** — original cho'l shaharchasi (bosh menyuda tanlanadi, `/play?mode=rounds&map=sarob`): hujumchilar janubi-g'arbda,
  himoyachilar shimoli-sharqda. **A** — shimoldagi qal'a hovlisi (zinapoyali 2 m minora), **B** — sharqdagi karvonsaroy (ayvon),
  markazda bozor (quduq, rastalar), g'arbda uzun ko'cha, janubda bozor ko'chasi. 5 ta himoyachi nishon (saytlarda, minorada,
  bozorda, ayvonda) — har birining o'z nomi kill feed va jadvalda.
- Yangi teksturalar: xom g'isht devorlar va yo'l-yo'l soyabonlar.
- Xarita tekshiruvi kengaydi (testlar): har spawn'dan ikkala saytga yo'l bor, himoyachilar saytga oldinroq yetadi, uzun ko'cha
  ochiq, tomlarga chiqib bo'lmaydi; real fizikada yurish, zinapoya va bomba qo'yish.
- E2E: Sarob'ni menyuda tanlash, spawn'dan B ga yurib bomba qo'yish; draw call o'lchovi (Training Yard 45, Sarob 89 — TASK 015 uchun).
- Testlar 335 → 353, e2e 110 → 118.
### Changed
- "Raundlar" tavsifi xaritaga bog'liq emas ("Himoyachi nishonlarni yiqiting"); menyu matnlari v0.10.

## [0.9.0] — 2026-12-17 — TASK 013: xarita formati va xarita tanlash (D-038)
### Added
- **Bosh menyuda xarita tanlash:** ro'yxatdagi har xarita nomi va tavsifi bilan; "Mashg'ulot maydoni" va "Raundlar" tanlangan
  xaritani ochadi (`/play?map=training`, `/play?mode=rounds&map=training`). Bunday xarita bo'lmasa — "Bunday xarita yo'q".
- **B sayti** Training Yard'da — sharqiy rampa platformasi ustida (sayt belgisi platformada). Bombani A yoki B ga qo'yish mumkin.
- **Himoyachilar spawn'i va xarid zonasi** (shimoli-sharqda): tomonlar almashsa o'yinchi u yerda paydo bo'ladi va xarid qiladi.
- Esc menyusida xarita nomi.
- Xarita tekshiruvi (testlar va `check:node`): spawn'lar tomonli va o'z xarid zonasida, saytda emas; saytlar va tomonlarning zonalari
  kesishmaydi; spawn'lar bir-biriga juda yaqin emas; 0.4–0.5 m "noqulay" to'siq yo'q (BR-026).
- Testlar 318 → 335, e2e 106 → 110.
### Changed
- Spawn'lar tomonga bog'landi (`SpawnPoint.team`); menyu matnlari v0.9.

## [0.8.0] — 2026-12-16 — TASK 012: pul iqtisodi, xarid, scoreboard (D-037)
### Added
- **Pul** "Raundlar" rejimida: $1000 bilan, to'pponcha (Qalqon P-9) va pichoq bilan boshlaysiz. Yiqitish qurol turiga qarab
  to'laydi (to'pponcha $350, avtomat $250, snayper $150, pichoq $1200, granata $350), raund g'alabasi $3000 (bomba portlasa
  $3300), mag'lubiyat $1500 va har ketma-ket mag'lubiyatga +$450, bombani qo'ysangiz +$250; eng ko'pi $12 000.
- **Xarid menyusi (B):** spawn atrofidagi xarid zonasida, muzlatish va raundning birinchi 20 soniyasida. Ochiq paytda 1–5
  sotib oladi: Lochin AR-7, Burgut SR-1, Guldurak HE, Chaqin FB, Tuman SG; narx va nega olib bo'lmasligi ko'rinadi
  ("pul yetmaydi", "sizda bor", "to'la"). Vaqt tugasa yoki zonadan chiqsangiz menyu o'zi yopiladi.
- Sotib olingan qurol keyingi raundga o'tadi (o'qlari to'ladi); ishlatilgan granata qaytmaydi. "Qaytadan boshlash" — yana $1000
  va to'pponcha.
- **Hisob jadvali (Tab):** ikkala tomon, yiqitganlar, yiqilganlar, pulingiz.
- HUD: pul va oxirgi tushum ("+3000"), "B — xarid · 0:17".
- CLAUDE.md qonuni Claude Code hook'lari bilan majburiy (D-036): 12 hujjat o'qilmaguncha Bash/Edit/Write bloklanadi, kontekst
  siqilsa qaytadan; `npm run test:hooks` (`verify` ichida).
- Testlar 289 → 318, e2e 92 → 106.
### Changed
- Raundlarda pauza menyusidagi asosiy qurol tanlovi yo'q (qurol sotib olinadi); menyu matnlari v0.8.

## [0.7.0] — 2026-12-16 — TASK 011: bomba (D-035)
### Added
- **Bomba** "Raundlar" rejimida: raund boshida u sizda (5). Training Yard'dagi **A saytiga** (yerda sariq chiziq va harf) boring,
  bombani oling va chap tugmani 3 s bosib turing — qo'yiladi. Keyin 40 s: portlasa — raund sizniki (nishonlar ham yiqiladi).
- G — bombani tashlash; ustidan yurib qayta olasiz.
- HUD: "Bomba sizda", saytda — qanday qo'yish, qo'yish chizig'i, tabloda qizil "BOMBA 0:39", "Bomba qo'yildi — A sayti",
  "bomba portladi". Yerdagi bomba modeli miltillaydi (oxiriga yaqin tezroq), katta portlash.
- Zararsizlantirish qoidasi (10 s, kit bilan 5 s) tayyor — o'yinda bot'lar bilan keladi.
- Testlar 257 → 289, e2e 79 → 92.
### Fixed
- Menyu (Esc) baland bo'lsa "O'ynash" tugmasi ekrandan yuqoriga chiqib, bosib bo'lmasdi (720p) — endi panel yuqoridan
  boshlanadi va aylantiriladi (BR-027).

## [0.6.0] — 2026-12-16 — TASK 010: raundlar (D-034)
### Added
- **Raundlar** (bosh menyu → "Raundlar", `/play?mode=rounds`): siz — Hujumchilar, mashq nishonlari — Himoyachilar. Har raundda uchala
  nishonni vaqt (1:55) tugaguncha yiqiting; 15 raund, 8 g'alaba o'yinni yutadi.
- Raund boshida 5 s muzlatish (atrofga qarash mumkin, yurish va otish yo'q), raund oxirida 5 s natija, keyin hamma joyiga qaytadi
  (o'qlar va granatalar yangi, nishonlar turadi).
- HUD: hisob, raund raqami, taymer, "Raund sizniki / boy berildi", "G'alaba / Mag'lubiyat"; pauza menyusida "Qaytadan boshlash".
- Raund qoidalari serverga tayyor sof funksiya sifatida (tomon almashishi va durang bilan, nishonlarga qarshi tomon almashmaydi).
- Testlar 240 → 257, e2e 69 → 79.
### Changed
- `qlindi.md` va `decisions.md` bo'limlari xronologik tartibga keltirildi (matn o'zgarmadi).

## [0.5.0] — 2026-12-16 — TASK 009: granatalar (D-033)
### Added
- Granatalar (4, qayta bosilsa — boshqa turi): **Guldurak HE** (portlash, 7 m gacha zarar, devor to'sadi), **Chaqin FB**
  (ko'r qiladi — masofa va qarash burchagiga qarab, devor orqasida ta'sir qilmaydi), **Tuman SG** (15 s tutun buluti).
- Otish: tugmani bosib turish — cheka tortiladi, qo'yib yuborish — otiladi; chap — uzoqqa, o'ng — yaqinga, ikkalasi — o'rtaga.
- Uchayotgan granata, portlash olovi, tutun bulutlari, oq ekran, qo'ldagi granata modeli va otish animatsiyasi, HUD'da soni.
- Mashqda portlagan granata qaytariladi.
- Testlar 218 → 240, e2e 64 → 69.
### Changed
- `CLAUDE.md`: har sessiya boshida hujjatlarni to'liq o'qish qonuni; `AGENTS.md`: `check:node`.

## [0.4.0] — 2026-12-16 — TASK 008: snayper, pichoq, qurol modeli (D-030)
### Added
- **Burgut SR-1** snayper miltig'i: o'ng tugma — prizma (40° → 15° → o'chiq), silliq zoom, prizma overlay, zoom'ga mos sezgirlik;
  prizmasiz aniqlik past, prizmada sekin yurish; bolt — otgandan keyin prizma tushadi va qaytadi.
- **Tig'** pichog'i (3): chap tugma — tez zarba, o'ng — kuchli sanchish; qisqa masofa, o'q izi yo'q; HUD'da o'q soni ko'rinmaydi.
- Birinchi shaxs qurol modellari (avtomat, to'pponcha, snayper, pichoq): olish, qayta o'qlash, otish turtkisi, yurishda tebranish,
  pichoq silkinishi, o'q chaqnashi; devorga kirmaydi.
- Pauza menyusida asosiy qurol tanlovi (AR-7 / SR-1), sozlamalarda saqlanadi; boshqaruv ro'yxatida o'ng tugma.
- O'yin paytida o'ng tugma kontekst menyusini ochmaydi.
- Testlar 189 → 218, e2e 55 → 64.

## [0.3.2] — 2026-12-16
### Fixed (ochiq bug'lar: TASK 005 qoldig'i va TASK 007 review)
- **BR-003:** bordyur va pog'onalarda (≤ 0.4 m) qotish yo'q — 0.3 m da 24 → 1 tick, 0.38–0.4 m ga endi chiqiladi.
- **BR-008 (D-031):** packages oddiy Node'da ishlaydi (native type stripping, `.ts` importlar) — game-server uchun to'siq yo'q.
- **BR-015 (D-032):** nonce'li CSP (`proxy.ts`): skriptlar uchun `'unsafe-inline'` yo'q; sahifalar dinamik render.
- **BR-016:** `scripts/*.mjs` va `e2e/*.mjs` typecheck qilinadi, packages va `*.mjs` lint qilinadi; brauzer kodida Node modullari taqiqlangan.
- **BR-024:** kill feed qurol nomi runtime config'idan; e2e qiymatlarni o'yindan o'qiydi (`?debug=1` → `config()`).
### Added
- `npm run check:node` (`verify` ichida): packages'ni oddiy Node'da yuklab, qisqa simulyatsiya.
- Testlar 182 → 189, e2e 53 → 55.
### Changed
- `engines.node` ≥ 22.18. BR-025 qabul qilindi (sabab `bug-report.md`).

## [0.3.1] — 2026-12-16
### Fixed (TASK 007 review, `bug-report.md` BR-020–BR-023)
- Nishon respawn'dan oldin turadi: hitbox'lar qaytgan paytda tana tik (avval 0.3 s yotgan tanaga o'q o'tib ketardi).
- Bosh hitbox'i ikki quti (bo'yin + bosh): yelka ustidagi havo endi headshot emas.
- Zirh: 1 balldan kam yutgan zarba ham kamida 1 ball oladi; `armorPenetration` [0, 1] ga qisiladi.
- Test: respawn tick'ida uzilgan o'q tegadi (tick tartibi himoyalangan); hitbox → ko'rinadigan tana teskari tekshiruvi.
- Testlar 180 → 182.

## [0.3.0] — 2026-12-16
### Added (TASK 007 — zarar modeli, D-029)
- Hitbox zonalari: bosh ×4, ko'krak ×1, qorin ×1.25, oyoq ×0.75 (masofa bo'yicha kamayishdan keyin).
- HP (100) va zirh: tana zirhi ko'krak/qorinni, dubulg'a boshni himoya qiladi; qurolning `armorPenetration` ulushi o'tadi,
  qolganini zirh yutadi (0.5 ball / zarar), zirh tugasa qisman. Oyoq himoyasiz.
- Mashq nishonlari "dushman": yaqin — zirhsiz, o'rta — zirh + dubulg'a, uzoq — zirh. O'ladi (orqaga yiqiladi, o'q o'tib ketadi),
  3 s dan keyin to'liq HP/zirh bilan qayta turadi. Maketda zirh plitalari va dubulg'a ko'rinadi.
- HUD: "Zarba" qatorida zona, "Nishon" qatorida oxirgi nishonning jonli HP/zirhi ("yiqildi"), kill feed (o'ng yuqori, 5 ta, 5 s,
  boshga tegsa belgi), hit marker turlari (oq — oddiy, sariq — bosh, qizil — o'ldirish).
- Physics: hitbox `zone`, `setEnabled`, o'q nuri o'chirilgan hitbox va o'q egasining hitbox'larini darhol o'tkazib yuboradi.
- Testlar: 143 → 180 (+37), e2e 46 → 53 (+7).
### Changed
- `damageAtDistance` endi yaxlitlamaydi (yaxlitlash zirhdan keyin, `applyDamage` da); `TargetHitEvent` zona, zirh zarari va o'lim bilan.
- Soya xaritasi nishon harakatlanayotgan kadrlarda qayta chiziladi (D-027 kengaytmasi); draw call/kadr 35 (stand alohida mesh).
- Menyu matnlari v0.3.

## [0.2.0] — 2026-12-15
### Added (TASK 006 — qurol tizimi asosi, D-028)
- Ikki original qurol: **Lochin AR-7** (avtomat, 600 rpm, 30/90) va **Qalqon P-9** (yarim avtomat to'pponcha, 13/52).
  Config: zarar, masofa bo'yicha kamayish, otish oralig'i, magazin/zaxira, reload, deploy, narx, tezlik koeffitsiyenti, spread, recoil pattern.
- Otish (hitscan), ammo, reload (R; bo'sh magazinda bosish ham), slotlar (1–5), oldingi qurol (Q), deploy vaqti.
- Spread (harakat, havo, cho'kish), deterministik seed; recoil pattern, ko'rinish recoil bilan siljiydi va qaytadi.
- Qurol qo'lda bo'lsa yurish sekinroq (avtomat × 0.88, to'pponcha × 0.96).
- "Training Yard" ga 3 ta mashq nishoni (original maket, tekkanda qizil chaqnaydi); devor va yerdagi o'q izlari (64 tagacha).
- HUD: qurol nomi va "magazin / zaxira", reload yozuvi, oxirgi zarba (zarar · masofa), crosshair'da hit marker.
- Physics: `PLAYER_CLIP` layer, `createHitbox` / `createPlayerClip`, `castBullet` (`HitscanWorld`).
- Testlar: 99 → 143 (+44), e2e 36 → 46 (+10).
### Changed
- E2E tezlik tekshiruvlari qurol koeffitsiyentini hisobga oladi; menyu matnlari v0.2.
- Draw call/kadr 28 → 31 (har nishon bitta mesh).

## [0.1.1] — 2026-12-15
### Fixed (TASK 005, audit topilmalari — `bug-report.md`, `qlindi.md` Q-010)
- Tez sichqoncha burilishlari endi yo'qolmaydi: katta delta faqat pointer lock'dan keyingi 100 ms da tashlanadi (BR-001).
- Tik qiyalikka itarilganda saqlangan tezlik haqiqiy harakatga teng (BR-002).
- Past ship ostida o'yinchi tik turib qotib qolmaydi: `canStand` to'liq balandlikni tekshiradi (BR-005).
- Sakrash balandligi config'ga mos (1.101 → 1.05 m, BR-017); respawn kadridagi manfiy interpolatsiya (BR-010).
- Pointer lock rad etilsa menyu xabar beradi (`pointerlockerror`, BR-013).
- WebGL ishlamasa o'yinning o'z xato oynasi chiqadi (BR-012).
- Boundary check relative importlarni ham tekshiradi (BR-009).
- E2E'dagi flaky tekshiruvlar (UI kutilmasdan o'qilardi, BR-019).
### Added
- O'yin boshlangach sahifani tark etishda tasdiq so'raladi (`beforeunload`) — Ctrl+W himoyasi (BR-007).
- Xavfsizlik: Content-Security-Policy (nonce'siz, `'wasm-unsafe-eval'`), HSTS; debug hook faqat `?debug=1` (BR-015, qisman).
- `DEFAULT_RENDER_CONFIG` (`shared/config/render.ts`); 11 ta yangi unit/integration test (88 → 99), 4 ta yangi e2e tekshiruv (32 → 36).
### Changed
- Performance: shadow map bir marta chiziladi; menyu ochiqligida 10 FPS render (draw call/kadr 54 → 28) — D-027 (BR-014).
- `GameCanvas` memo bilan (BR-011). Ichki paketlar bir-biriga `"*"` bilan bog'landi (versiya ko'tarishda `npm ls` buzilmaydi).

## [0.1.0] — 2026-12-14
### Added
- **Monorepo** (npm workspaces): `apps/web`, `packages/shared`, `packages/game-logic`, `packages/game-physics`;
  `apps/game-server` va `prisma` — reja (README). `scripts/check-boundaries.mjs` — import chegaralari tekshiruvi.
- **packages/shared:** `Vec3`/quaternion math, config (movement, physics, controls, mouse), Zod `userSettingsSchema`,
  `CharacterCollider` interfeysi, map tiplari (`collision`/`visible` flag'lari bilan).
- **packages/game-logic:** `stepMovement` (acceleration/deceleration, air control, walk/run/crouch, coyote time, jump buffer),
  `applyLookDelta` (yaw 360°, pitch ±89°, sensitivity, invert Y), "Training Yard" xaritasi, `validateMapDefinition`.
- **packages/game-physics:** `PhysicsWorld` (Rapier 0.21), `CharacterBody` (KCC), `FixedTimestep` (64 Hz),
  collision groups, `raycast` / `createProjectile` (CCD) / `createSensorBox`, `refreshQueries`.
- **apps/web:** Next.js 16 — bosh menyu (`/`) va o'yin (`/play`); R3F sahna (protsedural retro teksturalar, soyalar, sky, fog);
  React'siz `GameRuntime` va `InputManager` (Pointer Lock, raw mouse fallback); HUD (10 Hz); menyu overlay
  (sensitivity, invert Y, standart sozlamalar, fullscreen + Keyboard Lock); security header'lar; favicon.
- **Testlar:** 88 ta Vitest (unit + real Rapier integration) va 32 bandli brauzer smoke e2e (`next start` va `next dev`).

### Fixed (implementatsiya davomida, `qlindi.md` Q-006)
- Xarita yuklangach scene query'lar geometriyani ko'rmasligi (zero-dt step).
- Yerga tegib spawn bo'lganda KCC harakatni bloklashi (skin offset).
- KCC micro-stutter: 3.6% tick'da harakat yo'qolishi (yerda gravity push olib tashlandi).
- `trigger` ↔ `player` collision group xatosi; HUD 8.6 Hz → 10 Hz; three r187 shadow map warning; favicon 404.

### Known issues
- `bug-report.md` ga qarang (audit natijalari va ma'lum cheklovlar).

## [0.0.1] — 2026-12-14
### Added
- Loyiha hujjatlari: AI memory fayllari (12 ta), `docs/protocol.md`, game-server va prisma rejalari.
