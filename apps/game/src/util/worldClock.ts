/**
 * Evernest world clock — a gentle in-game day.
 * 1 real minute = 1 game hour, so a full day passes every 24 minutes.
 * Starts at 9:00 AM. Drives the HUD clock and the day/night lighting.
 */

export interface DayPhase {
  id: 'dawn' | 'day' | 'dusk' | 'night';
  /** Overlay color applied over the scene. */
  tint: number;
  /** Overlay alpha (0 = no tint). */
  alpha: number;
}

const START_HOUR = 9;
const REAL_MS_PER_GAME_HOUR = 60_000;

let startedAt = Date.now();

/** Reset the clock (e.g. on entering the world). */
export function resetClock(): void {
  startedAt = Date.now();
}

/** Current in-game time. */
export function gameTime(): { h: number; m: number; label: string } {
  const elapsedHours = ((Date.now() - startedAt) / REAL_MS_PER_GAME_HOUR) % 24;
  const h24 = Math.floor((START_HOUR + elapsedHours) % 24);
  const m = Math.floor(((START_HOUR + elapsedHours) % 1) * 60);
  const ampm = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { h: h24, m, label: `${h12}:${String(m).padStart(2, '0')} ${ampm}` };
}

/** Lighting phase for the current time. */
export function dayPhase(): DayPhase {
  const { h } = gameTime();
  if (h >= 5 && h < 7) return { id: 'dawn', tint: 0xffc9a0, alpha: 0.16 };
  if (h >= 7 && h < 17) return { id: 'day', tint: 0xffffff, alpha: 0 };
  if (h >= 17 && h < 19) return { id: 'dusk', tint: 0xff9a6b, alpha: 0.22 };
  return { id: 'night', tint: 0x2c3a6f, alpha: 0.38 };
}
