# Decisions — CS Tactical FPS

> Qabul qilingan qarorlar (ADR uslubida). Qaror o'zgarsa, eskisi o'chirilmaydi:
> "Holat: almashtirildi → D-xxx" deb belgilanadi va yangi qaror qo'shiladi.
> Status: `Qabul qilindi` | `Vaqtinchalik (default)` | `Almashtirildi`.

---

## D-001 — Texnologiya steki
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi (foydalanuvchi belgilagan)
- **Qaror:** Web browser; Next.js + TypeScript; Three.js + React Three Fiber + Drei; Rapier physics;
  Colyseus + WebSocket; Node.js backend; PostgreSQL + Prisma; Zustand; Tailwind CSS; Framer Motion; Zod.
- **Sabab:** foydalanuvchi talabi.

## D-002 — Monorepo: npm workspaces
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** npm workspaces (`apps/*`, `packages/*` — ro'yxat root `package.json` da aniq yozilgan).
- **Sabab:** npm 11 tizimda bor, pnpm yo'q; qo'shimcha vosita (Turborepo/Nx) hozircha kerak emas.
- **Oqibat:** workspace faqat `package.json` bo'lgan papka. Hali kodi yo'q modul (game-server) workspace emas.

## D-003 — TypeScript 6.0.x (7.0 emas)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `typescript@~6.0.3`.
- **Sabab:** npm'da `latest` = 7.0.2 (Go'da yozilgan native compiler). Next.js build vaqtida TypeScript'ning JS API'sidan
  foydalanadi; 7.0 bilan moslik kafolatlanmagan. 6.0 — JS asosidagi oxirgi barqaror major.
- **Qayta ko'rish:** Next.js TS 7 ni rasman qo'llab-quvvatlaganda.

## D-004 — Rapier to'g'ridan-to'g'ri (`@dimforge/rapier3d-compat`), `@react-three/rapier` emas
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Fizika `packages/game-physics` da, React'siz, sof Rapier API bilan.
- **Sabab:** (1) server-authoritative — xuddi shu fizika kodi Node.js serverda ishlashi kerak;
  (2) fizika React render loop'dan ajratilishi kerak; (3) fixed timestep'ni o'zimiz boshqaramiz.
  `-compat` paketida WASM base64 ichida — bundler sozlamasiz brauzerda ham, Node'da ham ishlaydi.

## D-005 — Kinematic Character Controller + capsule
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** O'yinchi — `kinematicPositionBased` rigid body + capsule collider, harakat Rapier
  `KinematicCharacterController` (autostep, snap-to-ground, slope limit) orqali.
- **Sabab:** dynamic body FPS uchun "sirpanchiq" va prognoz qilib bo'lmaydigan; KCC deterministik va
  server/client'da bir xil natija beradi (prediction uchun muhim).

## D-006 — Fixed tick 64 Hz, render interpolatsiya
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Simulyatsiya 64 Hz fixed timestep (accumulator, max sub-step limit). Kamera pozitsiyasi ikki tick
  orasida interpolatsiya qilinadi. Sichqoncha bilan qarash (yaw/pitch) **har kadrda** qo'llanadi.
- **Sabab:** FPS'ga bog'liq bo'lmagan fizika; multiplayer'da server tick bilan bir xil qadam.

## D-007 — Server-authoritative multiplayer
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi (implementatsiya Phase 6 da)
- **Qaror:** Client faqat input (tugmalar, yaw/pitch, seq) yuboradi. Server simulyatsiya qiladi, zarar, pul, raund,
  bomba holatini hal qiladi. Client: prediction + reconciliation (o'z o'yinchisi), interpolatsiya (boshqalar).
  Hitscan uchun serverda lag compensation.
- **Sabab:** cheat'ga qarshi asosiy himoya; adolatli o'yin.

## D-008 — O'lchov birliklari va koordinatalar
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** metr, sekund, radian. Y — yuqori. `yaw = 0` → -Z yo'nalishiga qaraydi. O'yinchi pozitsiyasi — **oyoq nuqtasi**.

## D-009 — Original kontent (intellektual mulk)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:**
  - Janr mexanikalari (5v5, bomba, iqtisod, raundlar) — erkin foydalaniladi.
  - Mavjud tijorat o'yinlarining **nomi, logotipi, xarita layout'i, modeli, teksturasi, ovozi** ko'chirilmaydi.
  - Xaritalar faqat **muhit g'oyasidan** ilhomlanadi: "cho'l shaharchasi" va "O'rta yer dengizi qishlog'i" —
    layout original, 2 ta bombsite standart janr tuzilmasi bilan.
  - Jamoalar o'yin ichida: **Hujumchilar (Attackers)** — bomba qo'yadi; **Himoyachilar (Defenders)** — zararsizlantiradi.
    Kodda: `attack` / `defense`.
  - O'yin ichidagi nom: hozircha neytral "TACTICAL FPS"; ommaga chiqishdan oldin original brend tanlanadi.
  - Grafik: 2000-yillar low-poly retro uslubi, protsedural (kod bilan yaratilgan) teksturalar.
- **Sabab:** huquqiy xavfsizlik va loyihaning mustaqil mahsulot bo'lishi.

## D-010 — Crouch: Ctrl + C (muqobil)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Crouch = `ControlLeft`/`ControlRight` va muqobil `KeyC`. Pauza menyusida "To'liq ekran" tugmasi:
  fullscreen + Keyboard Lock API (Chromium) — `Ctrl+W` tabni yopib yuborishining oldini oladi.
- **Sabab:** brauzerlar `Ctrl+W` ni `preventDefault` bilan to'xtatishga ruxsat bermaydi (fullscreen + keyboard lock'dan tashqari).

## D-011 — Xarita = sof ma'lumot (`MapDefinition`)
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Xarita geometriyasi (box solid'lar, material, spawn nuqtalar) — `packages/game-logic/src/maps/` da sof data.
  Renderer (web), fizika (game-physics) va kelajakda server shu bitta manbadan foydalanadi.

## D-012 — UI holati: Zustand, HUD 10 Hz
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** O'yin simulyatsiyasi React state'da saqlanmaydi (`GameRuntime` klassida). HUD uchun snapshot Zustand
  store'ga ~10 Hz bilan yoziladi — keraksiz React render'lar oldini olish uchun.

## D-013 — Sozlamalar Zod bilan validatsiya
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Foydalanuvchi sozlamalari (`mouseSensitivity`, `invertY`) `packages/shared` dagi Zod schema bilan tekshiriladi,
  `localStorage` da saqlanadi. Noto'g'ri qiymat → default.

## D-014 — Test strategiyasi
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Unit/integration — Vitest (har package'da). Brauzer smoke e2e — `playwright-core` + tizimdagi Google Chrome
  (`channel: 'chrome'`, alohida brauzer yuklab olinmaydi). Arxitektura chegaralari — `scripts/check-boundaries.mjs`.

## D-015 — game-server va prisma keyinroq
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** `apps/game-server/` va `prisma/` hozir faqat reja (README). Kod Phase 6–7 da yoziladi. Soxta/bo'sh kod yozilmaydi.
- **Dependency moslik (2026-12-14 tekshirildi):** `colyseus@0.18.x` (Node ≥22) + client `@colyseus/sdk@0.18.x`;
  Prisma `latest` tegi hozir `8.0.0-rc` — **barqaror 7.10.x** ishlatiladi.

## D-016 — Grafik: protsedural retro teksturalar
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Teksturalar `CanvasTexture` orqali kodda yaratiladi (shovqin, plita, yog'och yashik), `NearestFilter` bilan retro ko'rinish.
  Tashqi asset'lar keyin, litsenziyasi tekshirilgan holda qo'shiladi.

## D-017 — Match formati: 15 raund
- **Sana:** 2026-12-14 · **Holat:** Vaqtinchalik (default), Phase 3 da foydalanuvchi bilan tasdiqlanadi
- **Default:** maksimum 15 raund; 8 g'alaba qozongan jamoa yutadi; 7-raunddan keyin tomonlar almashadi.
- **Ochiq savol:** "15 raund" — jami 15 raundmi yoki har tomonga 15 tami (MR15)?

## D-018 — Harakat modeli
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Default harakat — yurish (walk); `Shift` — yugurish (sprint); `Ctrl` — crouch. Gorizontal tezlik
  acceleration/deceleration bilan maqsad tezlikka yaqinlashadi; havoda cheklangan air-control, momentum saqlanadi.
  Sakrash: coyote time + jump buffer. Barcha qiymatlar `packages/shared/src/config/movement.ts` da.

## D-019 — Collision groups
- **Sana:** 2026-12-14 · **Holat:** Qabul qilindi
- **Qaror:** Rapier 32-bit interaction groups: `WORLD`, `PLAYER`, `HITBOX`, `PROJECTILE`, `TRIGGER`, `DEBRIS`.
  Preset'lar `packages/game-physics/src/collisionGroups.ts` da. Bullet raycast: `WORLD | HITBOX`; granata: `WORLD`;
  trigger (bombsite, buy zone) — sensor.
