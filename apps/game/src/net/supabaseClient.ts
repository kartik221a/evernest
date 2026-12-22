import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import type { MemoryEntry, PlayerAppearance, RegionId, WorldSnapshot } from '@evernest/shared';

let client: SupabaseClient | null = null;

export function sb(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return client;
}

export async function getSession(): Promise<Session | null> {
  const { data } = await sb().auth.getSession();
  return data.session ?? null;
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await sb().auth.signInWithPassword({ email, password });
  return error ? error.message : null;
}

export async function signUp(email: string, password: string, name: string): Promise<string | null> {
  const { error } = await sb().auth.signUp({
    email,
    password,
    options: { data: { name } },
  });
  return error ? error.message : null;
}

export async function signOut(): Promise<void> {
  await sb().auth.signOut();
}

export async function saveToken(): Promise<string> {
  const s = await getSession();
  if (!s) throw new Error('No session');
  return s.access_token;
}

export interface ProfileRow {
  id: string;
  display_name: string;
  appearance: PlayerAppearance | null;
  world_id: string | null;
}

export async function fetchOwnProfile(): Promise<ProfileRow | null> {
  const s = await getSession();
  if (!s) return null;
  const { data, error } = await sb().from('profiles').select('*').eq('id', s.user.id).maybeSingle();
  if (error) return null;
  return (data as ProfileRow) ?? null;
}

export async function updateAppearance(appearance: PlayerAppearance): Promise<void> {
  const s = await getSession();
  if (!s) throw new Error('No session');
  const { error } = await sb().from('profiles').update({ appearance }).eq('id', s.user.id);
  if (error) throw new Error(error.message);
}

export interface WorldRow {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
}

export async function fetchMyWorld(): Promise<WorldRow | null> {
  return (await fetchMyWorlds())[0] ?? null;
}

/** All worlds the user is a member of, most recently joined first. */
export async function fetchMyWorlds(): Promise<WorldRow[]> {
  const s = await getSession();
  if (!s) return [];
  const { data, error } = await sb().from('world_members').select('worlds(id,name,invite_code,owner_id)').eq('user_id', s.user.id).order('joined_at', { ascending: false });
  if (error || !data) return [];
  return (data as unknown as { worlds: WorldRow | WorldRow[] }[])
    .map((row) => (Array.isArray(row.worlds) ? row.worlds[0] : row.worlds))
    .filter((w): w is WorldRow => !!w);
}

/** The world the user last chose in the hub (sticky across reloads). */
export function getActiveWorldId(): string | null {
  try {
    return localStorage.getItem('evernest.activeWorld');
  } catch {
    return null;
  }
}

export function setActiveWorldId(worldId: string): void {
  try {
    localStorage.setItem('evernest.activeWorld', worldId);
  } catch {
    /* private mode — the hub falls back to the newest membership */
  }
}

export async function createWorld(name: string): Promise<WorldRow> {
  const { data, error } = await sb().rpc('create_world', { p_name: name });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as { world_id: string; world_name: string; invite_code: string };
  return { id: row.world_id, name: row.world_name, invite_code: row.invite_code, owner_id: '' };
}

export async function joinWorld(inviteCode: string): Promise<WorldRow> {
  const code = inviteCode.trim().toUpperCase();
  const { data, error } = await sb().rpc('join_world', { p_invite_code: code });
  if (error) throw new Error(error.message);
  const row = (Array.isArray(data) ? data[0] : data) as { world_id: string; world_name?: string } | undefined;
  if (!row?.world_id) {
    throw new Error('Could not join that world — double-check the code with your partner and try again.');
  }
  return { id: row.world_id, name: row.world_name ?? 'Our Nest', invite_code: code, owner_id: '' };
}

// ---------------------------------------------------------------- memories
export async function fetchMemories(limit = 60): Promise<MemoryEntry[]> {
  const { data, error } = await sb().from('memories').select('*').order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return (data as unknown as MemoryEntry[]) ?? [];
}

export async function addMemory(entry: { kind: 'note' | 'photo'; title: string; body: string; photo?: string }): Promise<void> {
  const s = await getSession();
  if (!s) throw new Error('No session');
  const { error } = await sb().from('memories').insert({
    world_id: (await fetchMyWorld())?.id,
    author_id: s.user.id,
    kind: entry.kind,
    title: entry.title,
    body: entry.body,
    photo: entry.photo ?? null,
  });
  if (error) throw new Error(error.message);
}

// ---------------------------------------------------------------- diagnostics
export interface ProbeTablesResult {
  ok: boolean;
  /** Tables that truly do not exist yet. */
  missing: string[];
  /** Tables exist, but the anon/authenticated roles have no privileges (needs a GRANT fix). */
  permissionIssue: boolean;
  /** Tables exist, but an RLS policy is broken — e.g. 42P17 "infinite recursion
   *  detected in policy for relation \"world_members\"" (needs the policy fix SQL). */
  policyIssue: boolean;
}

/** Detects whether the required tables exist and are reachable (drives the setup screen). */
export async function probeTables(): Promise<ProbeTablesResult> {
  const needed = ['profiles', 'worlds', 'world_members', 'world_state', 'memories'];
  const missing: string[] = [];
  let permissionIssue = false;
  let policyIssue = false;
  for (const t of needed) {
    const { error } = await sb().from(t).select('*').limit(1);
    if (!error) continue;
    const code = (error as { code?: string }).code ?? '';
    const msg = error.message.toLowerCase();
    if (code === '42P17' || msg.includes('infinite recursion')) {
      // An RLS policy queries its own table (world_members_select did), so every
      // membership-based query fails. The fix is the policy-fix SQL (002).
      policyIssue = true;
    } else if (code === '42P01' || code === 'PGRST205' || msg.includes('does not exist') || msg.includes('not found')) {
      missing.push(t);
    } else if (code === '42P01' || code === 'PGRST205' || msg.includes('does not exist') || msg.includes('not found')) {
      missing.push(t);
    } else if (code === '42501' || msg.includes('permission')) {
      // The table exists but anon/authenticated were never granted privileges.
      // This happens when tables are created from the SQL Editor on newer
      // Supabase projects — the fix is a small GRANT script, not the full schema.
      permissionIssue = true;
    }
  }
  return { ok: missing.length === 0 && !permissionIssue && !policyIssue, missing, permissionIssue, policyIssue };
}
