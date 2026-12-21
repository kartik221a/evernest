# Evernest — a little world, made for two

A cozy 2D multiplayer adventure about exploring, crafting, and building a shared home together.
Side-view world, soft pastel anime-inspired art, generative music, and a persistent two-player
world powered by Colyseus + Supabase.

![Genre](https://img.shields.io/badge/genre-cozy%20multiplayer%20adventure-pink)

## What's inside

- **Shared world for two** — explore together or separately; movement, interactions and world
  state are synchronized in real time through an authoritative Colyseus server.
- **5 regions to explore** — Our Garden, Whispering Forest, Mushroom Valley, Seaside Village,
  Snowy Peaks — each with its own atmosphere, resources and secrets.
- **The shared cottage** — living room, kitchen, bedroom and balcony. Place, move and remove
  crafted furniture, restyle rooms with wallpapers and floors.
- **Gathering & crafting** — wood, blossoms, herbs, glowcaps, crystals, shells, fish, snowbells,
  ice crystals and a rare moonfeather; 25+ recipes for furniture, tools and room styles.
- **A 6-chapter story** with side quests, five named NPCs with dialogue, a cooperative valley
  duet puzzle, fishing, and special two-player spots (picnic, sunset hill, stargazing peak).
- **Cozy interactions** — hug, hold hands, give gifts, take photos, and a shared memory journal.
- **Persistence that survives everything** — every change is written to Supabase immediately;
  the partner sees the world exactly as you left it, even if you are both offline when changes
  happen. Reconnection, duplicate-reward prevention and server-side validation are built in.
- **Original audio** — a gentle generative soundtrack, per-region ambience and soft UI sounds,
  all synthesized live (no copyrighted assets).

## Tech stack

| Layer     | Tech                                             |
| --------- | ------------------------------------------------ |
| Game      | Phaser 3 + TypeScript + Vite, React UI overlay   |
| Server    | Node.js + Express + Colyseus (single port)       |
| Database  | Supabase PostgreSQL (RLS-secured) + Supabase Auth |
| Repo      | npm-workspaces monorepo                          |

## Monorepo layout

```
apps/
  game/     Phaser client + React UI (built with Vite)
  server/   Express + Colyseus authoritative world server
packages/
  shared/   Types + all game data (regions, resources, recipes, quests, NPCs)
supabase/
  migrations/001_init.sql   Full schema: tables, RLS policies, RPCs, triggers
docs/
```

## Quick start (local)

```bash
# 1. install
npm install

# 2. configure environment
cp .env.example apps/server/.env        # fill SUPABASE_URL + SUPABASE_ANON_KEY (publishable key)
cp .env.example apps/game/.env.local    # fill VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_KEY

# 3. one-time database setup
#    Open Supabase Dashboard → SQL Editor → paste supabase/migrations/001_init.sql → Run.
#    (The game also shows a setup screen with a "Copy schema SQL" button.)

# 4. build the client and run everything on one port
npm run build:game
npm run dev            # http://localhost:3000
```

Open two browsers, create two accounts, and one player creates the world while the other joins
with the invite code shown in their hub.

> **Email confirmation**: if your Supabase project requires email confirmations, new players must
> confirm their address before signing in. For instant play you can disable it in
> *Supabase Dashboard → Authentication → Providers → Email → "Confirm email" off*.

## Controls

| Input            | Action                        |
| ---------------- | ----------------------------- |
| WASD / arrows    | Move (Shift = run)            |
| Space / W        | Jump                          |
| E                | Interact (gather / talk / spots / doors) |
| I / C / J / M    | Inventory / Craft / Journal / Map |
| Esc              | Pause                         |

## Multiplayer architecture (how it stays honest)

- The browser never decides game outcomes. The **Colyseus room** validates every harvest
  (per-node respawn timers), craft (cost + recipe unlocks), furniture placement (ownership +
  room limits), quest step completion, and cooperative moments (the valley duet needs two
  players pressing within 8s; partner moments can be completed solo after a 10s "wish").
- The server talks to Supabase **with the acting player's access token**, so Row Level Security
  stays authoritative end-to-end. No service-role key is required for this build.
- Shared state (inventory, home layout, quest progress, unlocks, regions, discoveries) lives in
  `world_state` per world; individual data (profile, appearance) lives in `profiles`.
- Reconnect: the client retries with backoff and re-syncs a fresh snapshot on join.
- The valley switches + region unlocks are enforced server-side; region travel is validated
  against the world's unlocked list.

## Deployment

See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for Vercel + Render + Supabase setup,
and **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for a deeper tour of the code.

Quick version:

- **Option A (recommended, simplest)** — deploy the whole repo to **Render** as one web service;
  the server hosts both the WebSocket and the built client on `$PORT`. Configure
  `SUPABASE_URL`, `SUPABASE_ANON_KEY`. Build command `npm install && npm run build:game`,
  start command `npm run start`.
- **Option B** — frontend on **Vercel** (root directory `apps/game`, build `vite build`,
  env `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_GAME_SERVER_URL=https://…onrender.com`)
  and backend on **Render** (`render.yaml` included). CORS is enabled on the server.

## Scripts

| Command                  | Purpose                              |
| ------------------------ | ------------------------------------ |
| `npm run dev`            | Run server (+ built client) on :3000 |
| `npm run build:game`     | Build the Phaser/React client        |
| `npm run start`          | Production start                     |
| `npm run typecheck`      | TypeScript across all workspaces     |

## Asset notes

All in-game art is original: illustrated backdrops are AI-generated for this project, characters
and objects are drawn procedurally (vector-style chibis), and all audio is synthesized at runtime.
No copyrighted characters or assets are used. Art is organized so individual pieces can be
replaced without touching game logic (drop-in files at `apps/game/public/bg/<region>.jpg`).
