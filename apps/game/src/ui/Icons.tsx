import React from 'react';

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const Icons = {
  plant: () => (
    <svg {...S}><path d="M12 21v-8" /><path d="M12 13c0-4-3-6-7-6 0 4 3 6 7 6z" /><path d="M12 13c0-4 3-6 7-6 0 4-3 6-7 6z" /></svg>
  ),
  bag: () => (
    <svg {...S}><path d="M6 8h12l1 12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2l1-12z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
  ),
  hammer: () => (
    <svg {...S}><path d="M14 4l6 6-3 3-6-6z" /><path d="M12 8L4 16l4 4 8-8" /></svg>
  ),
  book: () => (
    <svg {...S}><path d="M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2z" /><path d="M19 17H6a2 2 0 0 0-2 2" /></svg>
  ),
  letter: () => (
    <svg {...S}><rect x="3" y="5" width="18" height="14" rx="3" /><path d="M3 8l9 6 9-6" /></svg>
  ),
  map: () => (
    <svg {...S}><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></svg>
  ),
  camera: () => (
    <svg {...S}><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><circle cx="12" cy="13" r="4" /></svg>
  ),
  pause: () => (
    <svg {...S}><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></svg>
  ),
  heart: () => (
    <svg {...S}><path d="M12 20s-7-4.5-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.5-9 9-9 9z" /></svg>
  ),
  nest: () => (
    <svg {...S}><path d="M4 13a8 8 0 0 1 16 0" /><ellipse cx="12" cy="15" rx="9" ry="4" /><circle cx="9.5" cy="14" r="1.6" /><circle cx="14.5" cy="14" r="1.6" /></svg>
  ),
};
