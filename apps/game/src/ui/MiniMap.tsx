import React from 'react';
import type { RegionId } from '@evernest/shared';

/**
 * MiniMap — small round world overview (reference-image style):
 * snowy peaks NW, enchanted forest NE, cottage center, seaside SW, valley SE.
 */

const LAYOUT: { id: RegionId; x: number; y: number; label: string; color: string }[] = [
  { id: 'snow', x: 30, y: 24, label: '❄', color: '#cfe4f7' },
  { id: 'forest', x: 70, y: 24, label: '🌲', color: '#a8dfb2' },
  { id: 'home', x: 50, y: 50, label: '🏡', color: '#f2d8b8' },
  { id: 'seaside', x: 30, y: 76, label: '🌊', color: '#a8d4ef' },
  { id: 'valley', x: 70, y: 76, label: '🍄', color: '#c3a8e8' },
];

export function MiniMap({ region, onOpen }: { region: string; onOpen: () => void }): React.JSX.Element {
  return (
    <button className="minimap" title="World map (M)" onClick={onOpen}>
      <svg viewBox="0 0 100 100" width={92} height={92}>
        <defs>
          <radialGradient id="mm-land" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="#e9f3d8" />
            <stop offset="100%" stopColor="#cfe3b8" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="48" fill="#8fc8e8" />
        {/* island blobs */}
        <ellipse cx="52" cy="52" rx="40" ry="34" fill="url(#mm-land)" />
        <path d="M 14 66 Q 30 58 44 68 Q 36 80 18 76 Z" fill="#e8ddba" />
        {LAYOUT.map((r) => {
          const here = r.id === region;
          return (
            <g key={r.id}>
              <circle cx={r.x} cy={r.y} r={here ? 13 : 10} fill={r.color} stroke={here ? '#8b5cf6' : 'rgba(90,70,50,0.35)'} strokeWidth={here ? 2.4 : 1} />
              <text x={r.x} y={r.y + 4} textAnchor="middle" fontSize="10">{r.label}</text>
            </g>
          );
        })}
        {/* here marker */}
        {(() => {
          const cur = LAYOUT.find((r) => r.id === region);
          if (!cur) return null;
          return <circle cx={cur.x + 9} cy={cur.y - 9} r={3.4} fill="#ff6b8a" stroke="#fff" strokeWidth="1.2" />;
        })()}
      </svg>
    </button>
  );
}
