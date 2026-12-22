/** Tiny typed event bus shared between Phaser scenes and the React UI. */
type Handler = (payload: any) => void;

export class EventBus {
  private map = new Map<string, Set<Handler>>();

  on(event: string, fn: Handler): () => void {
    let set = this.map.get(event);
    if (!set) {
      set = new Set<Handler>();
      this.map.set(event, set);
    }
    set.add(fn);
    return () => set!.delete(fn);
  }

  emit(event: string, payload?: unknown): void {
    const set = this.map.get(event);
    if (set) for (const fn of [...set]) fn(payload);
  }
}

export const bus = new EventBus();

/** Events used across the app (kept here for discoverability). */
export const EV = {
  // UI -> Phaser
  START_GAME: 'ui:start_game', // { region }
  TRAVEL: 'ui:travel', // { region }
  DECORATE_MODE: 'ui:decorate_mode', // { active, item? }
  PHOTO_TAKE: 'ui:photo_take',
  INTERACT_CHOICE: 'ui:interact_choice', // { kind }
  // Phaser -> UI
  NEARBY_CHANGED: 'ph:nearby', // { kind, id, label } | null
  NPC_DIALOG: 'ph:npc_dialog', // { npcId, name, role, lines, hasQuest }
  SPOT_NEAR: 'ph:spot_near', // { id, kind, label }
  GAME_READY: 'ph:game_ready',
  // Server -> UI (relayed by net client)
  SNAPSHOT: 'net:snapshot',
  INV: 'net:inv',
  HOME: 'net:home',
  QUESTS: 'net:quests',
  REGIONS: 'net:regions',
  DISCOVERIES: 'net:discoveries',
  TOAST: 'net:toast',
  QUEST_DONE: 'net:quest_done',
  QUEST_STARTED: 'net:quest_started',
  UNLOCKS: 'net:unlocks',
  MOMENT: 'net:moment',
  GIFT: 'net:gift',
  CHEST: 'net:chest',
  NODE: 'net:node',
  PLAYERS: 'net:players',
  PERSONAL: 'net:personal',
  FLAGS: 'net:flags',
  BRIDGE: 'net:bridge',
  CONNECT_STATE: 'net:connect_state', // { state: 'connecting'|'connected'|'reconnecting'|'error', detail? }
  FATAL: 'net:fatal',
  SAVE_OK: 'net:save_ok',
} as const;
