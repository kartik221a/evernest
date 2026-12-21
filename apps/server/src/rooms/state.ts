import { Schema, MapSchema, type } from '@colyseus/schema';

export class PlayerState extends Schema {
  userId = '';
  name = '';
  appearanceJson = '{}';
  x = 500;
  y = 520;
  facing: 1 | -1 = 1;
  anim = 'idle';
  region = 'garden';
  activity = '';

  constructor(init?: Partial<PlayerState>) {
    super();
    Object.assign(this, init);
  }
}

export class RoomState extends Schema {
  players = new MapSchema<PlayerState>();
  worldName = '';
  serverTime = 0;
}

export type PlayersMap = MapSchema<PlayerState>;

export interface SessionMeta {
  userId: string;
  token: string;
  name: string;
  worldId: string;
}
