/**
 * Public configuration for the browser client.
 *
 * Supabase project URL + publishable key are safe to ship in a browser bundle
 * (RLS policies in supabase/migrations/001_init.sql guard all data). They are
 * baked in as defaults so the game works out of the box; set the matching
 * VITE_* env vars on Vercel to point at a different Supabase project.
 */

const DEFAULT_SUPABASE_URL = 'https://adkdcensueyjkkawfsma.supabase.co';
const DEFAULT_SUPABASE_KEY = 'sb_publishable_fd9yBFWDR9Y5xTTtfKNitg_0b063f49';
const DEFAULT_GAME_SERVER_URL = 'https://evernest-server.onrender.com';

export const SUPABASE_URL: string =
  (import.meta.env.VITE_SUPABASE_URL as string) || DEFAULT_SUPABASE_URL;
export const SUPABASE_KEY: string =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string) || DEFAULT_SUPABASE_KEY;

/** Colyseus world server. Defaults to the Render deployment. */
export const GAME_SERVER_URL: string =
  (import.meta.env.VITE_GAME_SERVER_URL as string) || DEFAULT_GAME_SERVER_URL;

export const GAME_VERSION = '0.1.0';
