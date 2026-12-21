import Phaser from 'phaser';
import type { RegionId } from '@evernest/shared';

/**
 * Region scenery — layered parallax backgrounds built procedurally, optionally
 * sitting on top of an illustrated backdrop image (public/bg/<region>.jpg).
 */
export interface SceneryHandle {
  container: Phaser.GameObjects.Container;
  update(time: number): void;
  destroy(): void;
}

export function buildScenery(
  scene: Phaser.Scene,
  region: RegionId,
  worldWidth: number,
  viewH: number,
  groundY: number,
): SceneryHandle {
  const container = scene.add.container(0, 0).setDepth(-100);
  const W = Math.max(worldWidth, 1280);
  const parts: { obj: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle; base: number; speed: number; amp: number }[] = [];
  const drifters: { img: Phaser.GameObjects.Image; speed: number; wrapW: number }[] = [];

  // ---- backdrop image if provided, else gradient sky
  const imgKey = `bg_${region}`;
  if (scene.textures.exists(imgKey)) {
    const tex = scene.textures.get(imgKey).getSourceImage() as HTMLImageElement;
    const scale = Math.max(W / tex.width, (viewH * 0.86) / tex.height);
    const img = scene.add
      .image(W / 2, groundY - (tex.height * scale) / 2 + 6, imgKey)
      .setOrigin(0.5, 0.5)
      .setScale(scale)
      .setScrollFactor(0.12);
    container.add(img);
  } else {
    const sky = scene.add.graphics().setScrollFactor(0);
    const [c1, c2] = skyFor(region);
    sky.fillGradientStyle(c1, c1, c2, c2, 1);
    sky.fillRect(0, 0, W, viewH);
    container.add(sky);
    container.add(hills(scene, region, W, groundY, viewH));
  }

  // ---- sun / moon
  const celestial = scene.add.circle(0, 0, 46, region === 'snow' ? 0xfdf6d8 : 0xfff3c4, 0.95).setScrollFactor(0.06);
  const glow = scene.add.image(0, 0, 'glow').setScale(3.2).setAlpha(0.5).setScrollFactor(0.06).setTint(0xfff3c4);
  const pos =
    region === 'snow'
      ? { x: W * 0.72, y: 110 }
      : region === 'seaside'
        ? { x: W * 0.62, y: 170 }
        : { x: W * 0.82, y: 120 };
  celestial.setPosition(pos.x, pos.y);
  glow.setPosition(pos.x, pos.y);
  container.add([celestial, glow]);

  // ---- drifting clouds
  const cloudCount = region === 'home' ? 0 : region === 'snow' ? 3 : 5;
  for (let i = 0; i < cloudCount; i++) {
    const c = scene.add
      .image(Math.random() * W, 60 + Math.random() * 140, 'cloud')
      .setAlpha(region === 'snow' ? 0.35 : 0.65)
      .setScale(0.7 + Math.random() * 0.9)
      .setScrollFactor(0.1);
    drifters.push({ img: c, speed: 8 + Math.random() * 14, wrapW: W + 200 });
    container.add(c);
  }

  // ---- stars for snowy nights / valley sparkles
  if (region === 'snow' || region === 'valley') {
    for (let i = 0; i < 40; i++) {
      const s = scene.add
        .image(Math.random() * W, Math.random() * (groundY - 220), 'star')
        .setAlpha(0.3 + Math.random() * 0.6)
        .setScale(0.4 + Math.random() * 0.8)
        .setScrollFactor(0.08);
      parts.push({ obj: s, base: s.alpha, speed: 0.8 + Math.random() * 1.6, amp: 0.35 });
      container.add(s);
    }
  }

  // ---- ambient particles
  const emitter = particleLayer(scene, region, W, groundY);
  if (emitter) container.add(emitter);

  // ---- aurora for snow
  let aurora: Phaser.GameObjects.Rectangle | null = null;
  if (region === 'snow') {
    aurora = scene.add
      .rectangle(W / 2, 90, W * 0.8, 70, 0x9fe8c8, 0.12)
      .setScrollFactor(0.06)
      .setBlendMode(Phaser.BlendModes.ADD);
    parts.push({ obj: aurora, base: 0.12, speed: 0.7, amp: 0.06 });
    container.add(aurora);
  }

  return {
    container,
    update(time: number) {
      for (const d of drifters) {
        d.img.x += d.speed * 0.016;
        if (d.img.x > d.wrapW + 100) d.img.x = -100;
      }
      for (const p of parts) {
        p.obj.alpha = p.base + Math.sin(time * 0.001 * p.speed) * p.amp * p.base;
      }
      if (aurora) aurora.x = W / 2 + Math.sin(time * 0.0004) * 60;
      void emitter;
    },
    destroy() {
      container.destroy();
    },
  };
}

function skyFor(region: RegionId): [number, number] {
  switch (region) {
    case 'garden': return [0xaee3ff, 0xfdeef0];
    case 'home': return [0x5a4632, 0x8a5a3f];
    case 'forest': return [0x9fd8d0, 0xeaf6df];
    case 'valley': return [0x8f7bd8, 0xe8d8ff];
    case 'seaside': return [0xffb08a, 0xfff2d8];
    case 'snow': return [0x2c3a5f, 0x8fa8d8];
  }
}

function hills(scene: Phaser.Scene, region: RegionId, W: number, groundY: number, viewH: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics().setScrollFactor(0.22);
  const layer = (color: number, yOff: number, count: number, kind: string) => {
    g.fillStyle(color, 1);
    for (let i = 0; i <= count; i++) {
      const x = (W / count) * i;
      const h = 80 + ((i * 53) % 90);
      if (kind === 'round') {
        g.fillEllipse(x + W / count / 2, groundY + yOff, W / count + 60, h * 2);
      } else if (kind === 'peak') {
        g.fillTriangle(x, groundY + yOff, x + W / count / 2, groundY + yOff - h - 60, x + W / count, groundY + yOff);
      } else if (kind === 'tree') {
        g.fillCircle(x + 40, groundY + yOff - h, 46);
        g.fillRect(x + 34, groundY + yOff - h, 12, h);
      } else if (kind === 'mush') {
        g.fillEllipse(x + 50, groundY + yOff - h, 80, 40);
        g.fillRect(x + 40, groundY + yOff - h, 20, h);
      }
    }
  };
  switch (region) {
    case 'forest':
      layer(0xbfe3c0, -30, 7, 'round');
      layer(0x8fd89b, 0, 9, 'tree');
      break;
    case 'valley':
      layer(0xb9a6e8, -40, 6, 'round');
      layer(0x9b7bff, 0, 10, 'mush');
      break;
    case 'seaside':
      layer(0x9fc8e8, -50, 6, 'round');
      break;
    case 'snow':
      layer(0x8fa8d8, -30, 5, 'peak');
      layer(0xe8f0ff, 0, 7, 'peak');
      break;
    case 'garden':
      layer(0xbfe3c0, -30, 6, 'round');
      break;
    case 'home':
      break;
  }
  const c = scene.add.container(0, 0);
  c.add(g);
  void viewH;
  return c;
}

function particleLayer(scene: Phaser.Scene, region: RegionId, W: number, groundY: number): Phaser.GameObjects.Container | null {
  const cfg: Record<string, { texture: string; tint: number; count: number; speedY: number; speedX: number }> = {
    garden: { texture: 'petal', tint: 0xf78fb3, count: 18, speedY: 22, speedX: -14 },
    forest: { texture: 'leaf', tint: 0x8fd89b, count: 22, speedY: 26, speedX: -18 },
    valley: { texture: 'spark', tint: 0xc9b6ff, count: 26, speedY: -14, speedX: 8 },
    seaside: { texture: 'dot', tint: 0xfff2d8, count: 14, speedY: -20, speedX: 6 },
    snow: { texture: 'snowflake', tint: 0xffffff, count: 40, speedY: 34, speedX: 10 },
    home: { texture: 'spark', tint: 0xffd98a, count: 8, speedY: -10, speedX: 0 },
  };
  const c = cfg[region];
  if (!c) return null;
  const particles = scene.add.particles(0, 0, c.texture, {
    x: { min: -100, max: W + 100 },
    y: region === 'valley' || region === 'seaside' || region === 'home' ? groundY + 40 : -20,
    lifespan: 14000,
    speedY: { min: c.speedY - 8, max: c.speedY + 10 },
    speedX: { min: c.speedX - 6, max: c.speedX + 6 },
    scale: { min: 0.5, max: 1.3 },
    alpha: { start: 0.8, end: 0.1 },
    tint: c.tint,
    quantity: 1,
    frequency: 60000 / c.count,
  });
  const cont = scene.add.container(0, 0);
  cont.add(particles);
  void groundY;
  return cont;
}
