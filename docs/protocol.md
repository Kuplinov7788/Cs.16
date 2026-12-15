# Client ↔ Server protokoli (reja)

> Holat: 📋 reja. Implementatsiya — Phase 6 (`task.md`). Bu hujjat `architecture.md` §7 ning batafsil varianti.
> Asos: server-authoritative (D-007), 64 Hz server tick (D-006).

## 1. Transport

- Colyseus 0.18 (`colyseus` server, `@colyseus/sdk` client), WebSocket ustida, production'da faqat `wss://`.
- Room turlari:
  - `lobby` — presence, do'stlar onlayn holati, takliflar.
  - `match` — bitta o'yin (5v5, max 10 o'yinchi + bot'lar). Public (matchmaking) yoki private (kod/parol).
- Ulanish: `joinOrCreate("match", { mapId, mode })` yoki `joinById(roomId, { code, password })`. Auth token `onAuth` da tekshiriladi.

## 2. Client → Server xabarlar

Barcha payload'lar `packages/shared/src/protocol/` dagi Zod schema bilan validatsiya qilinadi (Phase 6 da yoziladi).

| Xabar | Chastota | Payload | Server tekshiruvi |
|---|---|---|---|
| `input` | 64 Hz (3–4 tadan batch, ≈20 paket/s) | `{ seq: u32, tick: u32, buttons: u16 bitmask, yaw: f32, pitch: f32 }[]` | seq monoton; pitch ∈ [-89°, 89°]; yaw chekli; bitmask faqat ma'lum bitlar; ≤ 80 input/s |
| `buy` | hodisa | `{ itemId }` | buy zone ichida, buy time, pul yetarli, slot bo'sh |
| `drop` | hodisa | `{ slot }` | qurol bor |
| `chat` | hodisa | `{ text ≤ 120, scope: "all" \| "team" }` | ≤ 2/s, sanitizatsiya |
| `ready` / `team` | hodisa | `{ team }` | balans, raund holati |

`buttons` bitlari: forward, back, left, right, jump, crouch, sprint, attack, attack2 (scope), reload, use (bomb plant/defuse), slot1..5,
lastWeapon. Bosish hodisalari (`attackPressed`, `reloadPressed`, slot tanlash, `lastWeaponPressed`) alohida yuborilmaydi: server ketma-ket
ikki input'ning `buttons` farqidan oladi (oldin 0 → endi 1). Shuning uchun client tick'dan qisqa bosishni ham kamida bitta input'da 1 qilib
yuboradi (`InputManager` edge'lari). Qurol mantiqi — `game-logic` `stepWeapons` (D-028), client prediction va server bir xil.
Plant/defuse alohida xabar emas — `use` tugmasi + server holati (bombsite sensor, vaqt).

## 3. Server → Client

| Kanal | Chastota | Mazmun |
|---|---|---|
| Colyseus schema state | 20–30 Hz patch | raund holati, vaqt, hisob, o'yinchilar (pozitsiya, yaw/pitch, stance, hp, armor, qurol, tirik), bomba holati |
| `ack` | har patch bilan | `{ lastProcessedSeq, serverTick, position, velocity, stance }` (faqat o'z o'yinchisiga) — reconciliation uchun |
| `event` | hodisa | kill feed, zarar indikatori, ovoz hodisalari (qadam, o'q), raund natijasi |
| private state | patch | faqat egasiga: pul, ammo, inventar, spread seed (`@view` / filter) |

Maxfiylik: dushman jamoasining puli va inventari yuborilmaydi. Phase 8: ko'rinmaydigan dushman pozitsiyasini cheklash (PVS).

## 4. Prediction va reconciliation

1. Client har tick input'ni lokal `stepMovement` (game-logic) + `CharacterBody` (game-physics) bilan qo'llaydi va bufferga saqlaydi.
2. `ack` kelganda: serverdagi holatni olib, `seq > lastProcessedSeq` input'larni qayta qo'llaydi.
3. Farq kichik bo'lsa — silliq tuzatish, katta bo'lsa — snap.

## 5. Boshqa o'yinchilar

Interpolatsiya: ~100 ms (2–3 patch) orqada, ikki snapshot orasida lerp/slerp.

## 6. Lag compensation (hitscan)

Server oxirgi ~1 s hitbox tarixini saqlaydi; `attack` input'i kelganda o'q egasining `RTT/2 + interpDelay` vaqtiga "orqaga qaytarib" raycast qiladi.
Spread deterministik: `hash(spreadSeed, shotIndex)` (D-028) — server har o'yinchiga seed beradi (raund boshida yangilanadi), shuning uchun
client'ning bashorat qilgan o'q izi server natijasiga mos keladi. O'q egasining o'z hitbox'i raycast'dan chiqarib tashlanadi.
Maksimal rewind — 200 ms.

## 7. Xavfsizlik

- Har xabar: Zod validatsiya → rate limit → holat tekshiruvi. Noto'g'ri xabar — drop va hisoblagich; chegaradan oshsa — kick.
- Client yuborgan pozitsiya/zarar/pul **hech qachon** qabul qilinmaydi.
- Private room kodi: `crypto.randomInt` asosida 8 belgi (chalkashtiruvchi belgilarsiz); parol — argon2/bcrypt hash.
- Taklif (invite): faqat do'stga, 10 daqiqa muddat, bir martalik.
