# Aether Isle: Sky Dominance ⚔️🏝️

An **asynchronous PvP base-builder** in the spirit of Clash of Clans — build a floating
sky-fortress, defend it, and raid rival isles for loot and trophies. Built as a
production-shaped TypeScript monorepo with a **strictly server-authoritative** game core:
the client is pure presentation, every rule is enforced on the backend.

- **Backend:** Node.js + TypeScript, [Fastify](https://fastify.dev), WebSockets, PostgreSQL (Prisma), Redis
- **Frontend:** Vite + React + TypeScript + TailwindCSS, [Pixi.js](https://pixijs.com) isometric canvas, Zustand
- **Shared:** one package of types, balance config, and the **deterministic combat engine** imported by both sides

---

## Table of contents

1. [Architecture at a glance](#architecture-at-a-glance)
2. [Project structure](#project-structure)
3. [Anti-cheat: why it's server-authoritative](#anti-cheat-why-its-server-authoritative)
4. [Getting started](#getting-started)
5. [Available scripts](#available-scripts)
6. [REST API](#rest-api)
7. [Realtime WebSocket protocol](#realtime-websocket-protocol)
8. [Game design notes](#game-design-notes)
9. [Extending the game](#extending-the-game)

---

## Architecture at a glance

```
┌────────────────────────┐        HTTPS / JWT          ┌──────────────────────────┐
│        CLIENT          │  ───────────────────────▶   │         SERVER           │
│  React + Zustand UI    │                             │  Fastify + Prisma        │
│  Pixi.js iso renderer  │  ◀───────  WebSocket  ────▶  │  Redis (sessions / mm)   │
│  (presentation only)   │        (raid pushes)        │  PostgreSQL (state)      │
└───────────┬────────────┘                             └────────────┬─────────────┘
            │                                                        │
            │                @aether/shared                         │
            └──────── types · balance config · combat engine ───────┘
                     (the SAME deterministic simulation runs on both)
```

The heart of the design is the `@aether/shared` package. The combat simulation lives there
and is **deterministic** (fixed timestep, zero randomness), so:

- the **server** runs it as the single source of truth to score a battle, and
- the **client** runs the identical code purely to animate the replay.

Because both run the same function over the same inputs, the animation the attacker watches
always matches the authoritative outcome the server recorded — with no trust placed in the
client.

## Project structure

```
aether-isle/
├── package.json                 # npm workspaces root (shared / server / client)
├── tsconfig.base.json           # shared strict TS config + path aliases
├── docker-compose.yml           # local Postgres + Redis
├── .env.example                 # backend env template (validated at boot)
│
├── shared/                      # @aether/shared — imported by BOTH server & client
│   └── src/
│       ├── types/               # User, Building, Isle, Battle, common primitives
│       ├── config/              # game.ts (grid/timers), buildings.ts, troops.ts (balance)
│       ├── engine/
│       │   ├── grid.ts          # pure isometric grid geometry / collision
│       │   └── combat.ts        # ⭐ deterministic, steppable battle Simulation
│       ├── protocol/ws.ts       # typed client/server WebSocket messages
│       └── index.ts             # barrel export
│
├── server/                      # @aether/server — Fastify backend
│   ├── prisma/
│   │   ├── schema.prisma        # ⭐ User, Isle, Building, Battle, RefreshToken
│   │   └── seed.ts              # demo opponents for matchmaking
│   └── src/
│       ├── env.ts               # zod-validated environment (fails fast)
│       ├── app.ts / index.ts    # app builder + boot + graceful shutdown
│       ├── db/                  # prisma + redis clients
│       ├── utils/               # errors, password (bcrypt), jwt
│       ├── plugins/             # auth (JWT preHandler), central error handler
│       ├── engine/              # ⭐ server-authoritative rules
│       │   ├── economy.ts       #   passive resource settlement + capacities
│       │   ├── placement.ts     #   placement/upgrade validation (collision, limits)
│       │   └── matchmaking.ts   #   trophy-banded opponent search (Redis cooldowns)
│       ├── modules/             # feature slices: routes → controller → service
│       │   ├── auth/            #   register / login / refresh / logout / me
│       │   ├── isle/            #   settle + read isle, starter-isle provisioning
│       │   ├── building/        #   place / move / upgrade / remove
│       │   └── battle/          #   matchmake + resolve attack (runs the sim)
│       └── ws/gateway.ts        # authenticated WS + Redis pub/sub fan-out
│
└── client/                      # @aether/client — Vite + React
    └── src/
        ├── api/                 # typed fetch client (auto token refresh) + endpoints
        ├── store/               # Zustand: auth, isle, ui, battle, toasts
        ├── game/                # ⭐ Pixi.js renderers + hand-authored art
        │   ├── iso.ts           #   isometric projection maths
        │   ├── svg.ts           #   hand-drawn SVG building/troop sprites → textures
        │   ├── island.ts        #   the floating sky-isle terrain (vector)
        │   ├── theme.ts         #   palette + preview colours
        │   ├── IsleRenderer.ts  #   village editor: place / move / pan / zoom / pick
        │   └── BattleRenderer.ts#   combat replay + FX (drives the shared Simulation)
        ├── hooks/               # projected resources, WebSocket connection
        ├── components/          # ui (ResourceBar, BuildMenu, Inspector…) + game canvases
        └── pages/               # LoginPage, VillagePage, BattlePage
```

## Anti-cheat: why it's server-authoritative

The client never decides anything that matters. Concretely:

| Concern | How the server stays in control |
| --- | --- |
| **Resources** | Balances are *settled* server-side from `resourcesUpdatedAt` forward using the production rate that was actually in effect, capped by storage. The client only *projects* a display value; the true number is recomputed on every read. |
| **Build/upgrade timers** | Completion time is written and checked on the server (`upgradeCompleteAt`). A tampered clock can't finish a build early. |
| **Placement** | Grid bounds, footprint collision, per-type count limits and core-level gates are all re-validated on the backend before any write. |
| **Costs** | Every cost is looked up from the shared balance table and deducted inside a DB transaction. |
| **Combat** | The attacker submits only a *deployment plan*. The server re-runs the deterministic simulation from that plan against a fresh snapshot of the defender and derives stars/loot/trophies itself. |
| **Matchmaking integrity** | The chosen defender is bound to a `battleId` in Redis; the client learns only the id, so it cannot swap in a weaker target when submitting its plan. Re-submitting a battle is rejected (no double-loot). |

## Getting started

### Prerequisites

- **Node.js ≥ 20**
- **Docker** (for local Postgres + Redis) — or your own instances

### 1. Install

```bash
npm install
```

### 2. Start infrastructure

```bash
npm run infra:up        # Postgres :5432 + Redis :6379
```

This runs `scripts/infra.mjs`, which auto-detects your Compose tool — Docker
Compose **v2** (`docker compose`), **v1** (`docker-compose`), or **Podman**
(`podman compose`) — and uses whichever actually works. `npm run infra:down`
stops them.

> **Hit `unknown shorthand flag: 'd' in -d`?** Your local `docker` has a Compose
> that doesn't support `docker compose … -d` (usually Compose v1, or `docker`
> provided by Podman). The command above now handles that automatically. If no
> Compose is available at all, start the services directly — works with `docker`
> or `podman`:
>
> ```bash
> docker run -d --name aether-postgres \
>   -e POSTGRES_USER=aether -e POSTGRES_PASSWORD=aether -e POSTGRES_DB=aether_isle \
>   -p 5432:5432 postgres:16-alpine
> docker run -d --name aether-redis -p 6379:6379 redis:7-alpine
> # stop later:  docker rm -f aether-postgres aether-redis
> ```
>
> Or point `DATABASE_URL` / `REDIS_URL` in `.env` at instances you already run.

### 3. Configure environment

```bash
cp .env.example .env                # backend
cp client/.env.example client/.env  # frontend (optional; defaults work)
```

The server validates `.env` at boot and refuses to start on anything missing or malformed.
At minimum set a real `JWT_SECRET` (e.g. `openssl rand -hex 48`).

### 4. Create the database schema + demo opponents

```bash
npm run db:migrate      # create tables (prisma migrate dev)
npm run db:seed         # seed demo isles to raid (all use password "password123")
```

### 5. Run it

```bash
npm run dev             # server (:4000) + client (:5173) together
```

Open **http://localhost:5173**, create an account (you'll be handed a starter isle), build up
your base, then hit **Raid** to matchmake against a seeded opponent.

> **Note on password hashing.** This project uses `bcryptjs` — a pure-JS implementation of the
> bcrypt algorithm that produces standard `$2a$`/`$2b$` hashes but needs no native compilation,
> keeping installs portable. Swap in the native `bcrypt` package in `server/src/utils/password.ts`
> if you prefer; the API and hash format are compatible.

## Available scripts

Run from the repo root:

| Script | What it does |
| --- | --- |
| `npm run dev` | Server + client in watch mode (concurrently). |
| `npm run build` | Type-safe production build of all three packages. |
| `npm run typecheck` | `tsc --noEmit` across shared, server and client. |
| `npm run db:migrate` | Apply Prisma migrations (dev). |
| `npm run db:seed` | Seed demo opponents. |
| `npm run db:studio` | Open Prisma Studio. |
| `npm run infra:up` / `infra:down` | Start/stop Postgres + Redis via Docker. |

## REST API

All game routes require `Authorization: Bearer <accessToken>`. Errors use a consistent envelope:
`{ "error": { "code", "message", "details?" } }`.

| Method & path | Purpose |
| --- | --- |
| `POST /auth/register` | Create an account + starter isle → `{ user, accessToken, refreshToken }` |
| `POST /auth/login` | Authenticate → tokens |
| `POST /auth/refresh` | Rotate a refresh token → new tokens |
| `POST /auth/logout` | Revoke a refresh token |
| `GET  /auth/me` | Current user |
| `GET  /isle/me` | Your freshly-settled isle state (economy + layout) |
| `PATCH /isle/me` | Rename isle |
| `POST /buildings` | Place a building `{ type, tile }` → `{ state, buildingId }` |
| `PATCH /buildings/:id/move` | Move a building `{ tile }` |
| `POST /buildings/:id/upgrade` | Start/apply an upgrade |
| `DELETE /buildings/:id` | Remove a building (not the core) |
| `POST /battle/find` | Matchmake → `{ battleId, snapshot }` (read-only enemy base) |
| `POST /battle/attack` | Submit `{ battleId, orders }` → authoritative `{ result, log }` |
| `GET  /battle/logs` | Recent raids (attacks + defenses) |
| `GET  /health` | Liveness probe |

## Realtime WebSocket protocol

Connect to `ws://localhost:4000/ws`, then send `{ "t": "auth", "token": "<accessToken>" }`.
On success the socket is subscribed to your private channel and receives pushes such as
`{ "t": "raided", result, log }` when someone attacks your isle while you're away. Message
shapes are fully typed in `shared/src/protocol/ws.ts`.

## Game design notes

- **Grid:** 40×40 isometric tiles. Buildings occupy rectangular footprints and cannot overlap.
- **Resources:** *Gold* and *Aether*. Generators produce per hour, vaults raise the cap; both
  are computed from the live layout and settled server-side.
- **Buildings:** Aether Core (gates everything), Gold Mine, Aether Collector, Gold/Aether Vault,
  Cannon, Arrow Tower (hits flying), Army Camp (housing), Wall. Full balance in
  `shared/src/config/buildings.ts`.
- **Troops:** Militia, Skyraider (flying), Golem (tank), Bomber (siege). Balance in
  `shared/src/config/troops.ts`.
- **Combat:** fixed 0.1s timestep, 180s cap. Troops path to targets by preference, defenses
  fire on nearest in range. Stars from destruction % + core kill; loot scales with destruction;
  trophies exchanged Elo-style.
- **Matchmaking:** trophy band widens until an opponent is found; recently-raided defenders are
  shielded and recently-served opponents are on a short cooldown.

## Extending the game

The balance tables and the engine are decoupled, so most content changes are data-only:

- **New building or troop?** Add a definition to `shared/src/config/*` (and a matching enum
  value + a visual style in `client/src/game/theme.ts`). The editor menu, validation, economy,
  and combat all read from these tables automatically.
- **New rule?** Add it to the relevant `server/src/engine/*` module — it will be enforced for
  every client for free.
- **New realtime event?** Add a variant to `ServerMessage` in `shared/src/protocol/ws.ts` and
  `publish` it to a user channel.

---

Built as a clean, typed, modular foundation — designed to be extended.
