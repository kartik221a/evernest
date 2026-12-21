import Phaser from 'phaser';
import { FURNITURE_MAP, ROOM_STYLES, type FurnitureDef, type RoomStyle } from '@evernest/shared';

/** Draws one furniture item with its bottom-center at (0,0). */
export function drawFurniture(g: Phaser.GameObjects.Graphics, def: FurnitureDef, alpha = 1): void {
  const [c1, c2, c3] = def.draw.colors;
  g.setAlpha(alpha);
  const w = def.draw.w, h = def.draw.h;
  switch (def.draw.shape) {
    case 'table':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, 8, 3);
      g.fillStyle(c2 ?? c1, 1); g.fillRect(-w / 2 + 6, -h + 8, 7, h - 8); g.fillRect(w / 2 - 13, -h + 8, 7, h - 8);
      break;
    case 'chair':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, 7, 3); g.fillRect(-w / 2, -h, 6, h);
      g.fillStyle(c2 ?? c1, 1); g.fillRect(-w / 2 + 2, -h, 6, h * 0.55); g.fillRect(w / 2 - 6, -7, 6, 7);
      break;
    case 'bench':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, 9, 4);
      g.fillStyle(c2 ?? c1, 1); g.fillRect(-w / 2 + 8, -h + 9, 7, h - 9); g.fillRect(w / 2 - 15, -h + 9, 7, h - 9);
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h - 10, w, 8, 4);
      break;
    case 'rug':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, h, 12);
      g.fillStyle(c2 ?? c1, 1); g.fillRoundedRect(-w / 2 + 8, -h + 5, w - 16, h - 9, 9);
      break;
    case 'vase':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h * 0.6, w, h * 0.6, 6);
      g.fillStyle(c3 ?? 0x7cc47f, 1); g.fillRect(-2, -h, 4, h * 0.45);
      g.fillStyle(c2 ?? c1, 1); g.fillCircle(0, -h, 6); g.fillCircle(-7, -h + 5, 4); g.fillCircle(7, -h + 5, 4);
      break;
    case 'lantern':
    case 'lamp': {
      g.fillStyle(0x6e6259, 1); g.fillRect(-2, -h * 0.3, 4, h * 0.3);
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, h * 0.75, 8);
      g.fillStyle(c2 ?? c1, 1); g.fillRoundedRect(-w / 2 + 3, -h + 4, w - 6, h * 0.4, 6);
      break;
    }
    case 'shelf':
      g.fillStyle(c1, 1); g.fillRect(-w / 2, -h, w, h);
      g.fillStyle(c2 ?? c1, 1);
      for (let i = 1; i < 4; i++) g.fillRect(-w / 2, (-h / 4) * i - 2, w, 3);
      for (let r = 0; r < 3; r++) {
        for (let b = 0; b < 3; b++) {
          const colors = [0xe8956d, 0x9fe0a8, 0x9fc8e8, 0xf78fb3, 0xffd98a];
          g.fillStyle(colors[(r * 3 + b) % colors.length], 1);
          g.fillRoundedRect(-w / 2 + 6 + b * (w / 3 - 4), -h + r * (h / 4) + 8, w / 4, h / 6, 2);
        }
      }
      break;
    case 'flowerbed':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h * 0.5, w, h * 0.5, 6);
      g.fillStyle(c2 ?? 0x7cc47f, 1); g.fillRoundedRect(-w / 2 + 3, -h * 0.62, w - 6, h * 0.24, 4);
      for (let i = 0; i < 4; i++) {
        g.fillStyle(c3 ?? 0xf78fb3, 1);
        g.fillCircle(-w / 3 + i * (w / 3.4), -h * 0.72, 5);
      }
      break;
    case 'stove':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, h, 6);
      g.fillStyle(c2 ?? c1, 1); g.fillRoundedRect(-w / 2 + 4, -h + 4, w - 8, 12, 3);
      g.fillStyle(0x4a3a35, 1); g.fillRoundedRect(-w / 2 + 6, -h * 0.55, w - 12, h * 0.3, 3);
      break;
    case 'bed':
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, h, 8);
      g.fillStyle(c2 ?? 0xcfe0ff, 1); g.fillRoundedRect(-w / 2 + 4, -h + 3, w - 8, h * 0.5, 6);
      g.fillStyle(0xf6e7d7, 1); g.fillRoundedRect(-w / 2 + 6, -h + 6, 20, h * 0.4, 5);
      break;
    case 'stool':
      g.fillStyle(c1, 1); g.fillEllipse(0, -h + h * 0.35, w, h * 0.55);
      g.fillStyle(c2 ?? c1, 1); g.fillRoundedRect(-w * 0.18, -h * 0.4, w * 0.36, h * 0.4, 4);
      break;
    case 'chimes':
      g.fillStyle(0x6e6259, 1); g.fillRect(-w / 2, -h, w, 3);
      for (let i = 0; i < 4; i++) {
        g.fillStyle(c1, 1);
        const cx = -w / 2 + 4 + i * (w / 4 - 2);
        g.fillRoundedRect(cx, -h + 3, 4, 10 + (i % 2) * 8, 2);
        g.fillStyle(c2 ?? c1, 1);
        g.fillCircle(cx + 2, -h + 15 + (i % 2) * 8, 3);
      }
      break;
    case 'painting':
      g.fillStyle(0x6e6259, 1); g.fillRoundedRect(-w / 2 - 3, -h - 3, w + 6, h + 6, 3);
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, h, 2);
      g.fillStyle(c2 ?? c1, 1); g.fillCircle(-w / 4, -h * 0.55, h * 0.3);
      break;
    case 'cat':
      g.fillStyle(c1, 1); g.fillEllipse(0, -h * 0.6, w, h * 0.7);
      g.fillStyle(c2 ?? c1, 1); g.fillCircle(-w * 0.3, -h * 0.8, 8);
      g.fillTriangle(-w * 0.36, -h * 0.95, -w * 0.3, -h * 1.1, -w * 0.24, -h * 0.95);
      g.fillTriangle(-w * 0.28, -h * 0.95, -w * 0.22, -h * 1.1, -w * 0.16, -h * 0.95);
      g.fillStyle(0x4a3a35, 1); g.fillCircle(-w * 0.32, -h * 0.8, 1.6);
      break;
    default:
      g.fillStyle(c1, 1); g.fillRoundedRect(-w / 2, -h, w, h, 6);
  }
}

export function styleColor(styleId: string): number {
  return ROOM_STYLES.find((s) => s.id === styleId)?.color ?? 0xf6e7d7;
}

export function isPlaceable(itemId: string): boolean {
  return FURNITURE_MAP[itemId] !== undefined;
}

export function roomStyleOf(styles: Record<string, RoomStyle>, room: string): RoomStyle | null {
  return styles[room] ?? null;
}
