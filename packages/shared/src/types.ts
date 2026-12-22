// Evernest shared types — used by both the game client and the authoritative server.

export type RegionId = 'garden' | 'home' | 'forest' | 'valley' | 'seaside' | 'snow';

export type ResourceCategory = 'material' | 'flower' | 'food' | 'rare';

export interface ResourceDef {
  id: string;
  name: string;
  category: ResourceCategory;
  color: number;
  desc: string;
}

export type FurnitureCategory =
  | 'seating'
  | 'table'
  | 'deco'
  | 'lighting'
  | 'rug'
  | 'plant'
  | 'appliance'
  | 'tool';

export interface FurnitureDef {
  id: string;
  name: string;
  category: FurnitureCategory;
  desc: string;
  /** Procedural draw recipe consumed by the client renderer. */
  draw: FurnitureDraw;
}

export interface FurnitureDraw {
  shape: string;
  w: number;
  h: number;
  colors: [number, number, number?];
  accent?: number;
}

export interface RecipeDef {
  id: string;
  result: string;
  count?: number;
  cost: Record<string, number>;
  desc: string;
  unlockedBy?: string;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  color: number;
  hair: number;
  region: RegionId;
  lines: string[];
  x: number;
}

export interface QuestStep {
  desc: string;
  /** Resource goals: itemId -> qty. */
  gather?: Record<string, number>;
  craft?: string;
  place?: string;
  interact?: string;
  visit?: RegionId;
  withPartner?: boolean;
}

export interface QuestDef {
  id: string;
  title: string;
  chapter?: number;
  npc: string;
  region: RegionId;
  summary: string;
  steps: QuestStep[];
  rewardItems?: string[];
  rewardUnlocks?: string[];
  rewardRegions?: RegionId[];
}

export interface PlayerAppearance {
  hair: string;
  hairColor: number;
  skin: number;
  eyeColor: number;
  outfitColor: number;
  outfitStyle: 'dress' | 'pants';
  accentColor: number;
  accessory: 'none' | 'flower' | 'glasses' | 'ribbon' | 'beanie';
}

export interface RoomStyle {
  wallpaper: string;
  floor: string;
}

export interface PlacedFurniture {
  uid: string;
  itemId: string;
  room: string;
  x: number;
  y: number;
  flip: boolean;
}

export interface HomeLayout {
  rooms: Record<string, PlacedFurniture[]>;
  styles: Record<string, RoomStyle>;
}

export interface WorldFlags {
  /** Forest bridge puzzle: true once both levers have been thrown. */
  bridgeOpen?: boolean;
  /** Hidden clearing treasure chest looted. */
  chestTaken?: boolean;
  /** Blossoms planted in the co-op garden bed (blooms at 2). */
  gardenPlants?: number;
}

export interface WorldSnapshot {
  inventory: Record<string, number>;
  /** Per-player inventories keyed by Supabase user id. */
  personal: Record<string, Record<string, number>>;
  home: HomeLayout;
  quests: Record<string, QuestProgressData>;
  regions: RegionId[];
  discoveries: string[];
  memories: MemoryEntry[];
  flags: WorldFlags;
  updatedAt: number;
}

export interface QuestProgressData {
  started: boolean;
  step: number;
  counts: Record<string, number>;
  done: boolean;
}

export interface MemoryEntry {
  id: string;
  kind: 'note' | 'photo';
  title: string;
  body: string;
  photo?: string;
  authorName: string;
  createdAt: number;
}

export interface PlayerInfo {
  id: string;
  name: string;
  appearance: PlayerAppearance;
}

export interface HarvestNodeDef {
  id: string;
  region: RegionId;
  item: string;
  respawnSec: number;
  x: number;
}

// ---- Colyseus message payloads ----

export interface MoveMsg {
  x: number;
  y: number;
  facing: 1 | -1;
  anim: 'idle' | 'walk' | 'run' | 'jump' | 'sit' | 'sleep' | 'wave' | 'hug' | 'handhold';
}

export interface ActionMsg {
  type:
    | 'harvest'
    | 'craft'
    | 'furniture'
    | 'questTalk'
    | 'questAdvance'
    | 'gift'
    | 'interact'
    | 'memory'
    | 'discovery'
    | 'styleRoom';
  payload: Record<string, unknown>;
}

export interface ServerEvent {
  ev: string;
  [key: string]: unknown;
}

export const ROOM_NAME = 'world';
