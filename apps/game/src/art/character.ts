import Phaser from 'phaser';
import type { PlayerAppearance } from '@evernest/shared';

export type AnimName = 'idle' | 'walk' | 'run' | 'jump' | 'sit' | 'sleep' | 'wave' | 'hug' | 'handhold';

interface Parts {
  shadow: Phaser.GameObjects.Ellipse;
  body: Phaser.GameObjects.Graphics;
  head: Phaser.GameObjects.Graphics;
  hairBack: Phaser.GameObjects.Graphics;
  hairFront: Phaser.GameObjects.Graphics;
  legL: Phaser.GameObjects.Graphics;
  legR: Phaser.GameObjects.Graphics;
  armL: Phaser.GameObjects.Graphics;
  armR: Phaser.GameObjects.Graphics;
  eyes: Phaser.GameObjects.Graphics;
  face: Phaser.GameObjects.Graphics;
  accessory: Phaser.GameObjects.Graphics;
  zzz: Phaser.GameObjects.Text | null;
}

/**
 * Procedural anime-style chibi character. All parts are drawn with Graphics and
 * animated with time-based transforms — smooth, consistent, and easily
 * replaceable with proper sprite assets later.
 */
export class CharacterAvatar extends Phaser.GameObjects.Container {
  private parts!: Parts;
  private anim: AnimName = 'idle';
  private facing: 1 | -1 = 1;
  private blinkT = 0;
  private t = Math.random() * 4000;
  private bodyW = 56;
  private bodyH = 96;
  private nameTag: Phaser.GameObjects.Text;
  private roleTag: Phaser.GameObjects.Text | null = null;
  private heldHand: string | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, appearance: Partial<PlayerAppearance>, name: string, isNpc = false, role?: string) {
    super(scene, x, y);
    const ap: PlayerAppearance = {
      hair: 'long',
      hairColor: 0x6b4a3a,
      skin: 0xffe0c4,
      eyeColor: 0x5a4632,
      outfitColor: 0xf2a6b8,
      outfitStyle: 'dress',
      accentColor: 0xffd98a,
      accessory: 'none',
      ...appearance,
    };
    this.build(ap, isNpc);
    this.nameTag = scene.add
      .text(0, -this.bodyH - 14, name, {
        fontFamily: 'Nunito, Quicksand, sans-serif',
        fontSize: '13px',
        color: '#ffffff',
        backgroundColor: 'rgba(45,36,54,0.55)',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 1);
    this.add(this.nameTag);
    if (role) {
      this.roleTag = scene.add
        .text(0, -this.bodyH + 4, role, { fontFamily: 'Nunito, sans-serif', fontSize: '10px', color: '#ffe6b0' })
        .setOrigin(0.5, 1);
      this.add(this.roleTag);
    }
    scene.add.existing(this);
  }

  private build(ap: PlayerAppearance, isNpc: boolean) {
    const s = this.scene;
    const darken = (c: number, amt = 0.25) => Phaser.Display.Color.IntegerToColor(c).darken(amt * 100).color;
    const lighten = (c: number, amt = 0.2) => Phaser.Display.Color.IntegerToColor(c).lighten(amt * 100).color;

    const shadow = s.add.ellipse(0, 0, 44, 14, 0x000000, 0.22);
    const body = s.add.graphics();
    const legL = s.add.graphics();
    const legR = s.add.graphics();
    const armL = s.add.graphics();
    const armR = s.add.graphics();
    const hairBack = s.add.graphics();
    const head = s.add.graphics();
    const hairFront = s.add.graphics();
    const eyes = s.add.graphics();
    const face = s.add.graphics();
    const accessory = s.add.graphics();

    // ---- body (outfit)
    const W = this.bodyW, H = this.bodyH;
    if (ap.outfitStyle === 'dress') {
      body.fillStyle(ap.outfitColor, 1);
      body.fillTriangle(-18, -22, 18, -22, 26, -2);
      body.fillTriangle(26, -2, -26, -2, 0, -22);
      body.fillStyle(lighten(ap.outfitColor, 0.15), 1);
      body.fillTriangle(-18, -22, 18, -22, 20, -14);
      body.fillStyle(ap.accentColor, 1);
      body.fillCircle(0, -10, 3.4);
    } else {
      body.fillStyle(ap.outfitColor, 1);
      body.fillRoundedRect(-16, -26, 32, 24, 8);
      body.fillStyle(ap.accentColor, 1);
      body.fillRect(-16, -12, 32, 3);
    }

    // ---- legs
    const legColor = ap.outfitStyle === 'dress' ? darken(ap.skin, 0.05) : darken(ap.outfitColor, 0.12);
    legL.fillStyle(legColor, 1);
    legL.fillRoundedRect(-9, -4, 8, 16, 4);
    legR.fillStyle(legColor, 1);
    legR.fillRoundedRect(1, -4, 8, 16, 4);
    // shoes
    legL.fillStyle(darken(legColor, 0.3), 1);
    legL.fillRoundedRect(-10, 9, 10, 6, 3);
    legR.fillStyle(darken(legColor, 0.3), 1);
    legR.fillRoundedRect(0, 9, 10, 6, 3);

    // ---- arms
    armL.fillStyle(ap.outfitColor, 1);
    armL.fillRoundedRect(-24, -22, 7, 16, 3.5);
    armR.fillStyle(ap.outfitColor, 1);
    armR.fillRoundedRect(17, -22, 7, 16, 3.5);

    // ---- hair back
    hairBack.fillStyle(darken(ap.hairColor, 0.1), 1);
    if (ap.hair === 'long') hairBack.fillEllipse(0, -26, 58, 62);
    else if (ap.hair === 'ponytail') {
      hairBack.fillEllipse(0, -28, 52, 50);
      hairBack.fillEllipse(24, -18, 16, 34);
    } else if (ap.hair === 'bun') {
      hairBack.fillEllipse(0, -28, 50, 46);
      hairBack.fillCircle(0, -52, 13);
    } else hairBack.fillEllipse(0, -28, 52, 48);

    // ---- head
    head.fillStyle(ap.skin, 1);
    head.fillCircle(0, -40, 22);
    // ears
    head.fillStyle(ap.skin, 1);
    head.fillCircle(-21, -38, 4.5);
    head.fillCircle(21, -38, 4.5);

    // ---- hair front (fringe)
    hairFront.fillStyle(ap.hairColor, 1);
    hairFront.fillEllipse(0, -52, 50, 30);
    hairFront.fillTriangle(-24, -50, -6, -56, -12, -38);
    hairFront.fillTriangle(24, -50, 6, -56, 12, -38);
    hairFront.fillStyle(lighten(ap.hairColor, 0.25), 0.85);
    hairFront.fillEllipse(-8, -56, 22, 8);

    // ---- face
    face.fillStyle(0xffb6a0, 0.55);
    face.fillCircle(-11, -36, 4);
    face.fillCircle(11, -36, 4);
    face.fillStyle(0xd98a7a, 1);
    face.fillRoundedRect(-3, -32, 6, 2.6, 1.3);

    // ---- eyes (animated blink)
    eyes.fillStyle(0xffffff, 1);
    eyes.fillEllipse(-9, -42, 9, 11);
    eyes.fillEllipse(9, -42, 9, 11);
    eyes.fillStyle(ap.eyeColor, 1);
    eyes.fillEllipse(-9, -41, 6, 8);
    eyes.fillEllipse(9, -41, 6, 8);
    eyes.fillStyle(0xffffff, 1);
    eyes.fillCircle(-10, -44, 1.8);
    eyes.fillCircle(8, -44, 1.8);

    // ---- accessory
    switch (ap.accessory) {
      case 'flower':
        accessory.fillStyle(0xf78fb3, 1);
        for (let i = 0; i < 5; i++) {
          const a = (Math.PI * 2 * i) / 5;
          accessory.fillCircle(16 + Math.cos(a) * 4, -58 + Math.sin(a) * 4, 3);
        }
        accessory.fillStyle(0xffd98a, 1);
        accessory.fillCircle(16, -58, 2.6);
        break;
      case 'ribbon':
        accessory.fillStyle(0xff6b8a, 1);
        accessory.fillTriangle(10, -58, 22, -62, 22, -52);
        accessory.fillTriangle(22, -52, 34, -62, 22, -58);
        break;
      case 'glasses':
        accessory.lineStyle(2, 0x4a3a52, 1);
        accessory.strokeCircle(-9, -42, 7);
        accessory.strokeCircle(9, -42, 7);
        accessory.lineBetween(-2, -42, 2, -42);
        break;
      case 'beanie':
        accessory.fillStyle(0x5a8fd8, 1);
        accessory.fillEllipse(0, -56, 48, 24);
        accessory.fillStyle(0xf6e7d7, 1);
        accessory.fillRoundedRect(-24, -62, 48, 7, 3);
        accessory.fillCircle(0, -68, 4);
        break;
      default:
        break;
    }

    if (isNpc) {
      face.fillStyle(0x000000, 0);
    }

    const zzz = isNpc ? null : null;

    this.parts = { shadow, body, head, hairBack, hairFront, legL, legR, armL, armR, eyes, face, accessory, zzz };
    this.add([shadow, legL, legR, body, armL, armR, hairBack, head, hairFront, eyes, face, accessory]);
    this.setSize(this.bodyW, this.bodyH);
    this.setDepth(10);
  }

  setAnim(anim: AnimName): void {
    if (this.anim === anim) return;
    this.anim = anim;
    if (anim !== 'sleep' && this.parts.zzz) {
      this.parts.zzz.destroy();
      this.parts.zzz = null;
    }
    if (anim === 'sleep' && !this.parts.zzz) {
      const z = this.scene.add.text(18, -70, 'z z Z', { fontSize: '12px', color: '#cfe0ff' }).setOrigin(0.5);
      this.add(z);
      this.parts.zzz = z;
    }
  }

  setFacing(f: 1 | -1): void {
    this.facing = f;
    this.scaleX = f;
  }

  setHandHold(partnerId: string | null): void {
    this.heldHand = partnerId;
    if (partnerId) this.setAnim('handhold');
    else this.setAnim('idle');
  }

  get holdingHand(): string | null {
    return this.heldHand;
  }

  /** Drives all part animation from elapsed time. */
  update(time: number, delta: number): void {
    this.t += delta;
    const t = this.t;
    const p = this.parts;
    const bob = Math.sin(t * 0.004) * 1.5;

    // reset part transforms
    p.legL.y = 0; p.legL.x = 0; p.legR.y = 0; p.legR.x = 0;
    p.armL.rotation = 0; p.armR.rotation = 0;
    p.body.y = 0; p.head.y = 0; p.hairBack.y = 0; p.hairFront.y = 0;
    p.eyes.scaleY = 1; p.body.scaleX = 1; p.body.scaleY = 1;

    switch (this.anim) {
      case 'idle':
        p.body.y = bob * 0.6;
        p.head.y = bob * 0.6;
        p.hairFront.y = bob * 0.6;
        p.hairBack.y = bob * 0.6;
        p.eyes.y = bob * 0.6;
        p.face.y = bob * 0.6;
        p.armL.y = bob * 0.4; p.armR.y = bob * 0.4;
        break;
      case 'walk':
      case 'run': {
        const speed = this.anim === 'run' ? 0.016 : 0.011;
        const swing = Math.sin(t * speed * 8);
        p.legL.x = swing * 4;
        p.legR.x = -swing * 4;
        p.armL.rotation = swing * 0.35;
        p.armR.rotation = -swing * 0.35;
        p.body.y = Math.abs(Math.sin(t * speed * 8)) * -2;
        p.head.y = p.body.y;
        p.hairFront.y = p.body.y;
        p.hairBack.y = p.body.y;
        p.eyes.y = p.body.y;
        p.face.y = p.body.y;
        break;
      }
      case 'jump':
        p.body.scaleY = 1.08;
        p.body.scaleX = 0.94;
        p.legL.y = -2; p.legR.y = -2;
        p.armL.rotation = 0.5; p.armR.rotation = -0.5;
        break;
      case 'sit':
        p.body.y = 6;
        p.head.y = 6;
        p.legL.x = -4; p.legR.x = 4;
        p.legL.scaleY = 0.55; p.legR.scaleY = 0.55;
        p.eyes.scaleY = 0.9;
        break;
      case 'sleep':
        p.eyes.scaleY = 0.12;
        p.body.y = 8;
        p.head.y = 8;
        p.body.rotation = 0.06;
        break;
      case 'wave':
        p.armR.rotation = -1.2 + Math.sin(t * 0.012) * 0.35;
        p.armR.y = -2;
        p.head.y = bob * 0.5;
        break;
      case 'hug':
        p.armL.rotation = 1.1;
        p.armR.rotation = -1.1;
        p.armL.x = 3; p.armR.x = -3;
        p.eyes.scaleY = 0.45;
        p.head.y = 2;
        break;
      case 'handhold':
        p.armR.rotation = -0.9;
        p.armR.x = 2;
        p.body.y = bob * 0.5;
        break;
    }

    // blink
    this.blinkT += delta;
    if (this.blinkT > 2800 && this.anim !== 'sleep' && this.anim !== 'hug') {
      p.eyes.scaleY = 0.15;
      if (this.blinkT > 2950) this.blinkT = 0;
    }
    if (this.parts.zzz) this.parts.zzz.y = -70 - ((t * 0.02) % 14);
    super.update(time, delta);
  }

  playHearts(): void {
    const heart = this.scene.add.image(this.x, this.y - 60, 'heart').setScale(0.6);
    this.scene.tweens.add({
      targets: heart,
      y: heart.y - 46,
      alpha: 0,
      scale: 1.1,
      duration: 1200,
      ease: 'Sine.easeOut',
      onComplete: () => heart.destroy(),
    });
  }

  destroy(fromScene?: boolean): void {
    this.nameTag?.destroy();
    this.roleTag?.destroy();
    super.destroy(fromScene);
  }
}
