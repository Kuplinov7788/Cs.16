# prisma — reja (📋)

> Hozircha schema yo'q (decisions.md → D-015). Phase 7 da `schema.prisma` yoziladi.
> Versiya: Prisma **7.10.x** (barqaror). npm `latest` tegi hozir `8.0.0-rc` — ishlatilmaydi.

## Rejalashtirilgan modellar

| Model | Asosiy maydonlar | Izoh |
|---|---|---|
| `User` | id, username (unique), displayName, passwordHash?, createdAt | guest akkaunt ham bo'lishi mumkin |
| `Session` | id, userId, expiresAt, createdAt | httpOnly cookie |
| `Friendship` | id, requesterId, addresseeId, status (`PENDING`/`ACCEPTED`/`BLOCKED`), createdAt | (requesterId, addresseeId) unique |
| `RoomInvite` | id, roomCode, fromUserId, toUserId, status, expiresAt | 10 daqiqa muddat, bir martalik |
| `Match` | id, mapId, startedAt, endedAt, scoreAttack, scoreDefense, roomType | |
| `MatchPlayer` | id, matchId, userId?, team, kills, deaths, assists, isBot | |

Private room'larning o'zi Colyseus'da (vaqtinchalik) — bazada faqat takliflar va match natijalari saqlanadi.
