# Architecture — CS Tactical FPS

> Holat belgilari: ✅ mavjud va tekshirilgan · 🟡 qisman · 📋 faqat reja.
> Batafsil tarmoq protokoli: [`docs/protocol.md`](docs/protocol.md).

## 1. Umumiy ko'rinish

```
                ┌──────────────────────────── Browser ────────────────────────────┐
                │  apps/web (Next.js, React, R3F, Zustand, Tailwind, Framer)      │
                │   ├─ UI / HUD (React)          ← Zustand snapshot (10 Hz)       │
                │   ├─ R3F scene (render only)   ← GameRuntime.getCameraPose()     │
                │   └─ GameRuntime (React'siz)                                     │
                │        ├─ InputManager (keyboard, mouse, pointer lock)           │
                │        ├─ @tactical/game-logic  (movement, look, maps)          │
                │        └─ @tactical/game-physics (Rapier world, KCC, queries)   │
                └───────────────▲────────────────────────────┬────────────────────┘
                     state/snap │ WebSocket (Colyseus)        │ input (seq, buttons, yaw, pitch)
                ┌───────────────┴────────────────────────────▼────────────────────┐
                │  apps/game-server (Node.js, Colyseus)                  📋        │
                │   ├─ Room: lobby / match (authoritative 64 Hz loop)              │
                │   ├─ @tactical/game-logic + @tactical/game-physics (bir xil kod) │
                │   └─ Prisma → PostgreSQL (users, friends, invites, matches)      │
                └──────────────────────────────────────────────────────────────────┘
```

Asosiy g'oya: **o'yin qoidalari va fizika — React'siz, DOM'siz package'larda.** Shu sabab bir xil kod
brauzerda (prediction) va serverda (authority) ishlaydi.

## 2. Modullar va mas'uliyat

| Modul | Holat | Mas'uliyat | Mas'uliyati EMAS |
|---|---|---|---|
| `packages/shared` | ✅ | Tiplar, `Vec3` math, **barcha config** (movement, physics, controls, mouse), Zod schema'lar (settings, kelajakda protokol), map tiplari | Runtime logika, Rapier, React |
| `packages/game-logic` | ✅ | Deterministik o'yin qoidalari: harakat (`stepMovement`), qarash (`applyLookDelta`), xaritalar (data). Kelajakda: raund, iqtisod, qurol, bomba, bot qarorlari | Rendering, DOM, Rapier'ga to'g'ridan bog'lanish |
| `packages/game-physics` | ✅ | Rapier world, xaritadan collider qurish, `CharacterBody` (KCC), fixed timestep, collision groups, raycast / shape query / projectile / sensor API | O'yin qoidalari, React, three.js |
| `apps/web` | ✅ | Next.js UI, R3F rendering, `GameRuntime` (modullarni bog'laydi), input, HUD, sozlamalar | Avtoritativ qarorlar (multiplayer'da) |
| `apps/game-server` | 📋 | Colyseus room'lar, avtoritativ simulyatsiya, input validatsiya, lag compensation, matchmaking, private room | UI |
| `prisma` | 📋 | PostgreSQL schema va migratsiyalar | O'yin simulyatsiyasi |
| `docs` | ✅ | Protokol va qo'shimcha texnik hujjatlar | — |

### Dependency inversion: `CharacterCollider`
`game-logic` Rapier'ni bilmaydi. U `packages/shared` dagi `CharacterCollider` interfeysi bilan ishlaydi:

```ts
interface CharacterCollider {
  move(desiredDelta: Vec3): CharacterMoveResult; // position, grounded, hitCeiling, surface
  setStance(stance: Stance): boolean;            // false → turish uchun joy yo'q
  canStand(): boolean;
  teleport(feet: Vec3): void;
}
```

`game-physics` dagi `CharacterBody` shu interfeysni Rapier KCC bilan amalga oshiradi; `game-logic` testlarida esa
oddiy "fake" collider ishlatiladi.

## 3. Import yo'nalishlari (qat'iy)

```
shared  ◄──  game-logic
   ▲            ▲
   │            │
game-physics    │
   ▲            │
   └──── apps/web, apps/game-server ────┘
```

| Modul | Import qilishi mumkin | Import qilishi MUMKIN EMAS |
|---|---|---|
| `@tactical/shared` | `zod` | boshqa workspace, react, three, rapier, DOM API |
| `@tactical/game-logic` | `@tactical/shared` | react, three, rapier, next, DOM, `@tactical/game-physics` |
| `@tactical/game-physics` | `@tactical/shared`, `@dimforge/rapier3d-compat` | react, three, next, DOM, `@tactical/game-logic` |
| `apps/web` | barcha `@tactical/*`, react, three, R3F, drei, zustand, framer-motion | `apps/game-server` |
| `apps/game-server` | barcha `@tactical/*`, colyseus, prisma | `apps/web`, react, three |

Tekshiruv: `npm run check:boundaries` (`scripts/check-boundaries.mjs`).

## 4. Fayl tuzilmasi

```
.
├── apps/
│   ├── web/                          # @tactical/web (Next.js App Router)
│   │   ├── src/app/                  # layout, sahifalar: / (menyu), /play (o'yin)
│   │   ├── src/components/game/      # R3F: GameShell, GameCanvas, MapView, Lighting, FirstPersonCamera
│   │   ├── src/components/hud/       # Hud, Crosshair, PauseOverlay
│   │   ├── src/game/runtime/         # GameRuntime (React'siz)
│   │   ├── src/game/input/           # InputManager, pointer lock
│   │   ├── src/game/render/          # protsedural teksturalar
│   │   ├── src/stores/               # Zustand: settings (persist), hud
│   │   ├── src/i18n/uz.ts            # UI matnlari
│   │   └── e2e/smoke.mjs             # brauzer smoke test (playwright-core + Chrome)
│   └── game-server/                  # 📋 README (reja)
├── packages/
│   ├── shared/src/
│   │   ├── config/                   # movement, physics, controls, mouse, settings (Zod)
│   │   ├── math/vec3.ts
│   │   └── types/                    # input, player, character, map
│   ├── game-logic/src/
│   │   ├── movement/                 # stepMovement, wishDirection, movementState
│   │   ├── look/                     # applyLookDelta
│   │   └── maps/                     # MapDefinition'lar (training)
│   └── game-physics/src/
│       ├── rapier.ts                 # initPhysics (idempotent WASM init)
│       ├── PhysicsWorld.ts           # world, map colliders, step, queries
│       ├── CharacterBody.ts          # KCC → CharacterCollider
│       ├── FixedTimestep.ts          # accumulator
│       ├── collisionGroups.ts        # layer'lar va preset'lar
│       └── queries.ts                # raycast / projectile / sensor tiplari
├── prisma/                           # 📋 README (reja)
├── docs/protocol.md                  # client ↔ server protokoli (reja)
├── scripts/check-boundaries.mjs
└── *.md                              # AI memory hujjatlari
```

## 5. Runtime oqimi (client, single-player prototip)

1. `/play` → `GameShell` (client component) `GameRuntime.create()` ni chaqiradi: Rapier WASM init → `PhysicsWorld` →
   `loadMap(trainingMap)` → `CharacterBody` spawn nuqtada.
2. Har kadr (`useFrame`): `runtime.update(frameDt)`:
   - sichqoncha delta → `applyLookDelta` (yaw/pitch darhol);
   - `FixedTimestep` → 64 Hz qadamlar: `InputManager.sample()` → `stepMovement()` → `CharacterBody.move()` → `world.step()`;
   - safety net: oyoq `killY` dan pastga tushsa → spawn'ga qaytarish.
3. Kamera: `getCameraPose(alpha)` — oldingi va joriy tick orasida interpolatsiya + crouch bo'yicha ko'z balandligi.
4. HUD: runtime har ~100 ms snapshot'ni Zustand `hudStore` ga yozadi.
5. Unmount: `runtime.dispose()` — listener'lar, Rapier world, pointer lock bo'shatiladi.

## 6. Fizika (game-physics)

- **Timestep:** `1 / tickRate` (64 Hz), `maxSubSteps` = 8, frame dt 0.25 s bilan cheklanadi (tab fonda qolganda "spiral of death" yo'q).
- **Character:** capsule (radius 0.35 m, bo'yi 1.8 m tik / 1.2 m crouch), KCC: offset 0.02, slope climb 46°, slide 30°,
  autostep 0.4 m, snap-to-ground 0.3 m.
- **Crouch → stand:** `canStand()` — tik capsule bilan `intersectionWithShape` (o'z collider'i bundan mustasno). Shift ostida turib bo'lmaydi.
- **Surface detection:** oyoq ostiga qisqa raycast → collider'ning `SurfaceMaterial`i (`sand`, `concrete`, `wood`, `metal`) + normal.
- **Reusable API (keyingi bosqichlar uchun):** `raycast()` (o'q), `createProjectile()` (granata — dynamic sphere, restitution),
  `createSensorBox()` (bombsite/buy zone), `intersectsShape`.
- **Collision groups:** `decisions.md` D-019.

## 7. Multiplayer (reja) — server-authoritative

Qisqacha (to'liq: `docs/protocol.md`):
- Transport: Colyseus room'lar, WebSocket (TLS — `wss://`).
- Client → server: `input` (seq, tick, buttons bitmask, yaw, pitch) 64 Hz; `buy`, `chat`, `ready` — Zod bilan validatsiya.
- Server → client: Colyseus schema state (20–30 Hz patch) + `ack(lastInputSeq)` + event'lar (kill feed, ovoz, raund).
- Client prediction + reconciliation (o'zi), interpolation (boshqalar, ~100 ms buffer), server lag compensation (hitscan).

## 8. Xavfsizlik

- Client hech narsani hal qilmaydi: zarar, pul, pozitsiya, raund — server.
- Har bir kiruvchi xabar Zod schema + rate limit (masalan, input ≤ 80/s, chat ≤ 2/s); limitdan oshsa — drop, takrorlansa — kick.
- Yaw/pitch diapazon, tugma bitmask, seq monoton o'sishi tekshiriladi; teleport/speed hack — serverda imkonsiz (pozitsiya server hisoblaydi).
- Private room: taxmin qilib bo'lmaydigan kod (crypto random), ixtiyoriy parol (hash). Taklif faqat do'stga, muddati bilan.
- Auth: session/JWT httpOnly cookie; Prisma — parametrlangan so'rovlar; `.env` git'ga kirmaydi; env Zod bilan tekshiriladi.
- Ma'lumot sizib chiqishi (wallhack'ga qarshi): keyinchalik ko'rinmaydigan dushman pozitsiyasini yubormaslik (PVS) — Phase 8.
- Client debug hook faqat o'qish uchun va faqat `?debug=1` bilan (multiplayer'da server ma'lumotiga ta'sir qilmaydi).

## 9. Dependency moslik

> 2026-12-14 holati. "Tekshirildi" ustuni — real o'rnatish va build natijasi.

| Paket | Versiya | Peer talabi | Tekshirildi |
|---|---|---|---|
| next | 16.5.x | react ^18.2 \|\| ^19 | ⏳ |
| react / react-dom | 19.3.x | — | ⏳ |
| @react-three/fiber | 9.8.x | react >=19 <19.4, three >=0.156 | ⏳ |
| @react-three/drei | 10.7.x | fiber ^9, react ^19 | ⏳ |
| three / @types/three | 0.187.x | — | ⏳ |
| @dimforge/rapier3d-compat | 0.21.x | — (WASM inline) | ⏳ |
| zustand | 5.1.x | react >=18 | ⏳ |
| framer-motion | 15.0.x | react ^18 \|\| ^19 | ⏳ |
| tailwindcss + @tailwindcss/postcss | 4.3.x | — | ⏳ |
| zod | 4.6.x | — | ⏳ |
| typescript | 6.0.x | (D-003) | ⏳ |
| vitest | 5.1.x | — | ⏳ |
| playwright-core | 1.66.x | tizim Chrome | ⏳ |
| colyseus / @colyseus/sdk | 0.18.x | Node ≥22 | 📋 (Phase 6) |
| prisma / @prisma/client | 7.10.x | `latest`=8.0.0-rc — ishlatilmaydi | 📋 (Phase 7) |

Node: ≥22 (Colyseus talabi), lokal muhit: Node 26.11.1, npm 11.20.0.
