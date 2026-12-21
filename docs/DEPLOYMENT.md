# Deploying Evernest

Three pieces: **Supabase** (database + auth), the **game server** (Node/Express/Colyseus), and
the **game client** (static files). The client can be served either by the same server process
(Option A) or separately from Vercel (Option B).

---

## 1. Supabase (required first)

1. Create/use your project at https://supabase.com.
2. Open **SQL Editor** and run the whole of `supabase/migrations/001_init.sql`.
   It creates `profiles`, `worlds`, `world_members`, `world_state`, `memories`, all RLS
   policies, the `create_world` / `join_world` RPCs, and the new-user profile trigger.
3. Note your **Project URL** and the **publishable (anon) key** — Dashboard → Settings → API.
   Never use the service-role key in the client.
4. Optional: disable email confirmation under *Authentication → Providers → Email* so both
   players can sign up instantly.

---

## 2. Option A — everything on Render (simplest, recommended)

The server serves the built client and the WebSocket on one port, so the game needs no extra
CORS configuration.

1. New → **Web Service** on https://render.com, connect this repository.
2. Settings:
   - **Runtime**: Node
   - **Build command**: `npm install && npm run build:game`
   - **Start command**: `npm run start`
   - **Environment variables**:
     | Key | Value |
     | --- | --- |
     | `SUPABASE_URL` | https://your-project.supabase.co |
     | `SUPABASE_ANON_KEY` | your publishable key |
     | `PORT` | *(Render sets this automatically; code uses it)* |
3. Deploy. Open the service URL — the game is at `/` and the WebSocket at the same origin.
4. Free plan note: the service sleeps when idle. The client detects drops and shows a clear
   reconnecting state; the first visit after sleep just takes a few extra seconds to wake.

## 3. Option B — Vercel (client) + Render (server)

**Server (Render)** — same as Option A but you may skip the client build:

- Build command `npm install`
- Start command `npm run start`
- Env: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `PORT`

**Client (Vercel)**:

1. Import the repository, set **Root Directory** = `apps/game`.
2. Build command `npm run build` (Vite outputs `apps/game/dist`).
3. Environment variables:
   | Key | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | https://your-project.supabase.co |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | your publishable key |
   | `VITE_GAME_SERVER_URL` | https://your-service.onrender.com |
4. Deploy. `vercel.json` at the repo root is included for SPA-style routing.

---

## 4. Environment variable reference

| Variable | Where | Notes |
| --- | --- | --- |
| `SUPABASE_URL` | server | Project URL |
| `SUPABASE_ANON_KEY` | server | Publishable key only |
| `PORT` | server | Provided by Render |
| `SUPABASE_SERVICE_ROLE_KEY` | server *(optional)* | Not required by this build; if ever added, keep it strictly server-side |
| `VITE_SUPABASE_URL` | client | Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | client | Publishable key only |
| `VITE_GAME_SERVER_URL` | client | Leave empty when the server hosts the client (same-origin) |

## 5. Production checklist

- [ ] `supabase/migrations/001_init.sql` has been applied.
- [ ] Two accounts created; world created by one, joined via invite code by the other.
- [ ] Resource gathering reflects in the partner's inventory (server broadcast).
- [ ] Furniture placed by one player is visible to the other after refresh.
- [ ] Killing the server process and reloading restores the exact same world state.
- [ ] Deployed client uses only publishable keys (check the network tab).
