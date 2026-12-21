import { Client, Room } from 'colyseus.js';
import { GAME_SERVER_URL } from '../config.js';
import { bus, EV } from './bus.js';
import { saveToken } from './supabaseClient.js';
import type {
  HomeLayout, MemoryEntry, QuestProgressData, RegionId, WorldSnapshot,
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

  async connect(worldId: string): Promise<void> {
    bus.emit(EV.CONNECT_STATE, { state: 'connecting' });
    const token = await saveToken();
    try {
      const room = await this.client.joinOrCreate('world', { worldId, token });
      this.room = room;
      this.wireRoom(room);
      this.startLoops();
      bus.emit(EV.CONNECT_STATE, { state: 'connected' });
      room.onLeave((code) => {
        if (this.room !== room) return;
        bus.emit(EV.CONNECT_STATE, { state: code === 1000 ? 'closed' : 'reconnecting' });
        if (code !== 1000) void this.tryReconnect(worldId);
      });
    } catch (err) {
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
      store.home = snap.home ?? { rooms: {}, styles: {} };
      store.quests = snap.quests ?? {};
      store.regions = snap.regions ?? ['garden', 'home', 'forest'];
      store.discoveries = snap.discoveries ?? [];
      store.unlocks = (snap as { unlocks?: string[] }).unlocks ?? [];
      store.connected = true;
      store.players.clear();
      for (const o of msg.others ?? []) {
        store.players.set(o.sessionId, {
          sessionId: o.sessionId, userId: '', name: o.name, appearanceJson: '{}',
          x: 500, y: 520, facing: 1, anim: 'idle', region: o.region,
        });
      }
      bus.emit(EV.SNAPSHOT, msg);
      bus.emit(EV.INV, { inventory: store.inventory });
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
    });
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
