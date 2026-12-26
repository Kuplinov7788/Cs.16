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
| `packages/shared` | ✅ | Tiplar, `Vec3` math, **barcha config** (movement, physics, controls, mouse, render, weapons, combat, targets, rules, economy, maps — xarita qoidalari), Zod schema'lar (settings, kelajakda protokol), map tiplari, `HitZone`, `CharacterCollider` / `HitscanWorld` interfeyslari | Runtime logika, Rapier, React |
| `packages/game-logic` | ✅ | Deterministik o'yin qoidalari: harakat (`stepMovement`), qarash (`applyLookDelta`), qurollar (`stepWeapons`, `resolveShot`), zarar modeli (`applyDamage`, HP/zirh — D-029), raundlar (`stepMatch` — D-034), bomba (`rules/bomb.ts` — D-035), iqtisod (`economy/`: pul, xarid — D-037), xaritalar (data, registr, tomon spawn'lari, bombsite'lar, buy zone'lar, validator — D-038). Kelajakda: bot qarorlari | Rendering, DOM, Rapier'ga to'g'ridan bog'lanish |
| `packages/game-physics` | ✅ | Rapier world, xaritadan collider qurish, `CharacterBody` (KCC), fixed timestep, collision groups, raycast / shape query / projectile / sensor API | O'yin qoidalari, React, three.js |
| `apps/web` | ✅ | Next.js UI, R3F rendering, `GameRuntime` (modullarni bog'laydi), input, ovoz (`game/audio`, Web Audio — D-041), HUD, sozlamalar | Avtoritativ qarorlar (multiplayer'da) |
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

Qurollar uchun xuddi shu usul (D-028): `HitscanWorld { castBullet(origin, direction, maxDistance, ignoreTargetId?): BulletHit | null }`
(`shared`), `PhysicsWorld` amalga oshiradi, `resolveShot` (game-logic) faqat interfeysni biladi; testlarda soxta dunyo.
`BulletHit` hitbox egasi (`targetId`) va zonasini (`zone`) qaytaradi; zarar: `resolveShot` (masofa × zona) → `applyDamage` (zirh, HP) — D-029.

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

Tekshiruv: `npm run check:boundaries` (`scripts/check-boundaries.mjs`): bare importlar (`allow`/`deny`), `@/` alias'lar
(`aliasAllow`) va relative importlar — resolve qilingan yo'l `relativeRoots` dan chiqmasligi kerak (BR-009).

**Packages oddiy Node'da (D-031):** `packages/*` build qilinmaydi — Next/Vitest ularni bundle qiladi, game-server esa Node'ning
native type stripping'i bilan to'g'ridan-to'g'ri yuklaydi. Shuning uchun packages'da relative import doim mavjud `.ts` faylni
nomlaydi (`./maps/index.ts`) va faqat o'chiriladigan TS sintaksisi (`erasableSyntaxOnly`: enum/namespace/parameter properties yo'q).
`npm run check:node` buni haqiqiy Node'da tekshiradi.

## 4. Fayl tuzilmasi

```
.
├── apps/
│   ├── web/                          # @tactical/web (Next.js App Router)
│   │   ├── src/app/                  # layout, sahifalar: / (menyu), /play (o'yin)
│   │   ├── src/components/game/      # R3F: GameShell, GameCanvas, MapView, Lighting, FirstPersonCamera, TargetsView, ImpactMarks
│   │   ├── src/components/hud/       # Hud (ammo, zarba/nishon qatorlari), Crosshair (hit marker turlari), KillFeed, PauseOverlay,
│   │   │                             #   RoundPanel, BombPanel, EconomyPanel (pul, xarid menyusi), ScoreboardPanel (Tab)
│   │   ├── src/game/runtime/         # GameRuntime (React'siz)
│   │   ├── src/game/input/           # InputManager, pointer lock
│   │   ├── src/game/audio/           # ovoz (D-041): recipes (hodisa → sintez qatlamlari), mix (ovozlar, balandlik, quloq), SoundEngine
│   │   ├── src/game/runtime/*.test.ts # runtime integration testlari (Vitest, real Rapier)
│   │   ├── src/game/render/          # protsedural teksturalar, world-UV box geometriya, birlashtirilgan xarita mesh'lari
│   │   │                             #   (mapMesh, D-040), nishon maketi (zonalar, zirh, yiqilish)
│   │   ├── src/stores/               # Zustand: settings (persist + Zod), hud (snapshot, hit marker turi, kill feed)
│   │   ├── src/i18n/uz.ts            # UI matnlari
│   │   ├── src/app/icon.svg          # favicon (original)
│   │   ├── e2e/smoke.mjs             # brauzer smoke test (playwright-core + Chrome; start/dev rejim)
│   │   └── AGENTS.md                 # Next.js 16 avtomatik yaratadi (D-025)
│   └── game-server/                  # 📋 README (reja)
├── packages/
│   ├── shared/src/
│   │   ├── config/                   # movement, physics, controls, mouse, render, weapons, combat, targets, rules, economy, maps, audio, settings (Zod)
│   │   ├── math/vec3.ts
│   │   └── types/                    # input, player, character, combat (HitZone), map, match (Team), weapon, hitscan
│   ├── game-logic/src/
│   │   ├── combat/                   # HealthState, applyDamage (zona × zirh/dubulg'a, o'lim)
│   │   ├── movement/                 # stepMovement, wishDirection, movementState
│   │   ├── look/                     # applyLookDelta
│   │   ├── weapons/                  # stepWeapons, resolveShot, aim (spread), random (deterministik hash)
│   │   ├── rules/                    # stepMatch: raund fazalari, g'alaba, hisob, tomon almashishi (D-034); bomb (D-035)
│   │   ├── economy/                  # money (kill, raund to'lovi, seriya), buy (buy time, zona, narx, xarid) — D-037
│   │   └── maps/                     # registr (MAPS, MAP_IDS, DEFAULT_MAP_ID), queries (spawnsFor, supportsRounds), validateMap,
│   │                                 #   build (ASCII reja → qutilar, tom plitasi, istalgan yo'nalishdagi zinapoya — D-039, D-040),
│   │                                 #   trainingGround, sarob (Map 1), sohil (Map 2)
│   └── game-physics/src/
│       ├── rapier.ts                 # initPhysics (idempotent WASM init)
│       ├── PhysicsWorld.ts           # world, map colliders, step, queries
│       ├── CharacterBody.ts          # KCC → CharacterCollider
│       ├── FixedTimestep.ts          # accumulator
│       ├── collisionGroups.ts        # layer'lar va preset'lar (PLAYER_CLIP ham)
│       └── queries.ts                # raycast / projectile / sensor / hitbox (zona, setEnabled) / player clip tiplari
├── prisma/                           # 📋 README (reja)
├── docs/protocol.md                  # client ↔ server protokoli (reja)
├── scripts/check-boundaries.mjs      # + check-node-import.mjs, hooks/doc-law.mjs (D-036)
├── .claude/settings.json             # Claude Code hook'lari: CLAUDE.md qonuni (D-036)
└── *.md                              # AI memory hujjatlari
```

## 5. Runtime oqimi (client, single-player prototip)

1. `/play?mode=…&map=<id>` → `GameShell` (client component) `parsePlayParams()` (noma'lum xarita — xato oynasi, hech narsa yuklanmaydi,
   D-038) → `GameRuntime.create({ mapId, mode })`: Rapier WASM init → `PhysicsWorld` → `loadMap(map)` → har nishon uchun zonali
   hitbox'lar + player clip, HP/zirh → `CharacterBody` o'yinchi tomonining spawn'ida (`spawnsFor`; tomon almashsa — boshqa spawn).
   Bosh menyu havolalari `playHref(mapId, mode)` (registrdagi xaritalar, "Raundlar" — `supportsRounds`).
2. Har kadr (`useFrame`): `runtime.update(frameDt)`:
   - sichqoncha delta → `applyLookDelta` (yaw/pitch darhol);
   - `FixedTimestep` → 64 Hz qadamlar: `sampleMovement()` + `sampleWeapon()` → `stepMovement(…, speedScale)` → `CharacterBody.move()`
     → vaqti kelgan nishonlar respawn (hitbox'lar yoqiladi) → `world.step()` → `stepWeapons()` (ko'z pozitsiyasidan) → har o'q
     `resolveShot()` → `castBullet()` → `applyDamage()` (nishon HP/zirh) → o'lsa hitbox'lar o'chadi, `onKill`; o'q izlari
     (ring buffer 64), `onTargetHit` (hit marker darhol, turi: oddiy/bosh/o'ldirish);
   - safety net: oyoq `killY` dan pastga tushsa → spawn'ga qaytarish.
3. Kamera: `getCameraPose(alpha)` — oldingi va joriy tick orasida interpolatsiya + crouch bo'yicha ko'z balandligi; yaw/pitch ga recoil
   qo'shiladi; `fov` — prizma darajasi yoki `baseFovDeg`, `FirstPersonCamera` unga silliq yaqinlashadi (D-030).
   Qurol modeli: `Viewmodel` (`useFrame` priority 1) avval dunyoni, keyin `clearDepth` bilan o'z sahnasini chizadi;
   `getViewmodelState()` → `viewmodelPose()` (sof animatsiya, `game/render/viewmodelModel.ts`); model qurol id'si bo'yicha
   (`VIEWMODEL_FOR_WEAPON`, D-042). Pichoq zarbalari `stepWeapons().strikes`
   → `resolveStrike()` (qisqa nur, qat'iy zarar) → o'qlar bilan umumiy `damageTarget()`.
   Granatalar (D-033): `stepWeapons().throws` → `throwGrenade()` (`createProjectile`, CCD) → har tick `physics.step()` dan keyin
   `updateGrenades()` → `grenadeDetonates()` → `detonate()`: HE — `lineOfSight` + `explosionDamageAt` → `damageTarget()`; flash —
   `lineOfSight` + `flashAmount` → o'yinchi ko'rligi (`getFlashAmount`, `FlashOverlay`); smoke — bulut ro'yxati (`forEachSmoke`).
   Render: `GrenadeEffects` (uchayotgan granata, olov shari, tutun `InstancedMesh`).
   Raundlar (D-034, `mode: 'rounds'`): tick boshida muzlatish bo'lsa input `holdStill` / `holdFire` dan o'tadi; tick oxirida
   `stepRound()` → `stepMatch({ alive })` (o'yinchi tomoni 1, nishonlar tomoni — tirik nishonlar soni); `roundStart` →
   `resetRound()` (spawn, qurollar, nishonlar, granatalar); faza o'zgarsa HUD darhol. `RoundPanel` (hisob, taymer, banner).
   Bomba (D-035): qo'yish mumkin bo'lsa harakat `holdStill`; qurollardan keyin `stepBomb()` (G — tashlash, `stepPlant`, yerdagi
   bomba fizikasi va olish), so'ng `stepMatch({ alive, bomb })`; `detonation` → `detonateBomb()` (zarar, katta portlash).
   Render: `BombView` (sayt belgisi — `bombsiteMarkers`, yerdagi bomba — `getBombPose`), HUD: `BombPanel`.
   Iqtisod (D-037): tick'da qurol inputidan keyin `stepMenus(sampleUi())` — Tab (scoreboard), B (menyu faqat `buyTicksLeft > 0` va
   o'z buy zone'ida, aks holda yopiladi); menyu ochiq bo'lsa raqam kategoriyani ochadi yoki uning bandini `buy()` qiladi (D-042:
   `BUY_CATEGORIES`, tomon bo'yicha `buyCategoryItems`; B — orqaga/yopish) va `stepWeapons` ga `selectSlot: null`.
   Drobovik (D-042): bitta patron — bir xil `shotIndex` li N ta o'q; har biri `resolveShot` → `applyHit` (zarar, iz), nishonga xabar
   (`reportHit`: last hit, tegish ovozi, hit marker, kill feed) patron bo'yicha bir marta (`mergeHitReports`).
   Pul: `damageTarget` (o'lim → `killRewardFor`), plant tugaganda `plantReward`, `roundEnd` → `payRound` (`roundPayout` ikkala
   guruhga, pul faqat o'yinchiga). `roundStart` → `resetRound(fresh)`: yangi match/halftime — yangi loadout va boshlang'ich pul,
   aks holda `restockWeapons`. HUD: `round.economy` (pul, buy vaqti, menyu bandlari rad sababi bilan), `round.scoreboard`.
   Ovoz (D-041): tick ichida runtime `SoundEvent` larni halqa buferga yozadi (qadam — `movementSounds`, qurollar — `weaponSounds`,
   tegishlar, granata sakrashi — `bounceSound`, bomba "pip"i — `stepBeeps`, raund/xarid signallari). Kadrda `SoundSystem`
   (`FirstPersonCamera` dan keyin) `soundsSince(seq)` bilan yangilarini o'qiydi va `SoundEngine.play()` ga beradi: `soundRecipe()` →
   oscillator/shovqin + filtr + envelope, dunyodagisi `PannerNode` orqali, `VoicePool` chegarasi, master → limiter. Listener — kamera
   pozasi (`listenerAxes`). `AudioContext` o'yin konteyneridagi birinchi klik/tugmada (`unlock`), menyu ochiq — master × 0.25.
4. HUD: runtime har ~100 ms snapshot'ni Zustand `hudStore` ga yozadi; hit va kill hodisalari store'ga darhol (kill feed: 5 ta, 5 s).
   Nishon animatsiyasi: `targetDeathAge` / `targetRespawnAge` (interpolatsiyalangan) → `TargetsView` yiqilish burchagi; nishon
   harakatlanayotgan kadrlarda soya xaritasi qayta chiziladi (D-027, D-029).
   Render: shadow map bir marta chiziladi; menyu ochiq bo'lsa canvas har 100 ms render qilinadi, simulyatsiya 64 Hz da davom etadi (D-027).
   Xarita `MapView` da `buildMapMeshes(map)` guruhlari bilan: har `(look, castShadow)` — bitta mesh (qutilar world-UV va aylanishi
   bilan bitta geometriyaga pishirilgan, ko'rinmas clip'lar yo'q), draw call xarita qutilari soniga bog'liq emas (D-040).
   Canvas xatosi (masalan WebGL yo'q) `CanvasErrorBoundary` → menyudagi xato oynasi. O'yin boshlangach `beforeunload` tasdig'i (Ctrl+W).
5. Unmount: `runtime.dispose()` — listener'lar, Rapier world, pointer lock bo'shatiladi.

## 6. Fizika (game-physics)

- **Timestep:** `1 / tickRate` (64 Hz), `maxSubSteps` = 8, frame dt 0.25 s bilan cheklanadi (tab fonda qolganda "spiral of death" yo'q).
- **Character:** capsule (radius 0.35 m, bo'yi 1.8 m tik / 1.2 m crouch), KCC: offset 0.02, slope climb 46°, slide 30°,
  autostep 0.4 m, snap-to-ground 0.3 m. Capsule oyoqdan `skinWidth` yuqorida turadi (D-021).
- **Gravity:** faqat havoda; yerda vertikal tezlik 0, kontaktni snap-to-ground ushlaydi (D-020).
- **Tick shartnomasi:** har tick: `CharacterBody.move()` (barcha personajlar) → `PhysicsWorld.step()` bir marta.
  `move()` step'siz ketma-ket chaqirilsa (reconciliation replay) collider o'zi sinxronlanadi.
- **Scene query'lar:** Rapier 0.21 BVH faqat `step()` da yangilanadi → `refreshQueries()` (zero-dt step), `loadMap()` ichida avtomatik (D-022).
- **Map solid flag'lari:** `collision: false` — faqat vizual; `visible: false` — ko'rinmas clip brush (zinapoya ramp'i, D-023).
- **Crouch → stand:** `canStand()` — tekshiruv capsule'i (radius − skin, tepasi feet + balandlik + 2·skin = 1.84 m) bilan
  `intersectionWithShape` (o'z collider'i bundan mustasno). Ship ostida turib bo'lmaydi (BR-005).
- **Devor/ship aniqlash:** KCC kontakt normal.y < −0.7 → ship; normal.y < cos(maxSlopeClimbAngle) → devor (chiqib bo'lmaydigan
  qiyalik ham), shunda saqlangan tezlik haqiqiy harakatga teng bo'ladi (BR-002). Istisno — pog'ona: yerda turib qirraga tegilganda
  `stepAhead()` autostep tekshiruvlarini takrorlaydi (yuqoriga, oldinga, pastga + ustki yuza ray'i); ≤ `autostepMaxHeight` yassi
  pog'ona devor hisoblanmaydi, tezlik saqlanadi va KCC 0–5 tick'da chiqadi (BR-003).
- **Xarita qoidasi:** yurib chiqiladigan pog'ona ≤ 0.4 m; sakrab o'tiladigan to'siq ≥ 0.5 m; 0.4–0.5 m oralig'idan qochiladi
  (yumaloq tag qisman chiqib, tebranadi — BR-026). Zinapoyalar — clip ramp bilan (D-023). 0.9.0 dan validator ushlaydi
  (`DEFAULT_MAP_RULES`, D-038): qirra = ust − ostidagi eng baland pastroq yuza; raund xaritasi qoidalari ham shu yerda (spawn tomoni,
  zonalar, saytlar, spawn masofasi). Xaritaning "o'ynaladiganligi" (yo'llar, himoyachilar saytga oldinroq, tomga chiqib bo'lmaslik)
  — `game-logic/test/floorGrid.ts` yurish to'ri bilan testlarda (D-039).
- **Surface detection:** oyoq ostiga qisqa raycast → collider'ning `SurfaceMaterial`i (`sand`, `concrete`, `wood`, `metal`) + normal.
- **Reusable API (keyingi bosqichlar uchun):** `raycast()` (natijada `targetId` va `zone` ham), `castBullet()` (`HitscanWorld`),
  `createHitbox({ targetId, zone })` (faqat o'q ko'radi, harakatni to'smaydi; `setEnabled` — o'chirilgan hitbox va `ignoreTargetId`
  egasining hitbox'larini nur predicate bilan darhol o'tkazib yuboradi, D-029), `createPlayerClip()` (faqat o'yinchini to'sadi),
  `createProjectile()` (granata — dynamic sphere, restitution), `createSensorBox()` (bombsite/buy zone). Umumiy shape query (`intersectsShape`) hali yo'q — kerak bo'lganda qo'shiladi
  (S-004 da aniqlandi: oldin bu yerda mavjud deb yozilgan edi).
  Yangi hitbox/clip'dan keyin `refreshQueries()`.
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
- HTTP header'lar: CSP — `apps/web/src/proxy.ts` har so'rovda yangi nonce bilan (`src/security/csp.ts`, D-032): skriptlar faqat
  nonce bilan (`'strict-dynamic'`, `'unsafe-inline'` yo'q), Rapier uchun `'wasm-unsafe-eval'`, `frame-ancestors 'none'`; sahifalar
  dinamik render (`connection()` root layout'da). Qolganlari `next.config.ts` da: HSTS, `nosniff`, `X-Frame-Options: DENY`,
  Referrer/Permissions-Policy. Multiplayer'da `connect-src` ga game-server WebSocket manzili qo'shiladi.

## 9. Dependency moslik

> 2026-12-14 holati. "Tekshirildi" ustuni — real o'rnatish va build natijasi.

| Paket | Versiya | Peer talabi | Tekshirildi |
|---|---|---|---|
| next | 16.5.1 | react ^18.2 \|\| ^19 | ✅ build + e2e |
| react / react-dom | 19.3.1 | — | ✅ |
| @react-three/fiber | 9.8.2 | react >=19 <19.4, three >=0.156 | ✅ (warning: BR-004) |
| @react-three/drei | 10.7.9 | fiber ^9, react ^19 | ✅ (`Sky`) |
| three / @types/three | 0.187.0 | — | ✅ |
| @dimforge/rapier3d-compat | 0.21.0 | — (WASM inline) | ✅ brauzer + Node 26 |
| zustand | 5.1.0 | react >=18 | ✅ |
| framer-motion | 15.0.2 | react ^18 \|\| ^19 | ✅ |
| tailwindcss + @tailwindcss/postcss | 4.3.5 | — | ✅ |
| zod | 4.6.7 | — | ✅ |
| typescript | 6.0.3 | eslint-config-next: `<6.1.0` (D-003 tasdiqlandi) | ✅ |
| vitest | 5.1.2 | — | ✅ |
| playwright-core | 1.66.0 | tizim Google Chrome | ✅ |
| eslint + eslint-config-next | 9.39.x + 16.5.1 | eslint >=9 | ✅ (eslint 9 "deprecated" ogohlantirishi: BR-006) |
| colyseus / @colyseus/sdk | 0.18.x | Node ≥22 | 📋 (Phase 6) |
| prisma / @prisma/client | 7.10.x | `latest`=8.0.0-rc — ishlatilmaydi | 📋 (Phase 7) |

Node: ≥22 (Colyseus talabi), lokal muhit: Node 26.11.1, npm 11.20.0. `npm install` peer konfliktsiz o'tdi (2026-12-14).
Eslatma: `@types/three` o'z ichida `@dimforge/rapier3d-compat@0.12.0` ni tortadi — faqat tiplar uchun, bundle'ga kirmaydi.

## 10. Tekshiruv buyruqlari

| Buyruq | Nima tekshiradi |
|---|---|
| `npm run check:boundaries` | §3 import qoidalari (game core — `runtime`, `input`, `audio` — da React/three/zustand yo'qligi ham) |
| `npm run typecheck` | 4 workspace, strict TS + `scripts/*.mjs`, `e2e/*.mjs` (`tsconfig.scripts.json`, checkJs) |
| `npm run test` | Vitest: shared, game-logic, game-physics (real Rapier), web runtime |
| `npm run lint` | ESLint: `apps/web` (next core-web-vitals + typescript, React Compiler) va root config (packages, `*.mjs`) |
| `npm run check:node` | Packages oddiy Node'da: import + Rapier bilan qisqa simulyatsiya (D-031) |
| `npm run build` | Next.js production build |
| `npm run test:e2e` / `test:e2e:dev` | Brauzer smoke: `next start` / `next dev` + tizim Chrome |
| `npm run test:hooks` | Claude Code hook'lari — CLAUDE.md qonuni to'sig'i (`scripts/hooks/doc-law.mjs`, D-036) |
| `npm run verify` | boundaries + typecheck + test + test:hooks + check:node + build |
