# Task list — CS Tactical FPS

> `[x]` — bajarildi **va tekshirildi** (dalil `qlindi.md` da). `[ ]` — bajarilmagan.
> `[~]` — qisman (sababi yonida yozilgan). Task ID'lar o'zgarmaydi.

## Phase 0 — Planning & Initialization

- [x] T-000.1 12 ta AI memory / loyiha hujjati yaratildi
- [ ] T-000.2 Git repository (`main`) va `.gitignore`, `.editorconfig`, `.nvmrc`
- [ ] T-000.3 Monorepo tuzilmasi: `apps/web`, `apps/game-server`, `packages/shared`, `packages/game-logic`, `packages/game-physics`, `docs`, `prisma`
- [ ] T-000.4 Har modul mas'uliyati va import yo'nalishlari (`architecture.md` §2–3)
- [ ] T-000.5 Client ↔ server protokol rejasi (`docs/protocol.md`)
- [ ] T-000.6 Dependency compatibility — real o'rnatish bilan tekshirish (`architecture.md` §9)
- [ ] T-000.7 `scripts/check-boundaries.mjs` — import chegaralarini avtomatik tekshirish
- [ ] T-000.8 Root skriptlar: `dev`, `build`, `typecheck`, `test`, `test:e2e`, `check:boundaries`

## Phase 1 — Core prototype

### TASK 001 — Initial 3D FPS prototype
- [ ] 001.1 Next.js app (`apps/web`) + Tailwind + R3F Canvas
- [ ] 001.2 3D environment: ground, devorlar, yashiklar (map data → mesh)
- [ ] 001.3 Lighting + shadows (directional sun, shadow map)
- [ ] 001.4 First-person kamera + spawn nuqta
- [ ] 001.5 Pointer Lock (bosish → lock, Esc → pauza)
- [ ] 001.6 WASD, Shift, Ctrl, Space boshqaruvi
- [ ] 001.7 Basic HUD (crosshair, holat, FPS)
- [ ] 001.8 Gravity, collision, ground detection, jump
- [ ] 001.9 Test: `npm run dev`, brauzer, typecheck, production build

### TASK 002 — Professional FPS player controller
- [ ] 002.1 Controller React UI'dan mustaqil modul (`game-logic/movement` + `GameRuntime`)
- [ ] 002.2 Acceleration / deceleration, air control
- [ ] 002.3 Walk / run (sprint) / crouch tezliklari config'da
- [ ] 002.4 Crouch: collider va kamera balandligi silliq o'zgaradi; ship ostida turib bo'lmaydi
- [ ] 002.5 Jump: coyote time + jump buffer
- [ ] 002.6 Mouse sensitivity sozlamasi (UI + localStorage + Zod), invert Y
- [ ] 002.7 Yaw 360° erkin, pitch ±89° bilan cheklangan
- [ ] 002.8 Key binding'lar alohida config'da
- [ ] 002.9 Unit testlar (movement, look)

### TASK 003 — FPS physics system (Rapier)
- [ ] 003.1 `PhysicsWorld` — React'siz, Node'da ham ishlaydi
- [ ] 003.2 `CharacterBody` (KCC): gravity, ground/wall/box collision, slope, autostep, snap-to-ground
- [ ] 003.3 Fixed timestep (64 Hz, accumulator, max sub-steps) + render interpolatsiya
- [ ] 003.4 Collision groups (`WORLD`, `PLAYER`, `HITBOX`, `PROJECTILE`, `TRIGGER`, `DEBRIS`)
- [ ] 003.5 Surface detection (material + normal)
- [ ] 003.6 Reusable API: raycast (o'q), projectile (granata), sensor (bombsite)
- [ ] 003.7 Safety net: `killY` dan pastga tushsa respawn
- [ ] 003.8 Barcha qiymatlar config orqali
- [ ] 003.9 Integration testlar (real Rapier)

### TASK 004 — Audit (Senior Code Review)
- [ ] 004.1 Audit hisoboti `bug-report.md` da (Critical/High/Medium/Low)
- [ ] 004.2 Tuzatishlar — alohida tasdiqlangan task orqali (TASK 005)

## Phase 2 — Weapons & combat
- [ ] Qurol config tizimi (damage, fire rate, spread, recoil, magazine, price, speed modifier)
- [ ] Hitscan otish (`PhysicsWorld.raycast`, `WORLD | HITBOX`)
- [ ] Recoil pattern + spread (harakat/crouch/havo ta'siri)
- [ ] Reload, ammo, qurol almashtirish (slot 1–5)
- [ ] Pichoq (melee)
- [ ] Sniper scope (zoom darajalari, sensitivity multiplier, scope overlay)
- [ ] Hitbox'lar (bosh/tana/oyoq) va zarar multiplikatorlari
- [ ] HP (100) va armor (kevlar, dubulg'a) zarar modeli
- [ ] O'lim, spectator kamera
- [ ] Granatalar: HE (zarar radiusi), flash (ko'rish chizig'i), smoke (hajm, ko'rinishni to'sish)
- [ ] Granata otish fizikasi (`createProjectile`, sakrash, to'xtash)
- [ ] Kill feed (UI, hodisa navbati)
- [ ] First-person qurol modeli/animatsiyasi (original low-poly)

## Phase 3 — Round & game rules
- [ ] Jamoalar: Hujumchilar (`attack`) / Himoyachilar (`defense`) (D-009)
- [ ] 5v5 slotlar, bot bilan to'ldirish
- [ ] Raund state machine: freeze time → buy time → live → bomb planted → round end
- [ ] Bomba: tashish, tushirish, olish, faqat bombsite'da qo'yish (sensor), plant vaqti
- [ ] Defuse: vaqt, defuse kit bilan tezroq, to'xtatilsa qaytadan
- [ ] G'alaba shartlari (eliminatsiya, portlash, zararsizlantirish, vaqt tugashi)
- [ ] Match formati: 15 raund (D-017 tasdiqlash), tomon almashishi
- [ ] Pul iqtisodi: boshlang'ich pul, kill mukofoti, raund g'alaba/mag'lubiyat bonusi, ketma-ket mag'lubiyat bonusi, plant bonusi, maksimum
- [ ] Buy menu (UI), buy zone (sensor), buy time
- [ ] Scoreboard

## Phase 4 — Maps
- [ ] Map format kengaytmasi (zonalar: spawn, buy zone, bombsite A/B, rotation, ramp)
- [ ] Map 1: original "cho'l shaharchasi" (2 bombsite, mid, uzun yo'lak) — layout original (D-009)
- [ ] Map 2: original "O'rta yer dengizi qishlog'i" (tor ko'chalar, 2 bombsite) — layout original
- [ ] Bot navigatsiya grafi (waypoint/navmesh) har xarita uchun
- [ ] Map yuklash/tanlash UI
- [ ] Performance: instancing, static geometry birlashtirish

## Phase 5 — Bot AI
- [ ] Navigatsiya (A* waypoint grafida)
- [ ] Ko'rish (raycast line-of-sight, FOV, eshitish)
- [ ] Behavior (state machine / behavior tree): patrol, hujum, bombsite'ga borish, plant, defuse, qochish
- [ ] Nishonga olish: reaksiya vaqti, aniqlik, recoil nazorati — qiyinlik darajalari
- [ ] Bot pul sarflashi (buy logic)
- [ ] Bot'lar serverda ishlaydi (multiplayer bilan bir xil yo'l)

## Phase 6 — Internet multiplayer
- [ ] `apps/game-server` workspace (Colyseus 0.18, Node ≥22)
- [ ] `match` room: 64 Hz authoritative loop
- [ ] Protokol Zod schema'lari (`packages/shared/src/protocol`)
- [ ] Client prediction + reconciliation
- [ ] Boshqa o'yinchilar interpolatsiyasi
- [ ] Lag compensation (hitscan rewind)
- [ ] Rate limit, input validatsiya, kick
- [ ] Reconnect (qisqa uzilishda qayta ulanish)
- [ ] Ping/latency ko'rsatkichi

## Phase 7 — Accounts, rooms, friends
- [ ] PostgreSQL + Prisma 7.10.x schema va migratsiya
- [ ] Auth (guest + akkaunt), session cookie
- [ ] Private room: kod + ixtiyoriy parol
- [ ] Do'stlar ro'yxati (so'rov, qabul, bloklash)
- [ ] Do'stni xonaga taklif qilish (lobby presence, muddatli taklif)
- [ ] Match tarixi va statistika

## Phase 8 — Polish
- [ ] Ovoz: qadam (surface bo'yicha), qurol, UI — original/litsenziyali
- [ ] Sozlamalar: grafik, ovoz, key rebinding
- [ ] Menyu va UI animatsiyalari (Framer Motion)
- [ ] Wallhack'ga qarshi: PVS asosida pozitsiya yuborishni cheklash
- [ ] Performance profiling (draw calls, GC, physics vaqti)
- [ ] Original o'yin nomi va brend (D-009)

## Phase 9 — Deploy & ops
- [ ] CI: typecheck, test, boundaries, build, e2e
- [ ] Web hosting, game server hosting (WebSocket, TLS)
- [ ] PostgreSQL hosting, backup
- [ ] Monitoring va loglar
