import { Room, Client, ServerError } from '@colyseus/core';
import {
  HARVEST_NODES, QUEST_MAP, RECIPE_MAP, FURNITURE_MAP, ROOM_STYLES, NPC_MAP,
  type RegionId, type HomeLayout, type QuestProgressData, type WorldFlags,
} from '@evernest/shared';
import { RoomState, PlayerState, type SessionMeta } from './state.js';
import { userClient, verifyToken, fetchProfile, ensureProfile, fetchWorldStateRow, persistWorldState } from '../supabase.js';

export interface WorldData {
  inventory: Record<string, number>;
  /** Personal (per-player) inventories keyed by Supabase user id. */
  personal: Record<string, Record<string, number>>;
  home: HomeLayout;
  quests: Record<string, QuestProgressData>;
  regions: RegionId[];
  discoveries: string[];
  unlocks: string[];
  flags: WorldFlags;
}

const MAIN_CHAIN: string[] = ['q_welcome', 'q_first_home', 'q_forest', 'q_valley', 'q_seaside', 'q_snow'];
const INITIAL_REGIONS: RegionId[] = ['garden', 'home', 'forest'];
const SOLO_WISH_MS = 10_000;
const SWITCH_WINDOW_MS = 8_000;
const LEVER_WINDOW_MS = 12_000;
const GARDEN_BLOOM_AT = 2;

function freshWorld(): WorldData {
  return {
    inventory: {},
    personal: {},
    home: { rooms: {}, styles: {} },
    quests: {},
    regions: [...INITIAL_REGIONS],
    discoveries: [],
    unlocks: [],
    flags: {},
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
  private leverPresses = new Map<string, { left: number; right: number }>();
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
      if (stored.personal) merged.personal = stored.personal;
      if (stored.home) merged.home = stored.home;
      if (stored.quests) merged.quests = stored.quests;
      if (stored.regions) merged.regions = stored.regions;
      if (stored.discoveries) merged.discoveries = stored.discoveries;
      if (stored.unlocks) merged.unlocks = stored.unlocks;
      if (stored.flags) merged.flags = stored.flags;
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

    // Private line: only this client's personal inventory.
    client.send('personal', { personal: this.data(worldId).personal[auth.userId] ?? {} });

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
    this.leverPresses.delete(client.sessionId);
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

  // ------------------------------------------------- personal / shared storage
  /** Where the player keeps their own things. */
  private pouch(worldId: string, userId: string): Record<string, number> {
    const w = this.data(worldId);
    w.personal[userId] = w.personal[userId] ?? {};
    return w.personal[userId];
  }

  /** True when mine+shared covers every cost entry. */
  private canAfford(worldId: string, userId: string, cost: Record<string, number>): boolean {
    const mine = this.pouch(worldId, userId);
    const shared = this.data(worldId).inventory;
    return Object.entries(cost).every(([item, need]) => (mine[item] ?? 0) + (shared[item] ?? 0) >= need);
  }

  /** Deducts a cost personal-first, then from shared storage. Assumes canAfford. */
  private takeItems(worldId: string, userId: string, cost: Record<string, number>): void {
    const mine = this.pouch(worldId, userId);
    const shared = this.data(worldId).inventory;
    for (const [item, need] of Object.entries(cost)) {
      let left = need;
      const fromMine = Math.min(mine[item] ?? 0, left);
      if (fromMine > 0) {
        mine[item] -= fromMine;
        if (mine[item] <= 0) delete mine[item];
        left -= fromMine;
      }
      if (left > 0) {
        shared[item] = (shared[item] ?? 0) - left;
        if (shared[item] <= 0) delete shared[item];
      }
    }
  }

  private broadcastPersonal(worldId: string): void {
    const w = this.data(worldId);
    for (const client of this.clients) {
      const meta = this.meta.get(client.sessionId);
      if (meta) client.send('personal', { personal: w.personal[meta.userId] ?? {} });
    }
  }

  /** The other member of this world (may be offline). */
  private async partnerUserId(worldId: string, userId: string, token: string): Promise<string | null> {
    const online = [...this.state.players.values()].find((p) => p.userId && p.userId !== userId)?.userId;
    if (online) return online;
    try {
      const { data } = await userClient(token)
        .from('world_members')
        .select('user_id')
        .eq('world_id', worldId)
        .neq('user_id', userId)
        .limit(1);
      return data?.[0]?.user_id ?? null;
    } catch {
      return null;
    }
  }

  private broadcastFlags(worldId: string): void {
    this.broadcast('flags', { flags: this.data(worldId).flags });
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

        // Gathered materials go to the gatherer's personal pouch.
        const pouch = this.pouch(worldId, meta.userId);
        pouch[def.item] = (pouch[def.item] ?? 0) + qty;
        respawn.set(nodeId, now + def.respawnSec * 1000);

        this.broadcast('node', { nodeId, nextAt, by: client.sessionId, item: def.item, qty });
        client.send('personal', { personal: pouch });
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
        if (!this.canAfford(worldId, meta.userId, recipe.cost)) {
          const missing = Object.entries(recipe.cost)
            .filter(([item, need]) => (this.pouch(worldId, meta.userId)[item] ?? 0) + (w.inventory[item] ?? 0) < need)
            .map(([item]) => item);
          return this.toast(client, `Not enough ${missing.map((m) => m.replace(/_/g, ' ')).join(', ')}.`);
        }
        this.takeItems(worldId, meta.userId, recipe.cost);
        // Crafted things belong to the maker (they can gift them later).
        const mine = this.pouch(worldId, meta.userId);
        mine[result] = (mine[result] ?? 0) + (recipe.count ?? 1);
        this.broadcast('inv', { inventory: w.inventory });
        client.send('personal', { personal: mine });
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
          if (!this.canAfford(worldId, meta.userId, { [itemId]: 1 })) {
            return this.toast(client, `You don't have a ${itemId.replace(/_/g, ' ')}.`);
          }
          const room = String(payload.room ?? 'living');
          this.takeItems(worldId, meta.userId, { [itemId]: 1 });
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
              const mine = this.pouch(worldId, meta.userId);
              mine[f.itemId] = (mine[f.itemId] ?? 0) + 1;
              client.send('personal', { personal: mine });
              break;
            }
          }
        } else {
          return;
        }
        this.broadcast('home', { home });
        this.broadcastPersonal(worldId);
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
        if (!this.canAfford(worldId, meta.userId, { [styleId]: 1 })) {
          return this.toast(client, `Craft a ${style.name} first.`);
        }
        this.takeItems(worldId, meta.userId, { [styleId]: 1 });
        client.send('personal', { personal: this.pouch(worldId, meta.userId) });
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

      // ---------------------------------------------------------- gift (real transfer)
      case 'gift': {
        const item = String(payload.item ?? '');
        const mine = this.pouch(worldId, meta.userId);
        if (!(mine[item] > 0)) {
          if (!(w.inventory[item] > 0)) return this.toast(client, "You don't have that to give.");
          // Shared stock only: move into personal first so gifts always come from your own hands.
          w.inventory[item] -= 1;
          if (w.inventory[item] <= 0) delete w.inventory[item];
          mine[item] = (mine[item] ?? 0) + 1;
        }
        const toUserId = await this.partnerUserId(worldId, meta.userId, token);
        if (!toUserId) return this.toast(client, 'There is no one to give it to yet.');
        mine[item] -= 1;
        if (mine[item] <= 0) delete mine[item];
        const theirs = this.pouch(worldId, toUserId);
        theirs[item] = (theirs[item] ?? 0) + 1;
        this.broadcast('gift', { from: client.sessionId, item, fromName: this.state.players.get(client.sessionId)?.name ?? '' });
        this.broadcastPersonal(worldId);
        this.broadcast('inv', { inventory: w.inventory });
        this.toast(client, 'Gift sent with love!', 'success');
        void this.persist(worldId, token);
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
              const pouch = this.pouch(worldId, meta.userId);
              pouch['glowcap'] = (pouch['glowcap'] ?? 0) + 2;
              pouch['crystal'] = (pouch['crystal'] ?? 0) + 1;
              client.send('personal', { personal: pouch });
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

        // ---------------------------------------------- forest bridge puzzle
        if (kind === 'lever_left' || kind === 'lever_right') {
          if (me.region !== 'forest') return this.toast(client, 'The old levers are in the Whispering Forest.');
          if (w.flags.bridgeOpen) return this.toast(client, 'The bridge is already down — the clearing awaits!');

          const side = kind === 'lever_left' ? 'left' : 'right';
          const otherSide = side === 'left' ? 'right' : 'left';
          let record = this.leverPresses.get(client.sessionId) ?? { left: 0, right: 0 };
          record[side] = Date.now();
          this.leverPresses.set(client.sessionId, record);

          const fresh = (t: number) => t > 0 && Date.now() - t < LEVER_WINDOW_MS;
          const openBridge = (opener: string, helper?: string) => {
            w.flags.bridgeOpen = true;
            if (!w.discoveries.includes('bridge_secret')) w.discoveries.push('bridge_secret');
            this.broadcast('bridge', { open: true, by: opener, with: helper });
            this.broadcast('moment', { kind: 'bridge', players: helper ? [opener, helper] : [opener], solo: !helper });
            this.broadcast('discovery', { id: 'bridge_secret', discoveries: w.discoveries });
            this.broadcastFlags(worldId);
            this.toast(client, 'The bridge lowers with a warm creak!', 'success');
            this.tryCompleteInteract(worldId, 'forest_bridge', token);
            this.leverPresses.clear();
            void this.persist(worldId, token);
          };

          // Co-op: a different player threw the other lever just now.
          const partnerPress = [...this.leverPresses.entries()].find(([sid, lp]) => {
            if (sid === client.sessionId) return false;
            return fresh(lp[otherSide]);
          });
          if (partnerPress) return openBridge(client.sessionId, partnerPress[0]);

          // Solo: same player must throw the opposite lever, then wait a wish.
          if (fresh(record[otherSide]) && !this.soloWish.has(client.sessionId)) {
            this.toast(client, 'Both levers thrown — the gears grind slowly… (10s)');
            const t = setTimeout(() => {
              this.soloWish.delete(client.sessionId);
              if (!this.state.players.get(client.sessionId) || w.flags.bridgeOpen) return;
              openBridge(client.sessionId);
            }, SOLO_WISH_MS);
            this.soloWish.set(client.sessionId, t);
            return;
          }
          return this.toast(client, 'The lever creaks… the other one waits further along the path.');
        }

        // ---------------------------------------------- hidden clearing chest
        if (kind === 'forest_chest') {
          if (me.region !== 'forest') return this.toast(client, 'That chest is somewhere in the forest.');
          if (!w.flags.bridgeOpen) return this.toast(client, 'The bridge is still up — the levers guard the way.');
          if (w.flags.chestTaken) return this.toast(client, 'The chest is empty, but the memory stays.');
          w.flags.chestTaken = true;
          const pouch = this.pouch(worldId, meta.userId);
          pouch['crystal'] = (pouch['crystal'] ?? 0) + 2;
          pouch['glowcap'] = (pouch['glowcap'] ?? 0) + 2;
          pouch['shell'] = (pouch['shell'] ?? 0) + 1;
          client.send('personal', { personal: pouch });
          this.broadcast('chest', { by: client.sessionId, forest: true });
          if (!w.discoveries.includes('clearing_chest')) w.discoveries.push('clearing_chest');
          this.broadcast('discovery', { id: 'clearing_chest', discoveries: w.discoveries });
          this.broadcastFlags(worldId);
          this.toast(client, 'The old chest opens — treasures!', 'success');
          void this.persist(worldId, token);
          return;
        }

        // ---------------------------------------------- co-op garden bed
        if (kind === 'garden_bed') {
          if (me.region !== 'garden') return this.toast(client, 'The garden bed is back home in Our Garden.');
          const planted = w.flags.gardenPlants ?? 0;
          if (planted >= GARDEN_BLOOM_AT) return this.toast(client, 'The bed is blooming — take a photo with it!');
          if (!this.canAfford(worldId, meta.userId, { blossom: 1 })) {
            return this.toast(client, 'You need a blossom to plant. The bushes are full of them!');
          }
          this.takeItems(worldId, meta.userId, { blossom: 1 });
          w.flags.gardenPlants = planted + 1;
          client.send('personal', { personal: this.pouch(worldId, meta.userId) });
          this.broadcast('inv', { inventory: w.inventory });
          this.broadcastFlags(worldId);
          if ((w.flags.gardenPlants ?? 0) >= GARDEN_BLOOM_AT) {
            this.broadcast('moment', { kind: 'garden_bloom', players: [client.sessionId] });
            const pouch = this.pouch(worldId, meta.userId);
            pouch['herb'] = (pouch['herb'] ?? 0) + 4;
            pouch['blossom_vase'] = (pouch['blossom_vase'] ?? 0) + 1;
            client.send('personal', { personal: pouch });
            if (!w.discoveries.includes('first_blooms')) w.discoveries.push('first_blooms');
            this.broadcast('discovery', { id: 'first_blooms', discoveries: w.discoveries });
            this.toast(client, 'The bed blooms — herbs and a vase for you!', 'success');
            this.tryCompleteInteract(worldId, 'garden_bed', token);
          } else {
            this.toast(client, 'One planted — the bed is waiting for another blossom.');
          }
          void this.persist(worldId, token);
          return;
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
