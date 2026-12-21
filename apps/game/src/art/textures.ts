import Phaser from 'phaser';

/** Generates all tiny particle / UI textures procedurally (no external assets needed). */
export function generateTextures(scene: Phaser.Scene): void {
  const mk = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    if (scene.textures.exists(key)) return;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };

  mk('dot', 12, 12, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 6);
  });

  mk('leaf', 18, 14, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(9, 7, 16, 8);
  });

  mk('petal', 14, 14, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillEllipse(7, 7, 12, 7);
  });

  mk('spark', 10, 10, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(5, 5, 2);
    g.fillCircle(5, 5, 4.2);
  });

  mk('heart', 22, 20, (g) => {
    g.fillStyle(0xff6b8a, 1);
    g.fillCircle(6, 7, 5.5);
    g.fillCircle(16, 7, 5.5);
    g.fillTriangle(2.5, 10, 19.5, 10, 11, 19);
  });

  mk('cloud', 160, 60, (g) => {
    g.fillStyle(0xffffff, 0.9);
    g.fillEllipse(45, 40, 90, 38);
    g.fillEllipse(85, 34, 100, 46);
    g.fillEllipse(120, 42, 80, 34);
    g.fillEllipse(60, 30, 70, 36);
  });

  mk('star', 12, 12, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 1.6);
    g.fillRect(5.4, 1, 1.2, 10);
    g.fillRect(1, 5.4, 10, 1.2);
  });

  mk('snowflake', 12, 12, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 1.4);
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      g.fillRect(5.2 + Math.cos(a) * 2, 5.2 + Math.sin(a) * 2, 1.6, 1.6);
    }
  });

  mk('glow', 64, 64, (g) => {
    for (let r = 30; r > 0; r -= 3) {
      g.fillStyle(0xffffff, 0.05);
      g.fillCircle(32, 32, r);
    }
  });

  mk('softbox', 40, 40, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(0, 0, 40, 40, 10);
  });

  mk('wing', 20, 14, (g) => {
    g.fillStyle(0xffffff, 0.9);
    g.fillEllipse(10, 7, 18, 10);
  });
}
