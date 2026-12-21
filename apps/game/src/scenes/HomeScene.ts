import Phaser from 'phaser';
import { FURNITURE_MAP, HOME_ROOMS, type RegionId, type PlacedFurniture } from '@evernest/shared';
import { bus, EV } from '../net/bus.js';
import { store, gameClient } from '../net/gameClient.js';
import { audio } from '../audio/engine.js';
import { drawFurniture, styleColor } from '../art/furnitureDraw.js';
import { CharacterAvatar, type AnimName } from '../art/character.js';
import { BaseRegionScene, type RegionConfig } from './BaseRegionScene.js';

interface RoomZone {
  id: string;
  name: string;
  x0: number;
  x1: number;
}

const ROOMS: RoomZone[] = [
  { id: 'living', name: 'Living Room', x0: 30, x1: 470 },
  { id: 'kitchen', name: 'Kitchen', x0: 470, x1: 880 },
  { id: 'bedroom', name: 'Bedroom', x0: 880, x1: 1290 },
  { id: 'balcony', name: 'Balcony', x0: 1290, x1: 1560 },
];

const cfg: RegionConfig = {
  id: 'home',
  width: 1600,
  groundY: 560,
  interior: true,
  doors: [{ to: 'garden', x: 60, label: 'Step into the Garden' }],
};

interface FurnitureSprite {
  placed: PlacedFurniture;
  container: Phaser.GameObjects.Container;
  ghost: boolean;
}

export class HomeScene extends BaseRegionScene {
  private roomLabels: Phaser.GameObjects.Text[] = [];
  private roomDecos: Phaser.GameObjects.Graphics[] = [];
  private furnitureSprites = new Map<string, FurnitureSprite>();
  private decorateMode: 'off' | 'place' | 'move' | 'remove' = 'off';
  private activeItem: string | null = null;
  private heldSprite: FurnitureSprite | null = null;
  private ghost: Phaser.GameObjects.Container | null = null;
  private homeUnsub: (() => void) | null = null;
  private decoUnsubs: (() => void)[] = [];

  constructor() {
    super(cfg);
  }

  protected override buildInteriorShell(): void {
    const { width: W, groundY } = this.cfg;
    const g = this.add.graphics();
    const wallTop = groundY - 320;
    // exterior night sky behind balcony
    g.fillStyle(0x2c3a5f, 1);
    g.fillRect(0, wallTop, W, 320);
    for (let i = 0; i < 30; i++) {
      const s = this.add.image(Math.random() * W, wallTop + Math.random() * 200, 'star').setAlpha(0.5 + Math.random() * 0.4).setScale(0.5);
      this.roomDecos.push();
      void s;
    }

    for (const room of ROOMS) {
      const style = store.home.styles?.[room.id];
      const wallColor = room.id === 'balcony' ? 0x3c4a72 : styleColor(style?.wallpaper || '');
      const floorColor = room.id === 'balcony' ? 0x8a9ab8 : styleColor(style?.floor || '');
      // wall
      g.fillStyle(wallColor, room.id === 'balcony' ? 0 : 1);
      g.fillRect(room.x0, wallTop, room.x1 - room.x0, groundY - wallTop);
      if (room.id === 'balcony') {
        // sky + moon
        g.fillStyle(0x3c4a72, 1);
        g.fillRect(room.x0, wallTop, room.x1 - room.x0, groundY - wallTop);
        g.fillStyle(0xfdf6d8, 1);
        g.fillCircle((room.x0 + room.x1) / 2, wallTop + 70, 26);
        // railing
        g.fillStyle(0x6e6259, 1);
        g.fillRect(room.x0, wallTop + 130, room.x1 - room.x0, 6);
        for (let x = room.x0 + 10; x < room.x1; x += 30) g.fillRect(x, wallTop + 136, 5, 50);
      }
      // floor
      g.fillStyle(floorColor, 1);
      g.fillRect(room.x0, groundY, room.x1 - room.x0, 40);
      // divider
      g.fillStyle(0x5a4a42, 1);
      g.fillRect(room.x1 - 4, wallTop, 8, groundY - wallTop);
      // windows for indoor rooms
      if (room.id !== 'balcony') {
        const wx = (room.x0 + room.x1) / 2 - 45;
        g.fillStyle(0x9fc8e8, 1);
        g.fillRoundedRect(wx, wallTop + 60, 90, 70, 8);
        g.fillStyle(0x6e6259, 1);
        g.fillRect(wx - 4, wallTop + 56, 98, 6);
        g.fillRect(wx - 4, wallTop + 56, 6, 80);
        g.fillRect(wx + 88, wallTop + 56, 6, 80);
        g.fillRect(wx + 42, wallTop + 56, 6, 80);
        g.fillRect(wx - 4, wallTop + 90, 98, 5);
        // night view star
        g.fillStyle(0xffffff, 0.9);
        g.fillCircle(wx + 70, wallTop + 74, 2.4);
        g.fillCircle(wx + 20, wallTop + 112, 1.8);
      }
      // label
      const label = this.add
        .text((room.x0 + room.x1) / 2, wallTop + 16, room.name, {
          fontFamily: 'Nunito, sans-serif', fontSize: '14px', color: room.id === 'balcony' ? '#cfe0ff' : 'rgba(60,45,40,0.85)',
        })
        .setOrigin(0.5);
      this.roomLabels.push(label);
      void floorColor;
    }
    this.renderAllFurniture();
  }

  protected override buildGround(): void {
    // interior floor handled by shell; only physics ground here
    const { width: W, groundY } = this.cfg;
    this.groundBodies.add(this.add.rectangle(W / 2, groundY + 40, W, 120) as unknown as Phaser.GameObjects.GameObject, true);
    const g = this.add.graphics();
    g.fillStyle(0x8a5a3f, 1);
    g.fillRect(0, groundY + 34, W, 60);
  }

  // ------------------------------------------------------------- furniture
  private renderAllFurniture(): void {
    for (const [, f] of this.furnitureSprites) f.container.destroy();
    this.furnitureSprites.clear();
    for (const room of ROOMS) {
      const list = store.home.rooms?.[room.id] ?? [];
      for (const placed of list) this.addFurnitureSprite(placed, false);
    }
  }

  private addFurnitureSprite(placed: PlacedFurniture, ghost: boolean): FurnitureSprite | null {
    const def = FURNITURE_MAP[placed.itemId];
    if (!def) return null;
    const container = this.add.container(placed.x, placed.y);
    const g = this.add.graphics();
    drawFurniture(g, def, ghost ? 0.55 : 1);
    container.add(g);
    if (def.category === 'lighting') {
      const glow = this.add.image(0, -def.draw.h * 0.6, 'glow').setScale(1.4).setAlpha(0.35).setTint(0xffd98a);
      container.addAt(glow, 0);
    }
    container.setDepth(12);
    const sprite: FurnitureSprite = { placed, container, ghost };
    if (!ghost) this.furnitureSprites.set(placed.uid, sprite);
    return sprite;
  }

  private refreshFurniture(): void {
    this.renderAllFurniture();
    this.heldSprite = null;
    this.clearGhost();
  }

  private clearGhost(): void {
    this.ghost?.destroy();
    this.ghost = null;
  }

  private roomAt(x: number): RoomZone | null {
    return ROOMS.find((r) => x >= r.x0 && x <= r.x1) ?? null;
  }

  private startPlace(item: string): void {
    this.decorateMode = 'place';
    this.activeItem = item;
    this.clearGhost();
    const def = FURNITURE_MAP[item];
    if (!def) return;
    const container = this.add.container(500, this.cfg.groundY);
    const g = this.add.graphics();
    drawFurniture(g, def, 0.5);
    container.add(g);
    container.setDepth(300);
    this.ghost = container;
    bus.emit(EV.TOAST, { kind: 'info', text: 'Click inside a room to place it. ESC to cancel.' });
  }

  private startMove(): void {
    this.decorateMode = 'move';
    bus.emit(EV.TOAST, { kind: 'info', text: 'Click a piece of furniture to pick it up, click again to drop it. ESC to cancel.' });
  }

  private startRemove(): void {
    this.decorateMode = 'remove';
    bus.emit(EV.TOAST, { kind: 'info', text: 'Click furniture to put it back in storage. ESC to cancel.' });
  }

  private stopDecorating(): void {
    this.decorateMode = 'off';
    this.activeItem = null;
    this.clearGhost();
    if (this.heldSprite) {
      // drop back where it was (no-op move to refresh)
      this.heldSprite = null;
    }
    bus.emit(EV.DECORATE_MODE, { active: false });
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const worldX = pointer.worldX;
    const worldY = pointer.worldY;
    if (this.decorateMode === 'place' && this.activeItem) {
      const room = this.roomAt(worldX);
      if (!room) {
        bus.emit(EV.TOAST, { kind: 'error', text: 'Place it inside a room.' });
        return;
      }
      const count = (store.home.rooms?.[room.id] ?? []).length;
      if (count >= 14) {
        bus.emit(EV.TOAST, { kind: 'error', text: `${room.name} is full and cozy already.` });
        return;
      }
      gameClient.sendAction('furniture', {
        op: 'place',
        itemId: this.activeItem,
        room: room.id,
        x: Math.round(Phaser.Math.Clamp(worldX, room.x0 + 30, room.x1 - 30)),
        y: Math.round(this.cfg.groundY),
        flip: false,
      });
      audio.sfx('pop');
      return;
    }
    if (this.decorateMode === 'move') {
      const hit = this.furnitureAt(worldX, worldY);
      if (hit) {
        if (this.heldSprite === hit) {
          const room = this.roomAt(worldX) ?? this.roomAt(hit.placed.x);
          if (!room) return;
          gameClient.sendAction('furniture', {
            op: 'move',
            uid: hit.placed.uid,
            x: Math.round(Phaser.Math.Clamp(worldX, room.x0 + 30, room.x1 - 30)),
            y: Math.round(this.cfg.groundY),
            room: room.id,
            flip: hit.placed.flip,
          });
          audio.sfx('pop');
          this.heldSprite = null;
        } else {
          this.heldSprite = hit;
          bus.emit(EV.TOAST, { kind: 'info', text: 'Carrying it — click to put it down somewhere else.' });
        }
        return;
      }
    }
    if (this.decorateMode === 'remove') {
      const hit = this.furnitureAt(worldX, worldY);
      if (hit) {
        gameClient.sendAction('furniture', { op: 'remove', uid: hit.placed.uid });
        audio.sfx('ui');
        return;
      }
    }
  }

  private furnitureAt(x: number, y: number): FurnitureSprite | null {
    for (const [, sprite] of this.furnitureSprites) {
      const def = FURNITURE_MAP[sprite.placed.itemId];
      if (!def) continue;
      const dx = Math.abs(x - sprite.container.x);
      const dy = y > sprite.container.y - def.draw.h - 20 && y < sprite.container.y + 20;
      if (dx < def.draw.w / 2 + 12 && dy) return sprite;
    }
    return null;
  }

  // ------------------------------------------------------------- wiring
  protected override wireNetwork(): void {
    super.wireNetwork();
    this.homeUnsub = bus.on(EV.HOME, () => this.refreshFurniture());
    this.decoUnsubs = [
      bus.on(EV.DECORATE_MODE, (msg: { active: boolean; mode?: 'place' | 'move' | 'remove'; item?: string }) => {
        if (!msg.active) {
          this.stopDecorating();
          return;
        }
        if (msg.mode === 'move') this.startMove();
        else if (msg.mode === 'remove') this.startRemove();
        else if (msg.item) this.startPlace(msg.item);
      }),
    ];
  }

  protected override cleanup(): void {
    super.cleanup();
    this.homeUnsub?.();
    for (const u of this.decoUnsubs) u();
  }

  create(): void {
    super.create();
    // keep the camera inside the cozy interior (no huge dark ceiling gap)
    const { width: W, groundY } = this.cfg;
    this.cameras.main.setBounds(0, groundY - 440, W, 660);
  }

  update(time: number, delta: number): void {
    super.update(time, delta);
    // ghost follows pointer
    if (this.decorateMode === 'place' && this.ghost && this.activeItem) {
      this.ghost.setPosition(this.input.activePointer.worldX, this.cfg.groundY);
    }
    if (this.decorateMode === 'move' && this.heldSprite) {
      this.heldSprite.container.setPosition(this.input.activePointer.worldX, this.cfg.groundY);
    }
    // partner sleep option in bedroom handled via moment events
    void time;
  }
}

export type { RegionId, AnimName };
export { CharacterAvatar };
