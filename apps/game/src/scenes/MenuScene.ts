import Phaser from 'phaser';
import { bus } from '../net/bus.js';

/** Animated main-menu backdrop (UI buttons are a React overlay). */
export class MenuScene extends Phaser.Scene {
  private petalEmitter?: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor() {
    super({ key: 'menu' });
  }

  create(): void {
    const W = this.scale.width;
    const H = this.scale.height;

    if (this.textures.exists('bg_menu')) {
      // illustrated backdrop with a soft sky gradient behind it
      const sky = this.add.graphics();
      sky.fillGradientStyle(0xaee3ff, 0xaee3ff, 0xfdeef0, 0xfdeef0, 1);
      sky.fillRect(0, 0, W, H);
      const tex = this.textures.get('bg_menu').getSourceImage() as HTMLImageElement;
      const scale = Math.max(W / tex.width, H / tex.height);
      this.add
        .image(W / 2, H / 2, 'bg_menu')
        .setOrigin(0.5, 0.5)
        .setScale(scale)
        .setAlpha(0.94);
      this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.08);
    } else {
      const sky = this.add.graphics();
      sky.fillGradientStyle(0xaee3ff, 0xaee3ff, 0xfdeef0, 0xfdeef0, 1);
      sky.fillRect(0, 0, W, H);
    }

    // sun
    const glow = this.add.image(W * 0.78, H * 0.2, 'glow').setScale(4).setAlpha(0.55).setTint(0xfff3c4);
    this.tweens.add({ targets: glow, alpha: 0.35, yoyo: true, repeat: -1, duration: 2600 });
    this.add.circle(W * 0.78, H * 0.2, 44, 0xfff3c4, 0.95);

    // clouds
    for (let i = 0; i < 6; i++) {
      const c = this.add
        .image(Math.random() * W, H * (0.08 + Math.random() * 0.3), 'cloud')
        .setAlpha(0.6)
        .setScale(0.7 + Math.random() * 1.1);
      this.tweens.add({
        targets: c,
        x: c.x + 60,
        duration: 12000 + Math.random() * 8000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // rolling hills
    const hills = this.add.graphics();
    hills.fillStyle(0xbfe3c0, 1);
    hills.fillEllipse(W * 0.25, H * 1.02, W * 0.8, H * 0.5);
    hills.fillStyle(0x9fd8a8, 1);
    hills.fillEllipse(W * 0.75, H * 1.05, W * 0.9, H * 0.55);
    hills.fillStyle(0x8fd89b, 1);
    hills.fillEllipse(W * 0.45, H * 1.1, W * 1.1, H * 0.5);

    // little cottage silhouette
    const cottage = this.add.graphics();
    cottage.fillStyle(0x8a5a33, 1);
    cottage.fillRect(W * 0.72, H * 0.62, 120, 90);
    cottage.fillStyle(0xc0625e, 1);
    cottage.fillTriangle(W * 0.72 - 16, H * 0.62, W * 0.72 + 60, H * 0.5, W * 0.72 + 136, H * 0.62);
    cottage.fillStyle(0xf6e7d7, 1);
    cottage.fillRect(W * 0.72 + 45, H * 0.66, 30, 30);
    cottage.fillStyle(0x6e4426, 1);
    cottage.fillRect(W * 0.72 + 12, H * 0.68, 22, 84);

    // two little characters
    const charA = this.add.circle(W * 0.45, H * 0.74, 16, 0xf2a6b8);
    const charB = this.add.circle(W * 0.52, H * 0.75, 14, 0x9fc8e8);
    this.tweens.add({ targets: [charA, charB], y: '-=8', duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: charA, x: '+=14', duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: charB, x: '-=12', duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // title
    this.add
      .text(W / 2, H * 0.24, 'Evernest', {
        fontFamily: 'Nunito, Quicksand, sans-serif',
        fontSize: '84px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#c0625e',
        strokeThickness: 8,
        shadow: { offsetX: 0, offsetY: 6, color: 'rgba(192,98,94,0.35)', fill: true },
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, H * 0.24 + 62, 'a little world, made for two', {
        fontFamily: 'Nunito, sans-serif',
        fontSize: '22px',
        color: '#8a5a6a',
      })
      .setOrigin(0.5);

    // drifting petals
    this.petalEmitter = this.add.particles(0, 0, 'petal', {
      x: { min: 0, max: W },
      y: -20,
      lifespan: 9000,
      speedY: { min: 24, max: 48 },
      speedX: { min: -20, max: 6 },
      scale: { min: 0.5, max: 1.2 },
      alpha: { start: 0.9, end: 0.2 },
      tint: [0xf78fb3, 0xffd98a, 0xf2a6b8],
      quantity: 1,
      frequency: 420,
    });

    this.scale.on('resize', this.handleResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.handleResize, this);
      this.petalEmitter?.destroy();
    });

    bus.emit('menu:ready');
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    this.cameras.main.setSize(gameSize.width, gameSize.height);
  }
}
