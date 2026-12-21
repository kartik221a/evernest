import Phaser from 'phaser';
import { RESOURCE_MAP } from '@evernest/shared';

/** Visuals for harvest nodes, keyed by the item they give. */
export class ResourceNodeView extends Phaser.GameObjects.Container {
  ready = true;
  private sway = Math.random() * 3000;
  private readyVisual: Phaser.GameObjects.Graphics[] = [];
  private prompt: Phaser.GameObjects.Text;
  readonly itemId: string;

  constructor(scene: Phaser.Scene, x: number, groundY: number, itemId: string) {
    super(scene, x, groundY);
    this.itemId = itemId;
    const g = scene.add.graphics();
    const col = RESOURCE_MAP[itemId]?.color ?? 0x8a5a33;

    switch (itemId) {
      case 'wood': {
        // small tree
        g.fillStyle(0x6e4426, 1);
        g.fillRoundedRect(-7, -64, 14, 64, 6);
        g.fillStyle(0x6fbf73, 1);
        g.fillCircle(0, -84, 30);
        g.fillCircle(-20, -66, 22);
        g.fillCircle(20, -66, 22);
        g.fillStyle(0x9fe0a8, 1);
        g.fillCircle(-8, -92, 16);
        this.readyVisual.push(g);
        break;
      }
      case 'blossom': {
        g.fillStyle(0x7cc47f, 1);
        g.fillEllipse(0, -14, 46, 30);
        for (let i = 0; i < 6; i++) {
          const px = -18 + (i % 3) * 18;
          const py = -22 - Math.floor(i / 3) * 10;
          g.fillStyle(0xf78fb3, 1);
          g.fillCircle(px, py, 5.5);
          g.fillStyle(0xffd98a, 1);
          g.fillCircle(px, py, 2);
        }
        this.readyVisual.push(g);
        break;
      }
      case 'herb': {
        g.fillStyle(0x7cc47f, 1);
        for (let i = 0; i < 5; i++) {
          g.fillEllipse(-14 + i * 7, -12 - (i % 2) * 6, 6, 20 - (i % 2) * 6);
        }
        g.fillStyle(0x9fe0a8, 1);
        g.fillEllipse(0, -16, 6, 22);
        this.readyVisual.push(g);
        break;
      }
      case 'stone': {
        g.fillStyle(0x9aa0a6, 1);
        g.fillCircle(-10, -8, 12);
        g.fillCircle(10, -6, 9);
        g.fillCircle(0, -14, 10);
        g.fillStyle(0xb9bec4, 1);
        g.fillCircle(-8, -12, 5);
        this.readyVisual.push(g);
        break;
      }
      case 'glowcap': {
        const glow = scene.add.image(0, -18, 'glow').setScale(1.1).setAlpha(0.5).setTint(0x9b7bff);
        this.add(glow);
        this.readyVisual.push(g);
        g.fillStyle(0xf6e7d7, 1);
        g.fillRoundedRect(-5, -22, 10, 22, 4);
        g.fillStyle(0x9b7bff, 1);
        g.fillEllipse(0, -26, 34, 20);
        g.fillStyle(0xc9b6ff, 1);
        g.fillCircle(-6, -30, 4);
        break;
      }
      case 'crystal':
      case 'icecrystal': {
        const c2 = itemId === 'crystal' ? 0x7fd6ff : 0xbfeaff;
        const glow = scene.add.image(0, -16, 'glow').setScale(1).setAlpha(0.45).setTint(c2);
        this.add(glow);
        this.readyVisual.push(g);
        g.fillStyle(c2, 1);
        g.fillTriangle(-10, 0, -2, -34, 4, 0);
        g.fillTriangle(0, 0, 10, -22, 16, 0);
        g.fillStyle(0xffffff, 0.4);
        g.fillTriangle(-2, -30, 0, -12, -8, -8);
        break;
      }
      case 'shell': {
        g.fillStyle(0xf3d9c6, 1);
        g.fillCircle(0, -6, 9);
        g.fillStyle(0xe8b8a0, 1);
        g.fillCircle(0, -6, 5);
        g.fillStyle(0xf3d9c6, 1);
        g.fillCircle(0, -6, 2.5);
        this.readyVisual.push(g);
        break;
      }
      case 'driftwood': {
        g.fillStyle(0xb08a6a, 1);
        g.fillRoundedRect(-26, -10, 52, 10, 5);
        g.fillRoundedRect(6, -20, 18, 10, 5);
        g.fillStyle(0x94704f, 1);
        g.fillRoundedRect(-26, -4, 52, 4, 2);
        this.readyVisual.push(g);
        break;
      }
      case 'fish': {
        // fishing spot: wooden pier post + ripples
        g.fillStyle(0x8a5a33, 1);
        g.fillRect(-5, -34, 10, 34);
        g.fillStyle(0xa5713f, 1);
        g.fillRoundedRect(-18, -38, 36, 8, 3);
        this.readyVisual.push(g);
        break;
      }
      case 'snowbell': {
        g.fillStyle(0x7cc47f, 1);
        g.fillRoundedRect(-2, -18, 4, 18, 2);
        g.fillStyle(0xcfe8ff, 1);
        for (let i = 0; i < 5; i++) {
          const a = (Math.PI * 2 * i) / 5;
          g.fillCircle(Math.cos(a) * 5, -22 + Math.sin(a) * 5, 3.5);
        }
        g.fillStyle(0xffd98a, 1);
        g.fillCircle(0, -22, 2.4);
        this.readyVisual.push(g);
        break;
      }
      case 'moonfeather': {
        const glow = scene.add.image(0, -14, 'glow').setScale(1.2).setAlpha(0.5).setTint(0xe8e3ff);
        this.add(glow);
        this.readyVisual.push(g);
        g.fillStyle(0xe8e3ff, 1);
        g.fillEllipse(0, -14, 12, 30);
        g.fillStyle(0xbfb4ff, 0.8);
        g.fillEllipse(0, -14, 5, 26);
        break;
      }
      default: {
        g.fillStyle(col, 1);
        g.fillCircle(0, -10, 12);
        this.readyVisual.push(g);
      }
    }
    for (const vg of this.readyVisual) this.add(vg);

    // depleted stub (hidden while ready)
    this.prompt = scene.add
      .text(0, -78, '', { fontFamily: 'Nunito, sans-serif', fontSize: '12px', color: '#fff8ec', backgroundColor: 'rgba(45,36,54,0.65)', padding: { x: 5, y: 2 } })
      .setOrigin(0.5, 1)
      .setAlpha(0);
    this.add(this.prompt);
    scene.add.existing(this);
    this.setDepth(9);
  }

  setReady(ready: boolean): void {
    this.ready = ready;
    for (const g of this.readyVisual) g.setAlpha(ready ? 1 : 0.25);
    if (!ready) this.showPrompt(null);
  }

  showPrompt(label: string | null): void {
    this.prompt.setText(label ? `[E] ${label}` : '');
    this.prompt.setAlpha(label ? 1 : 0);
  }

  popHarvest(): void {
    const item = RESOURCE_MAP[this.itemId];
    for (let i = 0; i < 8; i++) {
      const p = this.scene.add
        .image(this.x + Phaser.Math.Between(-10, 10), this.y - 30, 'dot')
        .setScale(0.5)
        .setTint(item?.color ?? 0xffffff);
      this.scene.tweens.add({
        targets: p,
        x: p.x + Phaser.Math.Between(-34, 34),
        y: p.y + Phaser.Math.Between(4, 24),
        alpha: 0,
        duration: 600,
        onComplete: () => p.destroy(),
      });
    }
    const float = this.scene.add
      .text(this.x, this.y - 60, `+1 ${item?.name ?? this.itemId}`, { fontSize: '13px', color: '#fff8ec', fontFamily: 'Nunito, sans-serif' })
      .setOrigin(0.5);
    this.scene.tweens.add({ targets: float, y: float.y - 26, alpha: 0, duration: 900, onComplete: () => float.destroy() });
    for (const g of this.readyVisual) {
      this.scene.tweens.add({ targets: g, scaleY: 0.85, yoyo: true, duration: 120 });
    }
  }

  update(_time: number, delta: number): void {
    this.sway += delta;
    for (const g of this.readyVisual) g.rotation = Math.sin(this.sway * 0.002) * 0.03;
  }

  get promptText(): Phaser.GameObjects.Text {
    return this.prompt;
  }
}
