export const SUPABASE_URL: string = (import.meta.env.VITE_SUPABASE_URL as string) || '';
export const SUPABASE_KEY: string = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) || '';
/** Same-origin by default: the server hosts both the client and the WebSocket. */
export const GAME_SERVER_URL: string =
  (import.meta.env.VITE_GAME_SERVER_URL as string) || (typeof window !== 'undefined' ? window.location.origin : '');

export const GAME_VERSION = '0.1.0';
