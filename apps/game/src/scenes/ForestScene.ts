import Phaser from 'phaser';
import { BaseRegionScene, type RegionConfig } from './BaseRegionScene.js';
import { bus, EV } from '../net/bus.js';
import { store } from '../net/gameClient.js';
import { audio } from '../audio/engine.js';

/**
 * Whispering Forest — now with a cooperative bridge puzzle.
 * Two old levers stand on either side of the woods; throw both (one each, or
 * wish alone) to lower the wooden bridge over the stream and reach the hidden
 * clearing with its treasure chest.
 */

const GAP_X = 950; // stream center
const GAP_W = 120;

const cfg: RegionConfig = {
  id: 'forest',
  width: 1420,
  groundY: 540,
  platforms: [{ x: 380, y: 400, w: 160 }, { x: 640, y: 330, w: 150 }, { x: 880, y: 390, w: 140 }, { x: 1160, y: 380, w: 150 }],
  spots: [
    { id: 'leverL', kind: 'lever_left', x: 210, label: 'Pull the old lever' },
    { id: 'leverR', kind: 'lever_right', x: 700, label: 'Pull the other lever' },
    { id: 'forestChest', kind: 'forest_chest', x: 1140, label: 'Open the old chest' },
  ],
  doors: [{ to: 'valley', x: 1380, label: 'To Mushroom Valley' }, { to: 'garden', x: 60, label: 'Back to Our Garden' }],
};

export class ForestScene extends BaseRegionScene {
  private bridge: Phaser.GameObjects.Container | null = null;
  private bridgeWall: Phaser.GameObjects.GameObject | null = null;
  private bridgeUnsubs: (() => void)[] = [];

  constructor() {
    super(cfg);
  }

  create(): void {
    super.create();
    this.buildStream();
    const wall = this.add.rectangle(GAP_X, this.cfg.groundY - 50, 16, 220);
    this.groundBodies.add(wall as unknown as Phaser.GameObjects.GameObject, true);
    this.bridgeWall = wall;
    if (store.flags.bridgeOpen) {
      this.settleBridge(true);
    } else {
      this.drawBridge(false);
      this.bridgeUnsubs.push(
        bus.on(EV.BRIDGE, () => this.settleBridge(false)),
        bus.on(EV.FLAGS, () => {
          if (store.flags.bridgeOpen && this.bridgeWall) {
            this.bridgeWall.destroy();
            this.bridgeWall = null;
          }
        }),
      );
    }
  }

  /** The stream gap in the ground band. */
  private buildStream(): void {
    const groundY = this.cfg.groundY;
    const g = this.add.graphics().setDepth(1);
    // water
    g.fillStyle(0x7fc8e8, 1);
    g.fillRect(GAP_X - GAP_W / 2, groundY + 2, GAP_W, 90);
    g.fillStyle(0xa8dcf0, 1);
    for (let i = 0; i < 4; i++) {
      g.fillRect(GAP_X - GAP_W / 2 + 8 + i * 26, groundY + 10 + (i % 2) * 10, 18, 4);
    }
    // banks
    g.fillStyle(0x4a7a3f, 1);
    g.fillRect(GAP_X - GAP_W / 2 - 6, groundY - 4, 6, 14);
    g.fillRect(GAP_X + GAP_W / 2, groundY - 4, 6, 14);
  }

  /** Draw the bridge in its current state. */
  private drawBridge(down: boolean): void {
    const groundY = this.cfg.groundY;
    this.bridge?.destroy();
    const c = this.add.container(GAP_X, groundY);
    const g = this.add.graphics();
    const planks = 7;
    if (down) {
      for (let i = 0; i < planks; i++) {
        const px = -GAP_W / 2 + 4 + (i * (GAP_W - 8)) / planks;
        g.fillStyle(0x8a5a33, 1);
        g.fillRoundedRect(px, -6, 15, 12, 3);
        g.fillStyle(0xa5713f, 1);
        g.fillRect(px, -6, 15, 3);
      }
      // rope rails
      g.lineStyle(2, 0x6e4426, 0.9);
      g.lineBetween(-GAP_W / 2, -18, GAP_W / 2, -18);
      for (let i = 0; i <= planks; i += 2) {
        const px = -GAP_W / 2 + (i * GAP_W) / planks;
        g.lineBetween(px, -18, px, -6);
      }
    } else {
      // raised: a stack of planks leaning upright at the near bank
      for (let i = 0; i < 4; i++) {
        g.fillStyle(0x8a5a33, 1);
        g.fillRoundedRect(-GAP_W / 2 - 14 - i * 4, -70 + i * 16, 12, 66, 4);
        g.fillStyle(0xa5713f, 1);
        g.fillRect(-GAP_W / 2 - 14 - i * 4, -70 + i * 16, 12, 6);
      }
    }
    c.add(g);
    c.setDepth(3);
    this.bridge = c;
  }

  /** Animate the bridge lowering (or snap down when already open on load). */
  private settleBridge(instant: boolean): void {
    this.bridgeWall?.destroy();
    this.bridgeWall = null;
    if (instant) {
      this.drawBridge(true);
      return;
    }
    this.drawBridge(false);
    if (this.bridge) {
      this.tweens.add({
        targets: this.bridge,
        angle: 86,
        duration: 10,
        onComplete: () => {
          this.drawBridge(true);
          audio.sfx('door');
          const fx = this.add.image(GAP_X, this.cfg.groundY - 20, 'glow').setScale(2).setAlpha(0.6).setTint(0xffd98a);
          this.tweens.add({ targets: fx, scale: 3.4, alpha: 0, duration: 1000, onComplete: () => fx.destroy() });
        },
      });
    }
  }

  protected override cleanup(): void {
    super.cleanup();
    for (const u of this.bridgeUnsubs) u();
    this.bridgeUnsubs = [];
  }
}
