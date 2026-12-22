import { Schema, MapSchema, defineTypes } from '@colyseus/schema';

/**
 * Schema state — the fields MUST be declared with `declare` + assigned in the
 * constructor and registered via `defineTypes` below.
 *
 * Why: with @colyseus/schema 2.x, plain class-field initializers (`x = 500`)
 * create own-properties that shadow the schema accessors, and without explicit
 * type declarations the serializer sees NO fields at all. Both together meant:
 *   - the join handshake encoded to 4 empty bytes, and every client crashed
 *     with "rootType is not a constructor" while decoding it — the world never
 *     finished loading (stuck on "Entering our world…"), and
 *   - no delta patches were produced, so partner movement would freeze.
 */
export class PlayerState extends Schema {
  declare userId: string;
  declare name: string;
  declare appearanceJson: string;
  declare x: number;
  declare y: number;
  declare facing: 1 | -1;
  declare anim: string;
  declare region: string;
  declare activity: string;

  constructor(init?: Partial<PlayerState>) {
    super();
    this.userId = init?.userId ?? '';
    this.name = init?.name ?? '';
    this.appearanceJson = init?.appearanceJson ?? '{}';
    this.x = init?.x ?? 500;
    this.y = init?.y ?? 520;
    this.facing = init?.facing ?? 1;
    this.anim = init?.anim ?? 'idle';
    this.region = init?.region ?? 'garden';
    this.activity = init?.activity ?? '';
  }
}

export class RoomState extends Schema {
  declare players: MapSchema<PlayerState>;
  declare worldName: string;
  declare serverTime: number;

  constructor() {
    super();
    this.players = new MapSchema<PlayerState>();
    this.worldName = '';
    this.serverTime = 0;
  }
}

defineTypes(PlayerState, {
  userId: 'string',
  name: 'string',
  appearanceJson: 'string',
  x: 'number',
  y: 'number',
  facing: 'number',
  anim: 'string',
  region: 'string',
  activity: 'string',
});

defineTypes(RoomState, {
  players: { map: PlayerState },
  worldName: 'string',
  serverTime: 'number',
});

export type PlayersMap = MapSchema<PlayerState>;

export interface SessionMeta {
  userId: string;
  token: string;
  name: string;
  worldId: string;
}
