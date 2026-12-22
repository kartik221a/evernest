# Evernest — Project Status

> A little world, made for two. Cozy 2D multiplayer adventure.
> Stack: **Phaser 3 + React (Vite)** client · **Colyseus** authoritative server on Render · **Supabase** (auth + RLS persistence) · **Vercel** hosting · GitHub main auto-deploys both services.

## Completed features

### Core world & multiplayer
- Auth (sign in/up, persistent sessions, auto token refresh on a 9-minute loop)
- Character creator (hair, colors, outfit, accessories) saved to `profiles`
- World hub: create a world / join by invite code (`join_world` RPC), sticky world selection
- Authoritative Colyseus room (`world`) with per-world state, 8-client cap
- Live partner sync: positions, facing, animations, region changes (schema delta patches @ 100 ms)
- Reconnect handling: 6 retry loop, join-timeout guard, fatal-message surfacing
- Six explorable regions: **Our Garden · Our Cottage · Whispering Forest · Mushroom Valley · Seaside Village · Snowy Peaks** (illustrated backdrops + parallax + procedural detail, region unlock chain)
- Door- and map-based travel with unlock gating

### Gameplay loop (explore → gather → craft → decorate)
- 12 resources (wood, stone, blossom, herb, glowcap, crystal, shell, driftwood, sunfish, snowbell, ice crystal, moonfeather) on 23 harvest nodes with server-validated respawn timers (no double-click exploits; fishing needs the crafted rod)
- 25 crafting recipes (furniture, tools, wallpapers/floors) unlocked through the story
- **Personal + shared inventories**: gathered materials go to the gatherer's pouch; crafting/decorating consumes personal first, then shared; UI tabs (Personal | Shared)
- Real gifting: items move from your pouch to your partner's pouch (works even if they are offline, via `world_members`)
- 16 furniture pieces + 7 room styles; decorate mode (place / move / remove) with ghost preview, room validation, 14-piece room cap, live sync between players
- Cottage interior with 4 rooms (Living, Kitchen, Bedroom, Balcony), windows, night sky

### Quests, NPCs & story
- 6-chapter main story + 5 side quests (12 total), all server-validated with step/count tracking and rewards (item + recipe unlocks + region unlocks)
- 5 NPCs (Mira, Old Pine, Glowl, Captain Coral, Luna) with dialogue and **in-dialog quest offer / progress / thanks states** and an Accept button
- Quest tracker HUD + quest journal panel

### Cooperative & social
- **Forest bridge puzzle**: two levers (one per player) lower the bridge to a hidden clearing with a treasure chest; solo path via 10 s "wish"
- **Co-op garden bed**: plant blossoms together (2) → blooms with rewards
- **Valley twin switches**: press together within 8 s for the crystal duet + chest
- Partner moments: hug, hold hands, sit together, picnic, sunset hill, stargaze peak, photos (solo "wish" fallback keeps progress possible offline)
- Memory journal (notes + photos) persisted in Supabase `memories`
- Photo composer (canvas snapshot → journal)

### World life & polish
- Day/night cycle: 1 real minute = 1 game hour; dawn/day/dusk/night tint overlay + HUD clock
- Ambient wildlife: butterflies, fireflies, hopping rabbits, gliding birds (per region)
- Falling petals/leaves/sparks/snow, drifting clouds, swaying harvest nodes, aurora, parallax
- Procedural generative music + region ambience + SFX (Web Audio, no assets)
- Reference-style UI: cream paper panels, purple accent buttons, item icons drawn on canvas, round minimap, illustrated adventure map with travel pins

### Guide & version visibility (this iteration)
- **"How to Play" game guide at `/how-to-play`** — standalone illustrated page in the reference art style (cream paper cards, purple accents): getting started, controls table, gathering per region, personal vs shared pouches, crafting, decorating, quests & NPCs, co-op activities, day/night, persistence, troubleshooting (stale cache, invite codes, server wake-up)
- Guide is reachable from the menu screen, the world hub, and a "?" HUD button (opens in a new tab); served with `no-store` on Render and `cleanUrls` on Vercel
- Visible **build stamp** on the menu screen and world hub ("cozy full build · <date>") so anyone can instantly verify they are on the latest build
- New keyboard shortcut: **Q** opens the quest journal (matches the HUD tooltip)

## Currently being developed
- Nothing in flight — this iteration is complete.

## Known bugs
- Supabase project setup screen can appear on first run if the SQL editor setup wasn't finished (self-service fix is bundled: SetupScreen copies the exact SQL).
- 1-minute sign-out issue fixed via session refresh loop; if it recurs, check Render logs for `auth_refresh`.

## Database changes (this iteration)
- No schema migration needed. `world_state.data` now stores two additional JSON keys:
  - `personal`: per-user inventory map (backward compatible — old worlds keep working, shared `inventory` stays)
  - `flags`: `{ bridgeOpen, chestTaken, gardenPlants }` for the forest puzzle + garden bed

## Testing results (local build)
- `tsc --noEmit` clean for `apps/game`, `apps/server`, `packages/shared`
- `vite build` succeeds (production bundle)
- Manual paths verified in code review: join flow → snapshot (personal + flags) → harvest → personal credit → craft (personal-first costs) → furniture place → gift transfer → bridge levers (co-op + solo) → chest → garden bed (bloom at 2) → quest accept from dialog → persistence round-trip.

## Next development tasks
- Seaside fishing minigame depth (fish by spot/time of day)
- Snow mountain sled / hot-spring activity
- Seasonal events (blossom festival, star night)
- Pet companion following both players
- House expansion (attic room) gated by furniture count
