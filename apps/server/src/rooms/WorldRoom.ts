import { Room, Client, ServerError } from '@colyseus/core';
import {
  HARVEST_NODES, QUEST_MAP, RECIPE_MAP, FURNITURE_MAP, ROOM_STYLES, NPC_MAP,
  type RegionId, type HomeLayout, type QuestProgressData,
} from '@evernest/shared';
import { RoomState, PlayerState, type SessionMeta } from './state.js';
import { userClient, verifyToken, fetchProfile, ensureProfile, fetchWorldStateRow, persistWorldState } from '../supabase.js';

export interface WorldData {
  inventory: Record<string, number>;
  home: HomeLayout;
  quests: Record<string, QuestProgressData>;
  regions: RegionId[];
  discoveries: string[];
  unlocks: string[];
}

const MAIN_CHAIN: string[] = ['q_welcome', 'q_first_home', 'q_forest', 'q_valley', 'q_seaside', 'q_snow'];
const INITIAL_REGIONS: RegionId[] = ['garden', 'home', 'forest'];
const SOLO_WISH_MS = 10_000;
const SWITCH_WINDOW_MS = 8_000;

function freshWorld(): WorldData {
  return {
    inventory: {},
    home: { rooms: {}, styles: {} },
    quests: {},
    regions: [...INITIAL_REGIONS],
    discoveries: [],
    unlocks: [],
  };
}

export interface AuthData {
  userId: string;
  token: string;
  name: string;
}

export class WorldRoom extends Room<RoomState, AuthData> {
  maxClients = 8;
  private meta = new Map<string, SessionMeta>();
  private worlds = new Map<string, WorldData>();
  private nodeRespawn = new Map<string, Map<string, number>>();
  private valleyPresses = new Map<string, number>();
  private soloWish = new Map<string, NodeJS.Timeout>();

  onCreate(options: { worldId?: string } = {}) {
    this.setState(new RoomState());
    this.setPatchRate(100);
    this.setSimulationInterval((dt) => {
      this.state.serverTime = Date.now();
    });

    this.onMessage('move', (client, data) => this.handleMove(client, data));
    this.onMessage('action', (client, data) => this.handleAction(client, data));
    this.onMessage('auth_refresh', (client, data) => this.handleAuthRefresh(client, data));
    this.onMessage('ping', (client) => client.send('pong', { t: Date.now() }));

    console.log(`[world] room created (requested worldId: ${options?.worldId ?? 'any'})`);
  }

  // ------------------------------------------------------------ auth & join
  async onAuth(client: Client, options: { token?: string }): Promise<AuthData> {
    const user = await verifyToken(options?.token ?? '');
    if (!user) throw new ServerError(4001, 'Authentication failed. Please log in again.');
    return { userId: user.userId, token: options!.token!, name: user.name };
  }

  async onJoin(client: Client, options: { worldId?: string }, auth: AuthData | undefined) {
    if (!auth) return;
    const sb = userClient(auth.token);
    let worldId = options?.worldId || '';
    if (!worldId) {
      const { data } = await sb.from('world_members').select('world_id').eq('user_id', auth.userId).limit(1);
      worldId = data?.[0]?.world_id ?? '';
    }
    if (!worldId) {
      client.send('fatal', { code: 'no_world', message: 'You are not part of a world yet. Create or join one first.' });
      client.leave(4002);
      return;
    }

    const { data: member } = await sb
      .from('world_members')
      .select('user_id')
      .eq('world_id', worldId)
      .eq('user_id', auth.userId)
      .maybeSingle();
    if (!member) {
      client.send('fatal', { code: 'not_member', message: 'You are not a member of this world.' });
      client.leave(4003);
      return;
    }

    let profile = await ensureProfile(sb, auth.userId, auth.name);
    const worldRow = await sb.from('worlds').select('name').eq('id', worldId).maybeSingle();
    const worldName = worldRow.data?.name ?? 'Our Nest';

    if (!this.worlds.has(worldId)) {
      const row = await fetchWorldStateRow(sb, worldId);
      const stored = (row?.data ?? {}) as Partial<WorldData>;
      const merged = freshWorld();
      if (stored.inventory) merged.inventory = stored.inventory;
      if (stored.home) merged.home = stored.home;
      if (stored.quests) merged.quests = stored.quests;
      if (stored.regions) merged.regions = stored.regions;
      if (stored.discoveries) merged.discoveries = stored.discoveries;
      if (stored.unlocks) merged.unlocks = stored.unlocks;
      this.worlds.set(worldId, merged);
    }

    const appearance = profile?.appearance ?? defaultAppearanceFor(auth.userId);
    const state = new PlayerState({
      userId: auth.userId,
      name: profile?.display_name || auth.name,
      appearanceJson: JSON.stringify(appearance),
      region: 'garden',
      x: 480 + Math.random() * 120,
      y: 520,
    });
    this.state.players.set(client.sessionId, state);
    this.state.worldName = worldName;
    this.meta.set(client.sessionId, { userId: auth.userId, token: auth.token, name: auth.name, worldId });

    const others = [...this.state.players.entries()]
      .filter(([sid]) => sid !== client.sessionId)
      .map(([sid, p]) => ({ sessionId: sid, name: p.name, region: p.region }));

    client.send('snapshot', {
      sessionId: client.sessionId,
      worldId,
      worldName,
      profile: { id: profile.id, name: profile.display_name, appearance },
      snapshot: this.worlds.get(worldId)!,
      others,
      serverTime: Date.now(),
    });

    this.broadcast('player_joined', {
      sessionId: client.sessionId,
      name: state.name,
      appearanceJson: state.appearanceJson,
      region: state.region,
    });
    console.log(`[world] ${state.name} joined ${worldId}`);
  }

  onLeave(client: Client, consented: boolean) {
    this.meta.delete(client.sessionId);
    const t = this.soloWish.get(client.sessionId);
    if (t) clearTimeout(t);
    this.soloWish.delete(client.sessionId);
    this.valleyPresses.delete(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.broadcast('player_left', { sessionId: client.sessionId });
  }

  // ------------------------------------------------------------ helpers
  private data(worldId: string): WorldData {
    return this.worlds.get(worldId) ?? freshWorld();
  }

  private async persist(worldId: string, token: string): Promise<void> {
    try {
      await persistWorldState(userClient(token), worldId, this.data(worldId) as unknown as Record<string, unknown>);
    } catch (err) {
      console.error('[world] persist failed:', err);
      this.broadcast('toast', { kind: 'error', text: 'Save failed — check your connection.' });
    }
  }

  private toast(client: Client, text: string, kind: 'info' | 'success' | 'error' = 'info') {
    client.send('toast', { kind, text });
  }

  private activeQuests(worldId: string) {
    const quests = this.data(worldId).quests;
    return Object.entries(quests)
      .filter(([, q]) => q.started && !q.done)
      .map(([qid, q]) => ({ qid, q, def: QUEST_MAP[qid] }))
      .filter((x) => !!x.def);
  }

  private questAvailable(worldId: string, qid: string): boolean {
    const def = QUEST_MAP[qid];
    const quests = this.data(worldId).quests;
    if (!def) return false;
    if (quests[qid]?.done) return false;
    if (MAIN_CHAIN.includes(qid)) {
      const idx = MAIN_CHAIN.indexOf(qid);
      for (let i = 0; i < idx; i++) if (!quests[MAIN_CHAIN[i]]?.done) return false;
      return true;
    }
    return this.data(worldId).regions.includes(def.region);
  }

  private completeStep(worldId: string, qid: string, token: string) {
    const w = this.data(worldId);
    const q = w.quests[qid];
    const def = QUEST_MAP[qid];
    if (!q || !def || q.done) return;
    q.step += 1;
    q.counts = {};
    if (q.step >= def.steps.length) this.finishQuest(worldId, qid, token);
    else this.broadcast('quest_state', { quests: w.quests });
  }

  private finishQuest(worldId: string, qid: string, token: string) {
    const w = this.data(worldId);
    const q = w.quests[qid];
    const def = QUEST_MAP[qid];
    if (!q || !def || q.done) return;
    q.done = true;
    const newUnlocks: string[] = [];
    for (const r of def.rewardUnlocks ?? []) {
      if (!w.unlocks.includes(r)) {
        w.unlocks.push(r);
        newUnlocks.push(r);
      }
    }
    const newRegions: RegionId[] = [];
    for (const r of def.rewardRegions ?? []) {
      if (!w.regions.includes(r)) {
        w.regions.push(r);
        newRegions.push(r);
      }
    }
    if (def.rewardItems) for (const item of def.rewardItems) w.inventory[item] = (w.inventory[item] ?? 0) + 1;

    this.broadcast('quest_done', { qid, title: def.title });
    if (newUnlocks.length) this.broadcast('unlocks', { unlocks: w.unlocks, new: newUnlocks });
    if (newRegions.length) this.broadcast('regions', { regions: w.regions, new: newRegions });
    this.broadcast('inv', { inventory: w.inventory });
    this.broadcast('quest_state', { quests: w.quests });
    if (newRegions.length) this.broadcast('toast', { kind: 'success', text: `New place unlocked!` });
    void this.persist(worldId, token);
  }

  private creditGather(worldId: string, item: string, qty: number, token: string) {
    for (const { qid, q, def } of this.activeQuests(worldId)) {
      const step = def.steps[q.step];
      if (step?.gather && step.gather[item]) {
        q.counts[item] = (q.counts[item] ?? 0) + qty;
        if (q.counts[item] >= step.gather[item]) this.completeStep(worldId, qid, token);
        else this.broadcast('quest_state', { quests: this.data(worldId).quests });
      }
    }
  }

  private tryCompleteInteract(worldId: string, kind: string, token: string) {
    for (const { qid, def } of this.activeQuests(worldId)) {
      const step = def.steps[this.data(worldId).quests[qid].step];
      if (step?.interact === kind) this.completeStep(worldId, qid, token);
    }
  }

  private partnerInRegion(worldId: string, sessionId: string): string | null {
    const me = this.state.players.get(sessionId);
    if (!me) return null;
    for (const [sid, p] of this.state.players) {
      if (sid !== sessionId && p.region === me.region) return sid;
    }
    return null;
  }

  // ------------------------------------------------------------ messages
  private handleMove(client: Client, data: { x: number; y: number; facing: 1 | -1; anim: string; region?: string }) {
    const p = this.state.players.get(client.sessionId);
    const meta = this.meta.get(client.sessionId);
    if (!p || !meta) return;
    p.x = typeof data.x === 'number' ? Math.round(data.x) : p.x;
    p.y = typeof data.y === 'number' ? Math.round(data.y) : p.y;
    p.facing = data.facing === -1 ? -1 : 1;
    p.anim = typeof data.anim === 'string' ? data.anim.slice(0, 24) : 'idle';
    if (data.region && data.region !== p.region) {
      p.region = data.region;
      // 'visit' quest steps complete on first entry
      for (const { qid, def } of this.activeQuests(meta.worldId)) {
        const step = def.steps[this.data(meta.worldId).quests[qid].step];
        if (step?.visit === data.region) this.completeStep(meta.worldId, qid, meta.token);
      }
    }
  }

  private handleAuthRefresh(client: Client, data: { token: string }) {
    const meta = this.meta.get(client.sessionId);
    if (meta && typeof data?.token === 'string' && data.token.length > 20) {
      meta.token = data.token;
    }
  }

  private async handleAction(client: Client, msg: { type: string; payload?: Record<string, unknown> }) {
    const meta = this.meta.get(client.sessionId);
    if (!meta) return;
    const { worldId, token } = meta;
    const w = this.data(worldId);
    const payload = msg.payload ?? {};

    switch (msg.type) {
      // ---------------------------------------------------------- harvest
      case 'harvest': {
        const nodeId = String(payload.nodeId ?? '');
        const def = HARVEST_NODES.find((n) => n.id === nodeId);
        const me = this.state.players.get(client.sessionId);
        if (!def || !me) return;
        if (def.region !== me.region) return this.toast(client, 'Too far away…');
        let respawn = this.nodeRespawn.get(worldId);
        if (!respawn) {
          respawn = new Map();
          this.nodeRespawn.set(worldId, respawn);
        }
        const nextAt = respawn.get(nodeId) ?? 0;
        const now = Date.now();
        if (now < nextAt) return this.toast(client, 'Not ready yet — give it a moment.');

        // fishing needs a rod
        if (def.item === 'fish' && !(w.inventory['fishing_rod'] > 0)) {
          return this.toast(client, 'You need a fishing rod. Craft one from wood and herbs!');
        }

        let qty = 1;
        if (w.inventory['basket'] > 0) qty += 1;
        if (def.item === 'blossom' && def.region === 'garden' && w.inventory['watering_can'] > 0) qty += 1;

        w.inventory[def.item] = (w.inventory[def.item] ?? 0) + qty;
        respawn.set(nodeId, now + def.respawnSec * 1000);

        this.broadcast('node', { nodeId, nextAt, by: client.sessionId, item: def.item, qty });
        this.broadcast('inv', { inventory: w.inventory });
        this.creditGather(worldId, def.item, qty, token);
        void this.persist(worldId, token);
        break;
      }

      // ---------------------------------------------------------- craft
      case 'craft': {
        const recipeId = String(payload.recipeId ?? '');
        const recipe = RECIPE_MAP[recipeId];
        if (!recipe) return this.toast(client, 'Unknown recipe.');
        const result = recipe.result;
        const isStyle = ROOM_STYLES.some((s) => s.id === result);
        if (!isStyle && !FURNITURE_MAP[result] && !['basket', 'watering_can', 'fishing_rod'].includes(result)) {
          return this.toast(client, 'Unknown craft result.');
        }
        if (recipe.unlockedBy && !w.unlocks.includes(recipe.unlockedBy)) {
          return this.toast(client, 'This recipe is still a mystery. Keep adventuring!');
        }
        for (const [item, need] of Object.entries(recipe.cost)) {
          if ((w.inventory[item] ?? 0) < need) {
            return this.toast(client, `Not enough ${item}.`);
          }
        }
        for (const [item, need] of Object.entries(recipe.cost)) {
          w.inventory[item] -= need;
          if (w.inventory[item] <= 0) delete w.inventory[item];
        }
        w.inventory[result] = (w.inventory[result] ?? 0) + (recipe.count ?? 1);
        this.broadcast('inv', { inventory: w.inventory });
        this.toast(client, `Crafted ${result.replace(/_/g, ' ')}!`, 'success');
        for (const { qid, def } of this.activeQuests(worldId)) {
          const step = def.steps[w.quests[qid].step];
          if (step?.craft === result) this.completeStep(worldId, qid, token);
        }
        void this.persist(worldId, token);
        break;
      }

      // ---------------------------------------------------------- furniture
      case 'furniture': {
        const op = String(payload.op ?? '');
        const home = w.home;
        if (op === 'place') {
          const itemId = String(payload.itemId ?? '');
          if (!FURNITURE_MAP[itemId]) return this.toast(client, 'Unknown furniture.');
          if (!(w.inventory[itemId] > 0)) return this.toast(client, `You don't have a ${itemId.replace(/_/g, ' ')}.`);
          const room = String(payload.room ?? 'living');
          w.inventory[itemId] -= 1;
          if (w.inventory[itemId] <= 0) delete w.inventory[itemId];
          home.rooms[room] = home.rooms[room] ?? [];
          home.rooms[room].push({
            uid: crypto.randomUUID(),
            itemId,
            room,
            x: Number(payload.x ?? 450),
            y: Number(payload.y ?? 480),
            flip: Boolean(payload.flip ?? false),
          });
          for (const { qid, def } of this.activeQuests(worldId)) {
            const step = def.steps[w.quests[qid].step];
            if (step?.place === itemId) this.completeStep(worldId, qid, token);
          }
        } else if (op === 'move') {
          const uid = String(payload.uid ?? '');
          const room = String(payload.room ?? '');
          for (const list of Object.values(home.rooms)) {
            const f = list.find((x) => x.uid === uid);
            if (f) {
              f.x = Number(payload.x ?? f.x);
              f.y = Number(payload.y ?? f.y);
              f.flip = Boolean(payload.flip ?? f.flip);
              if (payload.room && payload.room !== f.room && typeof payload.room === 'string') {
                const idx = list.indexOf(f);
                list.splice(idx, 1);
                home.rooms[payload.room] = home.rooms[payload.room] ?? [];
                f.room = payload.room;
                home.rooms[payload.room].push(f);
              }
              break;
            }
          }
        } else if (op === 'remove') {
          const uid = String(payload.uid ?? '');
          for (const [room, list] of Object.entries(home.rooms)) {
            const idx = list.findIndex((x) => x.uid === uid);
            if (idx >= 0) {
              const [f] = list.splice(idx, 1);
              w.inventory[f.itemId] = (w.inventory[f.itemId] ?? 0) + 1;
              break;
            }
          }
        } else {
          return;
        }
        this.broadcast('home', { home });
        void this.persist(worldId, token);
        break;
      }

      // ---------------------------------------------------------- room styling
      case 'styleRoom': {
        const room = String(payload.room ?? '');
        const kind = payload.kind === 'floor' ? 'floor' : 'wallpaper';
        const styleId = String(payload.styleId ?? '');
        const style = ROOM_STYLES.find((s) => s.id === styleId && s.kind === kind);
        if (!room || !style) return this.toast(client, 'Unknown style.');
        if (!(w.inventory[styleId] > 0)) return this.toast(client, `Craft a ${style.name} first.`);
        w.inventory[styleId] -= 1;
        if (w.inventory[styleId] <= 0) delete w.inventory[styleId];
        w.home.styles[room] = { wallpaper: w.home.styles[room]?.wallpaper ?? '', floor: w.home.styles[room]?.floor ?? '' };
        w.home.styles[room][kind] = styleId;
        this.broadcast('inv', { inventory: w.inventory });
        this.broadcast('home', { home: w.home });
        void this.persist(worldId, token);
        break;
      }

      // ---------------------------------------------------------- NPC talk
      case 'questTalk': {
        const npcId = String(payload.npcId ?? '');
        if (!NPC_MAP[npcId]) return;
        for (const [qid, def] of Object.entries(QUEST_MAP)) {
          if (def.npc !== npcId) continue;
          const q = w.quests[qid];
          if (!q) {
            if (this.questAvailable(worldId, qid)) {
              w.quests[qid] = { started: true, step: 0, counts: {}, done: false };
              this.broadcast('quest_state', { quests: w.quests });
              this.broadcast('quest_started', { qid, title: def.title });
            }
            continue;
          }
          if (q.started && !q.done) {
            const step = def.steps[q.step];
            if (step?.interact === `talk_${npcId}`) this.completeStep(worldId, qid, token);
          }
        }
        void this.persist(worldId, token);
        break;
      }

      // ---------------------------------------------------------- gift
      case 'gift': {
        const item = String(payload.item ?? '');
        if (!(w.inventory[item] > 0)) return this.toast(client, "You don't have that to give.");
        this.broadcast('gift', { from: client.sessionId, item, fromName: this.state.players.get(client.sessionId)?.name ?? '' });
        this.toast(client, 'Gift sent with love!', 'success');
        break;
      }

      // ---------------------------------------------------------- cozy interactions
      case 'interact': {
        const kind = String(payload.kind ?? '');
        const me = this.state.players.get(client.sessionId);
        if (!me) return;
        const partner = this.partnerInRegion(worldId, client.sessionId);
        const needsPartner =
          ['hug', 'handhold', 'sit_together', 'picnic', 'sunset_hill', 'stargaze_peak', 'photo'].includes(kind) &&
          partner != null;

        if (kind === 'valley_switches') {
          if (me.region !== 'valley') return this.toast(client, 'The twin switches are in Mushroom Valley.');
          this.valleyPresses.set(client.sessionId, Date.now());
          for (const [sid, ts] of this.valleyPresses) {
            if (sid !== client.sessionId && Date.now() - ts < SWITCH_WINDOW_MS) {
              this.broadcast('moment', { kind: 'valley_duet', players: [client.sessionId, sid] });
              w.discoveries.push('valley_duet');
              w.inventory['glowcap'] = (w.inventory['glowcap'] ?? 0) + 2;
              w.inventory['crystal'] = (w.inventory['crystal'] ?? 0) + 1;
              this.broadcast('inv', { inventory: w.inventory });
              this.broadcast('chest', { by: client.sessionId, with: sid });
              this.tryCompleteInteract(worldId, 'valley_switches', token);
              this.valleyPresses.delete(sid);
              this.valleyPresses.delete(client.sessionId);
              void this.persist(worldId, token);
              return;
            }
          }
          return this.toast(client, 'The switch hums… waiting for the other half of the duet.');
        }

        const regionSpots: Record<string, RegionId> = {
          sunset_hill: 'seaside',
          stargaze_peak: 'snow',
          picnic: 'garden',
        };
        if (regionSpots[kind] && me.region !== regionSpots[kind]) {
          return this.toast(client, 'That spot is somewhere else.');
        }

        if (partner && needsPartner) {
          this.broadcast('moment', { kind, players: [client.sessionId, partner], by: client.sessionId });
          if (['hug', 'handhold', 'picnic', 'sunset_hill', 'stargaze_peak', 'photo'].includes(kind)) {
            this.tryCompleteInteract(worldId, kind, token);
          }
        } else if (needsPartner) {
          // Solo players may complete partner moments after a little "wish"
          const existing = this.soloWish.get(client.sessionId);
          if (existing) return this.toast(client, 'Wishing already…');
          this.toast(client, 'You close your eyes and think of them… (10s)');
          const t = setTimeout(() => {
            this.soloWish.delete(client.sessionId);
            const still = this.state.players.get(client.sessionId);
            if (!still || still.region !== me.region) return;
            this.broadcast('moment', { kind, players: [client.sessionId], solo: true, by: client.sessionId });
            this.tryCompleteInteract(worldId, kind, token);
          }, SOLO_WISH_MS);
          this.soloWish.set(client.sessionId, t);
        } else {
          this.broadcast('moment', { kind, players: [client.sessionId], by: client.sessionId });
        }
        break;
      }

      // ---------------------------------------------------------- discovery
      case 'discovery': {
        const id = String(payload.id ?? '').slice(0, 64);
        if (id && !w.discoveries.includes(id)) {
          w.discoveries.push(id);
          this.broadcast('discovery', { id, discoveries: w.discoveries });
          this.toast(client, 'Discovery recorded in your journal!', 'success');
          void this.persist(worldId, token);
        }
        break;
      }

      // ---------------------------------------------------------- appearance
      case 'appearance': {
        const appearance = payload.appearance;
        if (appearance && typeof appearance === 'object') {
          await userClient(token)
            .from('profiles')
            .update({ appearance })
            .eq('id', meta.userId);
          const p = this.state.players.get(client.sessionId);
          if (p) p.appearanceJson = JSON.stringify(appearance);
          this.toast(client, 'Look updated!', 'success');
        }
        break;
      }

      default:
        this.toast(client, 'Unknown action.');
    }
  }
}

function defaultAppearanceFor(userId: string): Record<string, unknown> {
  const palettes = [
    { hairColor: 0x6b4a3a, outfitColor: 0xf2a6b8, accentColor: 0xffe1a8, eyeColor: 0x5a4632 },
    { hairColor: 0x3d3a45, outfitColor: 0x9fd8d8, accentColor: 0xffd1dc, eyeColor: 0x39506b },
  ];
  const idx = parseInt(userId.slice(0, 6), 16) % 2;
  return {
    hair: idx === 0 ? 'long' : 'short',
    hairColor: palettes[idx].hairColor,
    skin: 0xffe0c4,
    eyeColor: palettes[idx].eyeColor,
    outfitColor: palettes[idx].outfitColor,
    outfitStyle: idx === 0 ? 'dress' : 'pants',
    accentColor: palettes[idx].accentColor,
    accessory: 'none',
  };
}
