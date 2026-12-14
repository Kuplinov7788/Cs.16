# apps/game-server — reja (📋)

> Hozircha kod yo'q (decisions.md → D-015). Phase 6 da yoziladi. Bu papka hali npm workspace emas.

## Mas'uliyat
- Colyseus room'lar: `lobby`, `match`.
- Avtoritativ 64 Hz simulyatsiya: `@tactical/game-logic` + `@tactical/game-physics` (client bilan bir xil kod).
- Input validatsiya (Zod), rate limit, lag compensation.
- Private room (kod + parol), do'st taklifi, matchmaking.
- Prisma orqali PostgreSQL (foydalanuvchi, do'stlar, takliflar, match tarixi).

## Rejalashtirilgan tuzilma
```
apps/game-server/
├── package.json            # @tactical/game-server; colyseus@0.18.x, @prisma/client@7.10.x, zod
├── tsconfig.json
└── src/
    ├── index.ts            # server bootstrap, health endpoint
    ├── env.ts              # Zod bilan env validatsiya
    ├── rooms/
    │   ├── LobbyRoom.ts
    │   └── MatchRoom.ts    # tick loop, input queue, state broadcast
    ├── schema/             # Colyseus schema (public state)
    ├── simulation/         # PlayerSim, RoundController, LagCompensation
    ├── security/           # rateLimit, validateInput
    └── db/                 # Prisma client, repository'lar
```

## Import qoidasi
`@tactical/shared`, `@tactical/game-logic`, `@tactical/game-physics` — mumkin. `apps/web`, react, three — mumkin emas.
