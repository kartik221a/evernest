# Architecture

```
┌────────────────────────────┐         ┌───────────────────────────────┐
│ apps/game (Vite build)     │  HTTP   │ apps/server (Express+Colyseus)│
│  Phaser scenes             │◄────────►  WorldRoom (authoritative)   │
│  React UI overlay          │  WS     │  validation + persistence     │
└────────────┬───────────────┘  :3000  └──────────────┬────────────────┘
             │  supabase-js (auth, profile, memories) │ user-scoped REST
             ▼                                        ▼
     ┌──────────────────────── Supabase PostgreSQL (RLS) ───────────────┐
     │  auth.users · profiles · worlds · world_members · world_state    │
     │  memories                                                        │
     └──────────────────────────────────────────────────────────────────┘
```

## Single-port serving

`apps/server/src/index.ts` creates one `http.Server` that hosts:

- `/api/health`, `/healthz`, `/api/setup.sql` (serves the migration for the setup screen),
- the Colyseus matchmaker + WebSocket upgrade (`WebSocketTransport({ server })`),
- the built client from `apps/game/dist` (immutable asset caching, no-cache HTML).

This means the same deployment works in dev, on Render, and behind the sandbox preview.

## Authority boundaries

- **Client** — prediction only: movement, optimistic node pop animation, UI state.
- **Server (`WorldRoom`)** — validates tokens (`onAuth` → Supabase `/auth/v1/user`),
  membership, harvest cooldowns (`nodeRespawn` map per world), recipe costs/unlocks,
  furniture ownership and room capacity, quest step completion, cooperative moments
  (valley duet window, solo "wish" timer), gifts, discoveries, and appearance updates.
- **Supabase (RLS)** — even the server writes through the acting player's JWT, so policies
  remain the last line of defense. Members only, world-scoped.

## State model

- `world_state.data` (JSONB): `{ inventory, home, quests, regions, discoveries, unlocks }` —
  one row per world, written after every mutating action. This is the permanent source of
  truth; the in-room cache is just a hot copy.
- `profiles.appearance` (JSONB): individual look + name.
- `memories`: shared journal entries (notes + photo data-URLs, downscaled client-side).

## Sync flow

1. Join → `snapshot` message with full shared state + online players.
2. Movement → `move` messages at 12.5 Hz; player positions ride the Colyseus schema patch
   (100 ms patch rate).
3. Mutations → `action` messages; server replies with broadcast deltas (`inv`, `home`,
   `quest_state`, `node`, `moment`, `gift`, `chest`, `toast`) and persists immediately.
4. Reconnect → fresh `snapshot` on join (client auto-retries with backoff).

## Client structure

- `src/scenes/BaseRegionScene.ts` — platformer core, interaction resolution (`E` → nearest
  node/NPC/spot/door), partner avatars, network wiring, ambience.
- `src/scenes/HomeScene.ts` — interior shell, furniture renderer, decorate modes
  (place / move / remove / restyle).
- `src/art/` — palette, generated textures, procedural parallax scenery, chibi character
  renderer with the full animation set, furniture draw recipes.
- `src/ui/` — React app: auth, character creator, world hub, HUD, panels, photo composer.
- `src/net/` — Supabase client, Colyseus client wrapper, tiny event bus.
- `src/audio/engine.ts` — WebAudio synth: generative chords + melody, ambience layers, SFX.

## Game data as content pipeline

All content lives in `packages/shared/src/data.ts` (resources, furniture, recipes, quests,
NPCs, harvest nodes, regions). Quest definitions are declarative; the server's quest engine
consumes them directly, so adding a chapter or region is a data change, not a code change.
