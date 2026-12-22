import { Client, Room } from 'colyseus.js';
import { GAME_SERVER_URL } from '../config.js';
import { bus, EV } from './bus.js';
import { saveToken } from './supabaseClient.js';
import type {
  HomeLayout, MemoryEntry, QuestProgressData, RegionId, WorldFlags, WorldSnapshot,
} from '@evernest/shared';

export interface RemotePlayer {
  sessionId: string;
  userId: string;
  name: string;
  appearanceJson: string;
  x: number;
  y: number;
  facing: 1 | -1;
  anim: string;
  region: string;
}

/** Client-side mirror of everything the server tells us. */
export class GameStore {
  sessionId = '';
  worldId = '';
  worldName = '';
  profile: { id: string; name: string; appearance: unknown } | null = null;
  inventory: Record<string, number> = {};
  /** My personal pouch (keyed by item id). */
  personalMine: Record<string, number> = {};
  flags: WorldFlags = {};
  home: HomeLayout = { rooms: {}, styles: {} };
  quests: Record<string, QuestProgressData> = {};
  regions: RegionId[] = ['garden', 'home', 'forest'];
  discoveries: string[] = [];
  unlocks: string[] = [];
  players = new Map<string, RemotePlayer>();
  connected = false;
}

export const store = new GameStore();

export class GameClient {
  room: Room | null = null;
  private client = new Client(GAME_SERVER_URL);
  private moveTimer: ReturnType<typeof setInterval> | null = null;
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private latestMove: { x: number; y: number; facing: 1 | -1; anim: string; region: string } | null = null;
  private reconnecting = false;
  /** true once the current join has actually received a snapshot (i.e. we were IN the world) */
  private everConnected = false;

  async connect(worldId: string): Promise<void> {
    bus.emit(EV.CONNECT_STATE, { state: 'connecting' });
    this.everConnected = false;
    let token: string;
    try {
      token = await saveToken();
    } catch (err) {
      const message = (err as Error)?.message === 'No session'
        ? 'Your session expired — please sign in again.'
        : String((err as Error)?.message ?? err);
      bus.emit(EV.CONNECT_STATE, { state: 'error', detail: message });
      throw new Error(message);
    }
    const joinP = this.client.joinOrCreate('world', { worldId, token });
    // Never let a slow/dead server freeze the UI on "Entering our world…".
    const timeoutP = new Promise<never>((_, rej) =>
      setTimeout(
        () => rej(new Error('The world took too long to answer (the server may be waking up). Try again in a minute.')),
        45000,
      ),
    );
    try {
      const room = await Promise.race([joinP, timeoutP]);
      this.room = room;
      this.wireRoom(room);
      this.startLoops();
      bus.emit(EV.CONNECT_STATE, { state: 'connected' });
      room.onLeave((code) => {
        if (this.room !== room) return;
        if (code === 1000) {
          bus.emit(EV.CONNECT_STATE, { state: 'closed' });
          return;
        }
        if (this.everConnected) {
          bus.emit(EV.CONNECT_STATE, { state: 'reconnecting' });
          void this.tryReconnect(worldId);
        } else {
          // Dropped before ever entering — do not loop reconnects, surface it.
          bus.emit(EV.CONNECT_STATE, { state: 'error', detail: 'Disconnected before entering the world. Please try again.' });
        }
      });
    } catch (err) {
      // If a slow join eventually succeeds after our timeout gave up, release it.
      void joinP
        .then((room) => {
          if (this.room !== room) {
            try { room.leave(true); } catch { /* already gone */ }
          }
        })
        .catch(() => { /* join itself failed — nothing to release */ });
      bus.emit(EV.CONNECT_STATE, { state: 'error', detail: String((err as Error)?.message ?? err) });
      throw err;
    }
  }

  private wireRoom(room: Room) {
    room.onMessage('snapshot', (msg) => {
      store.sessionId = msg.sessionId;
      store.worldId = msg.worldId;
      store.worldName = msg.worldName;
      store.profile = msg.profile;
      const snap = msg.snapshot as WorldSnapshot;
      store.inventory = snap.inventory ?? {};
      store.personalMine = snap.personal?.[msg.profile?.id ?? ''] ?? {};
      store.flags = snap.flags ?? {};
      store.home = snap.home ?? { rooms: {}, styles: {} };
      store.quests = snap.quests ?? {};
      store.regions = snap.regions ?? ['garden', 'home', 'forest'];
      store.discoveries = snap.discoveries ?? [];
      store.unlocks = (snap as { unlocks?: string[] }).unlocks ?? [];
      store.connected = true;
      this.everConnected = true;
      const seen = new Set<string>();
      for (const o of msg.others ?? []) {
        seen.add(o.sessionId);
        // Keep richer entries that the room-state sync may already have added.
        const existing = store.players.get(o.sessionId);
        store.players.set(o.sessionId, existing
          ? { ...existing, region: o.region ?? existing.region }
          : {
              sessionId: o.sessionId, userId: '', name: o.name, appearanceJson: '{}',
              x: 500, y: 520, facing: 1, anim: 'idle', region: o.region,
            });
      }
      for (const sid of [...store.players.keys()]) {
        if (!seen.has(sid)) store.players.delete(sid);
      }
      bus.emit(EV.SNAPSHOT, msg);
      bus.emit(EV.INV, { inventory: store.inventory });
      bus.emit(EV.PERSONAL, { personal: store.personalMine });
      bus.emit(EV.FLAGS, { flags: store.flags });
      bus.emit(EV.HOME, { home: store.home });
      bus.emit(EV.QUESTS, { quests: store.quests });
      bus.emit(EV.REGIONS, { regions: store.regions });
      bus.emit(EV.DISCOVERIES, { discoveries: store.discoveries });
      bus.emit(EV.PLAYERS, {});
      bus.emit(EV.SAVE_OK, {});
    });

    room.onMessage('player_joined', (msg) => {
      if (!store.players.has(msg.sessionId)) {
        store.players.set(msg.sessionId, {
          sessionId: msg.sessionId, userId: '', name: msg.name,
          appearanceJson: msg.appearanceJson ?? '{}', x: 500, y: 520, facing: 1, anim: 'idle', region: msg.region,
        });
        bus.emit(EV.PLAYERS, {});
        bus.emit(EV.TOAST, { kind: 'success', text: `${msg.name} joined the world!` });
      }
    });

    room.onMessage('player_left', (msg) => {
      const p = store.players.get(msg.sessionId);
      if (p) {
        store.players.delete(msg.sessionId);
        bus.emit(EV.PLAYERS, {});
        bus.emit(EV.TOAST, { kind: 'info', text: `${p.name} left the world.` });
      }
    });

    room.onMessage('inv', (msg) => {
      store.inventory = msg.inventory ?? {};
      bus.emit(EV.INV, { inventory: store.inventory });
    });

    room.onMessage('personal', (msg) => {
      store.personalMine = msg.personal ?? {};
      bus.emit(EV.PERSONAL, { personal: store.personalMine });
    });

    room.onMessage('flags', (msg) => {
      store.flags = msg.flags ?? {};
      bus.emit(EV.FLAGS, { flags: store.flags });
    });

    room.onMessage('bridge', (msg) => {
      bus.emit(EV.BRIDGE, msg);
    });

    room.onMessage('home', (msg) => {
      store.home = msg.home ?? store.home;
      bus.emit(EV.HOME, { home: store.home });
    });

    room.onMessage('quest_state', (msg) => {
      store.quests = msg.quests ?? {};
      bus.emit(EV.QUESTS, { quests: store.quests });
    });

    room.onMessage('quest_started', (msg) => {
      bus.emit(EV.QUEST_STARTED, msg);
      bus.emit(EV.TOAST, { kind: 'info', text: `New quest: ${msg.title}` });
    });

    room.onMessage('quest_done', (msg) => {
      bus.emit(EV.QUEST_DONE, msg);
    });

    room.onMessage('unlocks', (msg) => {
      store.unlocks = msg.unlocks ?? store.unlocks;
      bus.emit(EV.TOAST, {
        kind: 'success',
        text: `New recipe${(msg.new ?? []).length > 1 ? 's' : ''} unlocked!`,
      });
    });

    room.onMessage('regions', (msg) => {
      store.regions = msg.regions ?? store.regions;
      bus.emit(EV.REGIONS, { regions: store.regions });
    });

    room.onMessage('discovery', (msg) => {
      store.discoveries = msg.discoveries ?? store.discoveries;
      bus.emit(EV.DISCOVERIES, { discoveries: store.discoveries });
    });

    room.onMessage('toast', (msg) => {
      bus.emit(EV.TOAST, msg);
    });

    room.onMessage('node', (msg) => {
      bus.emit(EV.NODE, msg);
    });

    room.onMessage('moment', (msg) => {
      bus.emit(EV.MOMENT, msg);
    });

    room.onMessage('gift', (msg) => {
      const itemName = String(msg.item ?? 'something').replace(/_/g, ' ');
      bus.emit(EV.GIFT, msg);
      bus.emit(EV.TOAST, {
        kind: 'success',
        text: `${msg.fromName ?? 'Your partner'} gave you a ${itemName}!`,
      });
    });

    room.onMessage('chest', (msg) => {
      bus.emit(EV.CHEST, msg);
      bus.emit(EV.TOAST, { kind: 'success', text: 'The valley rewards your duet with a little chest!' });
    });

    room.onMessage('fatal', (msg) => {
      bus.emit(EV.FATAL, msg);
      bus.emit(EV.CONNECT_STATE, { state: 'error', detail: String(msg?.message ?? 'Could not enter the world.') });
    });

    // Live partner sync from the room state (positions / anims / regions).
    // The schema classes are built dynamically on the client from the join
    // handshake, so `room.state` mirrors the server's RoomState.
    const remoteState = room.state as unknown as {
      players?: {
        onAdd(fn: (p: any, sid: string) => void): void;
        onRemove(fn: (p: any, sid: string) => void): void;
      };
    };
    if (remoteState?.players && typeof remoteState.players.onAdd === 'function') {
      remoteState.players.onAdd((p, sid) => {
        if (sid === room.sessionId) return;
        const entry: RemotePlayer = store.players.get(sid) ?? {
          sessionId: sid, userId: '', name: p.name ?? '', appearanceJson: '{}',
          x: 500, y: 520, facing: 1, anim: 'idle', region: 'garden',
        };
        entry.userId = p.userId ?? entry.userId;
        entry.name = p.name ?? entry.name;
        entry.appearanceJson = p.appearanceJson ?? entry.appearanceJson;
        entry.x = typeof p.x === 'number' ? p.x : entry.x;
        entry.y = typeof p.y === 'number' ? p.y : entry.y;
        entry.facing = p.facing === -1 ? -1 : 1;
        entry.anim = p.anim ?? entry.anim;
        entry.region = p.region ?? entry.region;
        store.players.set(sid, entry);
        bus.emit(EV.PLAYERS, {});
        p.onChange(() => {
          const rp = store.players.get(sid);
          if (!rp) return;
          const prevRegion = rp.region;
          rp.x = typeof p.x === 'number' ? p.x : rp.x;
          rp.y = typeof p.y === 'number' ? p.y : rp.y;
          rp.facing = p.facing === -1 ? -1 : 1;
          rp.anim = p.anim ?? rp.anim;
          rp.region = p.region ?? rp.region;
          rp.name = p.name ?? rp.name;
          rp.appearanceJson = p.appearanceJson ?? rp.appearanceJson;
          if (rp.region !== prevRegion) bus.emit(EV.PLAYERS, {});
        });
      });
      remoteState.players.onRemove((_p, sid) => {
        if (store.players.delete(sid)) bus.emit(EV.PLAYERS, {});
      });
    }
  }

  private async tryReconnect(worldId: string) {
    if (this.reconnecting) return;
    this.reconnecting = true;
    for (let attempt = 1; attempt <= 6; attempt++) {
      await new Promise((r) => setTimeout(r, Math.min(1000 * attempt, 5000)));
      try {
        bus.emit(EV.CONNECT_STATE, { state: 'reconnecting' });
        await this.connect(worldId);
        this.reconnecting = false;
        bus.emit(EV.TOAST, { kind: 'success', text: 'Reconnected to Evernest!' });
        return;
      } catch {
        /* keep trying */
      }
    }
    this.reconnecting = false;
    bus.emit(EV.CONNECT_STATE, { state: 'error', detail: 'Could not reconnect. Please refresh.' });
  }

  private startLoops() {
    this.stopLoops();
    this.moveTimer = setInterval(() => {
      if (!this.room || !this.latestMove) return;
      this.room.send('move', this.latestMove);
    }, 80);
    this.refreshTimer = setInterval(async () => {
      if (!this.room) return;
      try {
        const token = await saveToken();
        this.room.send('auth_refresh', { token });
      } catch {
        /* session lost; leave handling to onLeave */
      }
    }, 9 * 60 * 1000);
  }

  private stopLoops() {
    if (this.moveTimer) clearInterval(this.moveTimer);
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.moveTimer = null;
    this.refreshTimer = null;
  }

  sendMove(x: number, y: number, facing: 1 | -1, anim: string, region: string) {
    this.latestMove = { x, y, facing, anim, region };
  }

  sendAction(type: string, payload: Record<string, unknown> = {}) {
    this.room?.send('action', { type, payload });
  }

  leave() {
    this.stopLoops();
    const r = this.room;
    this.room = null;
    r?.leave(true);
    store.connected = false;
  }
}

export const gameClient = new GameClient();
