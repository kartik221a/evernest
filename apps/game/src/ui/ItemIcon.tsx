import React, { useEffect, useRef } from 'react';
import { FURNITURE_MAP, RESOURCE_MAP, ROOM_STYLES } from '@evernest/shared';

/**
 * ItemIcon — canvas-rendered icons for resources, furniture and room styles.
 * Mirrors the in-game procedural art so panels look like the reference sheets.
 */

function css(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

function drawResource(ctx: CanvasRenderingContext2D, id: string): void {
  const c = css(RESOURCE_MAP[id]?.color ?? 0xcccccc);
  switch (id) {
    case 'wood':
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(4, 14, 40, 18, 8);
      ctx.fill();
      ctx.fillStyle = '#c99a6a';
      ctx.beginPath();
      ctx.ellipse(44, 23, 5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6e4426';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 18);
      ctx.lineTo(36, 18);
      ctx.stroke();
      break;
    case 'stone':
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(26, 26, 18, 14, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(20, 21, 8, 5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'blossom':
    case 'snowbell':
      drawFlower(ctx, c, id === 'snowbell' ? '#ffffff' : '#ffd98a');
      break;
    case 'herb':
      ctx.strokeStyle = c;
      ctx.lineWidth = 3;
      for (const [x1, y1, x2, y2] of [[26, 42, 26, 16], [26, 30, 14, 18], [26, 30, 38, 18], [26, 20, 18, 8], [26, 20, 34, 8]] as const) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      break;
    case 'glowcap':
      ctx.fillStyle = '#e8e0d0';
      ctx.fillRect(22, 22, 7, 20);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(26, 20, 16, 10, 0, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(21, 16, 2.4, 0, Math.PI * 2);
      ctx.arc(30, 18, 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'crystal':
    case 'icecrystal':
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(26, 6);
      ctx.lineTo(36, 22);
      ctx.lineTo(30, 44);
      ctx.lineTo(22, 44);
      ctx.lineTo(16, 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(26, 8);
      ctx.lineTo(30, 22);
      ctx.lineTo(26, 40);
      ctx.lineTo(24, 22);
      ctx.closePath();
      ctx.fill();
      break;
    case 'shell':
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(26, 30, 16, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,80,60,0.5)';
      ctx.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(26, 30);
        ctx.lineTo(26 + i * 7, 14);
        ctx.stroke();
      }
      break;
    case 'driftwood':
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(6, 20, 36, 12, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,40,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(10, 26);
      ctx.bezierCurveTo(20, 22, 30, 30, 40, 26);
      ctx.stroke();
      break;
    case 'fish':
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(24, 26, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(36, 26);
      ctx.lineTo(46, 18);
      ctx.lineTo(46, 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#3a2a30';
      ctx.beginPath();
      ctx.arc(18, 24, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'moonfeather':
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(26, 26, 16, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,110,180,0.6)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(14, 34);
      ctx.lineTo(38, 18);
      ctx.stroke();
      break;
    default: {
      // tools, styles, furniture fallback: soft rounded square
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(10, 10, 32, 32, 9);
      ctx.fill();
    }
  }
}

function drawFlower(ctx: CanvasRenderingContext2D, petal: string, center: string): void {
  ctx.strokeStyle = '#4a7a3f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(26, 44);
  ctx.lineTo(26, 24);
  ctx.stroke();
  ctx.fillStyle = petal;
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx.beginPath();
    ctx.ellipse(26 + Math.cos(a) * 9, 20 + Math.sin(a) * 9, 6.5, 4.5, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(26, 20, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawFurnitureShape(ctx: CanvasRenderingContext2D, id: string): void {
  const def = FURNITURE_MAP[id];
  if (!def) return;
  const [c1, c2, c3] = def.draw.colors;
  const { w, h } = def.draw;
  // scale the in-world footprint into a 52x52 icon box
  const scale = Math.min(40 / w, 40 / h, 1);
  ctx.save();
  ctx.translate(26, 46); // bottom-center
  ctx.scale(scale, scale);
  const rr = (x: number, y: number, ww: number, hh: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, ww, hh, r);
    ctx.fill();
  };
  switch (def.draw.shape) {
    case 'table':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, 8, 3);
      ctx.fillStyle = css(c2 ?? c1);
      ctx.fillRect(-w / 2 + 6, -h + 8, 7, h - 8);
      ctx.fillRect(w / 2 - 13, -h + 8, 7, h - 8);
      break;
    case 'chair':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, 7, 3);
      ctx.fillRect(-w / 2, -h, 6, h);
      ctx.fillStyle = css(c2 ?? c1);
      ctx.fillRect(-w / 2 + 2, -h, 6, h * 0.55);
      ctx.fillRect(w / 2 - 6, -7, 6, 7);
      break;
    case 'bench':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, 9, 4);
      ctx.fillStyle = css(c2 ?? c1);
      ctx.fillRect(-w / 2 + 8, -h + 9, 7, h - 9);
      ctx.fillRect(w / 2 - 15, -h + 9, 7, h - 9);
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h - 10, w, 8, 4);
      break;
    case 'rug':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, h, 12);
      ctx.fillStyle = css(c2 ?? c1);
      rr(-w / 2 + 8, -h + 5, w - 16, h - 9, 9);
      break;
    case 'vase':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h * 0.6, w, h * 0.6, 6);
      ctx.fillStyle = css(c3 ?? 0x7cc47f);
      ctx.fillRect(-2, -h, 4, h * 0.45);
      ctx.fillStyle = css(c2 ?? c1);
      ctx.beginPath();
      ctx.arc(0, -h, 6, 0, Math.PI * 2);
      ctx.arc(-7, -h + 5, 4, 0, Math.PI * 2);
      ctx.arc(7, -h + 5, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'lantern':
    case 'lamp':
      ctx.fillStyle = '#6e6259';
      ctx.fillRect(-2, -h * 0.3, 4, h * 0.3);
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, h * 0.75, 8);
      ctx.fillStyle = css(c2 ?? c1);
      rr(-w / 2 + 3, -h + 4, w - 6, h * 0.4, 6);
      break;
    case 'shelf': {
      ctx.fillStyle = css(c1);
      ctx.fillRect(-w / 2, -h, w, h);
      ctx.fillStyle = css(c2 ?? c1);
      for (let i = 1; i < 4; i++) ctx.fillRect(-w / 2, (-h / 4) * i - 2, w, 3);
      const colors = ['#e8956d', '#9fe0a8', '#9fc8e8', '#f78fb3', '#ffd98a'];
      for (let r = 0; r < 3; r++) {
        for (let b = 0; b < 3; b++) {
          ctx.fillStyle = colors[(r * 3 + b) % colors.length];
          rr(-w / 2 + 6 + b * (w / 3 - 4), -h + r * (h / 4) + 8, w / 4, h / 6, 2);
        }
      }
      break;
    }
    case 'flowerbed':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h * 0.5, w, h * 0.5, 6);
      ctx.fillStyle = css(c2 ?? 0x7cc47f);
      rr(-w / 2 + 3, -h * 0.62, w - 6, h * 0.24, 4);
      ctx.fillStyle = css(c3 ?? 0xf78fb3);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-w / 3 + i * (w / 3.4), -h * 0.72, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'stove':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, h, 6);
      ctx.fillStyle = css(c2 ?? c1);
      rr(-w / 2 + 4, -h + 4, w - 8, 12, 3);
      ctx.fillStyle = '#4a3a35';
      rr(-w / 2 + 6, -h * 0.55, w - 12, h * 0.3, 3);
      break;
    case 'bed':
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, h, 8);
      ctx.fillStyle = css(c2 ?? 0xcfe0ff);
      rr(-w / 2 + 4, -h + 3, w - 8, h * 0.5, 6);
      ctx.fillStyle = '#f6e7d7';
      rr(-w / 2 + 6, -h + 6, 20, h * 0.4, 5);
      break;
    case 'stool':
      ctx.fillStyle = css(c1);
      ctx.beginPath();
      ctx.ellipse(0, -h + h * 0.35, w / 2, h * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(c2 ?? c1);
      rr(-w * 0.18, -h * 0.4, w * 0.36, h * 0.4, 4);
      break;
    case 'chimes':
      ctx.fillStyle = '#6e6259';
      ctx.fillRect(-w / 2, -h, w, 3);
      for (let i = 0; i < 4; i++) {
        const cx = -w / 2 + 4 + i * (w / 4 - 2);
        ctx.fillStyle = css(c1);
        rr(cx, -h + 3, 4, 10 + (i % 2) * 8, 2);
        ctx.fillStyle = css(c2 ?? c1);
        ctx.beginPath();
        ctx.arc(cx + 2, -h + 15 + (i % 2) * 8, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'painting':
      ctx.fillStyle = '#6e6259';
      rr(-w / 2 - 3, -h - 3, w + 6, h + 6, 3);
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, h, 2);
      ctx.fillStyle = css(c2 ?? c1);
      ctx.beginPath();
      ctx.arc(-w / 4, -h * 0.55, h * 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'cat':
      ctx.fillStyle = css(c1);
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.6, w / 2, h * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(c2 ?? c1);
      ctx.beginPath();
      ctx.arc(-w * 0.3, -h * 0.8, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-w * 0.36, -h * 0.95);
      ctx.lineTo(-w * 0.3, -h * 1.1);
      ctx.lineTo(-w * 0.24, -h * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-w * 0.28, -h * 0.95);
      ctx.lineTo(-w * 0.22, -h * 1.1);
      ctx.lineTo(-w * 0.16, -h * 0.95);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4a3a35';
      ctx.beginPath();
      ctx.arc(-w * 0.32, -h * 0.8, 1.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      ctx.fillStyle = css(c1);
      rr(-w / 2, -h, w, h, 6);
  }
  ctx.restore();
}

export function ItemIcon({ id, size = 52 }: { id: string; size?: number }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    if (FURNITURE_MAP[id]) drawFurnitureShape(ctx, id);
    else if (ROOM_STYLES.some((s) => s.id === id)) {
      const c = css(ROOM_STYLES.find((s) => s.id === id)!.color);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(8, 8, 36, 36, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,40,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(14, 14, 24, 24);
    } else drawResource(ctx, id);
  }, [id, size]);
  return <canvas ref={ref} width={size} height={size} className="item-icon" style={{ width: size, height: size }} />;
}

export function itemLabel(id: string): string {
  return RESOURCE_MAP[id]?.name ?? FURNITURE_MAP[id]?.name ?? ROOM_STYLES.find((s) => s.id === id)?.name ?? id.replace(/_/g, ' ');
}
