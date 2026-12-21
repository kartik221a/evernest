import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ENV } from './env.js';

/**
 * The server always talks to Supabase with a *user-scoped* access token so that
 * Row Level Security stays in charge. No service-role key is required for this
 * build — RLS policies allow world members to read/write shared state.
 */
export function userClient(token: string): SupabaseClient {
  return createClient(ENV.SUPABASE_URL, ENV.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
  });
}

export interface AuthedUser {
  userId: string;
  email: string;
  name: string;
}

export async function verifyToken(token: string): Promise<AuthedUser | null> {
  if (!token) return null;
  try {
    const sb = userClient(token);
    const { data, error } = await sb.auth.getUser(token);
    if (error || !data?.user) return null;
    const user = data.user;
    const metaName = (user.user_metadata as Record<string, string> | undefined)?.name;
    return {
      userId: user.id,
      email: user.email ?? '',
      name: metaName || (user.email ? user.email.split('@')[0] : 'Player'),
    };
  } catch {
    return null;
  }
}

export async function fetchProfile(sb: SupabaseClient, userId: string) {
  const { data, error } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  return data as
    | { id: string; display_name: string; appearance: Record<string, unknown> | null; world_id: string | null }
    | null;
}

export async function ensureProfile(sb: SupabaseClient, userId: string, name: string) {
  const existing = await fetchProfile(sb, userId);
  if (existing) return existing;
  const { data, error } = await sb
    .from('profiles')
    .insert({ id: userId, display_name: name })
    .select()
    .single();
  if (error) throw new Error(`profiles insert: ${error.message}`);
  return data;
}

export async function fetchWorldStateRow(sb: SupabaseClient, worldId: string) {
  const { data, error } = await sb.from('world_state').select('*').eq('world_id', worldId).maybeSingle();
  if (error) throw new Error(`world_state: ${error.message}`);
  return data as { world_id: string; data: Record<string, unknown> | null; updated_at: string } | null;
}

export async function persistWorldState(
  sb: SupabaseClient,
  worldId: string,
  data: Record<string, unknown>,
): Promise<void> {
  const { error } = await sb.from('world_state').upsert({ world_id: worldId, data, updated_at: new Date().toISOString() });
  if (error) throw new Error(`world_state upsert: ${error.message}`);
}
