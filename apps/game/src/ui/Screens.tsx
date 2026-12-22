import React, { useState } from 'react';
import * as api from '../net/supabaseClient.js';
import { store } from '../net/gameClient.js';
import { audio } from '../audio/engine.js';
import { Icons } from './Icons.js';
import type { PlayerAppearance } from '@evernest/shared';
// Single source of truth: the full schema lives in the repo's migration file and
// is bundled into the client so the "Copy" button always works on a static host.
import setupSql from '../../../../supabase/migrations/001_init.sql?raw';
import policyFixSql from '../../../../supabase/migrations/002_fix_rls_and_rpcs.sql?raw';

const GRANTS_SQL = `-- Evernest — permissions fix (run this whole file in the Supabase SQL Editor)
--
-- Your tables already exist, but the anon/authenticated roles have no table
-- privileges (this happens when tables are created from the SQL Editor on
-- newer Supabase projects). This small script grants them. Safe to re-run.

grant usage on schema public to anon, authenticated;

grant all on all tables in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;

-- future tables get privileges too
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

notify pgrst, 'reload schema';
`;

export function SetupScreen({ missing, permissionIssue, policyIssue, onRetry }: { missing: string[]; permissionIssue: boolean; policyIssue: boolean; onRetry: () => void }) {
  const [copied, setCopied] = useState(false);
  const copySql = async () => {
    const sql = policyIssue ? policyFixSql : permissionIssue ? GRANTS_SQL : setupSql;
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable — fall back to opening the SQL as a text file.
      const url = URL.createObjectURL(new Blob([sql], { type: 'text/plain' }));
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  };
  if (policyIssue) {
    return (
      <div className="screen-center">
        <div className="panel" style={{ padding: 28, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="title">One tiny database fix</div>
          <div className="subtitle">
            Your tables and your data are <b>all fine</b> — this is not a setup problem.
            Two security rules in the database are buggy: one loops forever
            (<i>infinite recursion detected in policy</i>) and one collides with a
            function output name (<i>column reference world_id is ambiguous</i>). That is
            exactly why running the schema SQL again never helped — and why the world
            would not load. The small fix below replaces those two rules in seconds; your
            world and all progress stay untouched.
          </div>
          <ol style={{ fontSize: 14, lineHeight: 1.7, paddingLeft: 20, color: '#e8dcc8' }}>
            <li>Open your Supabase dashboard → <b>SQL Editor</b></li>
            <li>Copy the small <b>policy fix SQL</b> below and paste it there</li>
            <li>Press <b>Run</b>, then come back and press <b>Retry connection</b></li>
          </ol>
          <button className="btn" onClick={copySql}>{copied ? 'Copied!' : 'Copy policy fix SQL'}</button>
          <button className="btn ghost" onClick={onRetry}>Retry connection</button>
          <div className="subtitle" style={{ fontSize: 11 }}>
            The same script is also at <code>supabase/migrations/002_fix_rls_and_rpcs.sql</code> in the repository.
          </div>
        </div>
      </div>
    );
  }
  if (permissionIssue) {
    return (
      <div className="screen-center">
        <div className="panel" style={{ padding: 28, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="title">Almost there — permissions fix</div>
          <div className="subtitle">
            Good news: your tables <b>already exist</b>. Supabase just hasn't granted the
            <b> anon</b> / <b>authenticated</b> roles access to them yet — this happens when
            tables are created from the SQL Editor. That is why the game still shows this screen.
          </div>
          <ol style={{ fontSize: 14, lineHeight: 1.7, paddingLeft: 20, color: '#e8dcc8' }}>
            <li>Open your Supabase dashboard → <b>SQL Editor</b></li>
            <li>Copy the small <b>permissions fix SQL</b> below and paste it there</li>
            <li>Press <b>Run</b>, then come back and retry</li>
          </ol>
          <button className="btn" onClick={copySql}>{copied ? 'Copied!' : 'Copy permissions fix SQL'}</button>
          <button className="btn ghost" onClick={onRetry}>Retry connection</button>
          <div className="subtitle" style={{ fontSize: 11 }}>
            The same script is also at <code>supabase/migrations/002_grants.sql</code> in the repository.
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="screen-center">
      <div className="panel" style={{ padding: 28, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="title">One-time database setup</div>
        <div className="subtitle">
          Evernest needs its tables in your Supabase project. Missing: <b>{missing.join(', ')}</b>
        </div>
        <ol style={{ fontSize: 14, lineHeight: 1.7, paddingLeft: 20, color: '#e8dcc8' }}>
          <li>Open your Supabase dashboard → <b>SQL Editor</b></li>
          <li>Copy the full schema SQL below and paste it there</li>
          <li>Press <b>Run</b>, then come back and retry</li>
        </ol>
        <button className="btn" onClick={copySql}>{copied ? 'Copied!' : 'Copy schema SQL'}</button>
        <button className="btn ghost" onClick={onRetry}>Retry connection</button>
        <div className="subtitle" style={{ fontSize: 11 }}>
          The SQL is also at <code>supabase/migrations/001_init.sql</code> in the repository.
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- auth
export function AuthScreen({ onAuthed, onBack }: { onAuthed: () => void; onBack: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        const err = await api.signIn(email, password);
        if (err) setError(err);
        else onAuthed();
      } else {
        const err = await api.signUp(email, password, name.trim() || 'Player');
        if (err) setError(err);
        else {
          const session = await api.getSession();
          if (session) onAuthed();
          else {
            setNotice('Confirmation email sent! Confirm your address, then sign in here.');
            setMode('signin');
          }
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen-center">
      <div className="panel menu-card" style={{ minWidth: 360 }}>
        <Icons.heart />
        <div className="title">{mode === 'signin' ? 'Welcome back' : 'Begin your story'}</div>
        <div className="menu-tag">your private world for two</div>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 10, width: 300 }}>
          {mode === 'signup' && (
            <input className="field" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
          )}
          <input className="field" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input className="field" type="password" placeholder="Password (6+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} />
          {error && <div className="error-text">{error}</div>}
          {notice && <div className="ok-text">{notice}</div>}
          <button className="btn" disabled={busy} type="submit">{mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        </form>
        <button className="btn ghost" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? 'New here? Create an account' : 'Already have a nest? Sign in'}
        </button>
        <button className="btn ghost small" onClick={onBack}>Back</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- character creator
const HAIR_STYLES = ['long', 'short', 'ponytail', 'bun'] as const;
const HAIR_COLORS = [0x6b4a3a, 0x3d3a45, 0xe56b8a, 0xd9a05c, 0x9fb8a8, 0x6c7bd9, 0xc0625e, 0xf6e7d7];
const SKINS = [0xffe0c4, 0xf2c98a, 0xe0a879, 0x9c6b4a];
const EYE_COLORS = [0x5a4632, 0x39506b, 0x4a7a5a, 0x8a4a6b];
const OUTFIT_COLORS = [0xf2a6b8, 0x9fd8d8, 0xffd98a, 0x9fe0a8, 0xc9b6ff, 0xff9a76, 0x9fc8e8, 0xf6e7d7];
const ACCENTS = [0xffd98a, 0xffe1e8, 0xcfe0ff, 0xd8f0d8];
const ACCESSORIES = ['none', 'flower', 'glasses', 'ribbon', 'beanie'] as const;

function hex(c: number): string {
  return '#' + c.toString(16).padStart(6, '0');
}

function ChibiPreview({ ap }: { ap: PlayerAppearance }) {
  const hair = hex(ap.hairColor);
  return (
    <svg width={120} height={150} viewBox="0 0 120 150" style={{ display: 'block' }}>
      <ellipse cx="60" cy="140" rx="26" ry="6" fill="rgba(0,0,0,0.25)" />
      {ap.outfitStyle === 'dress' ? (
        <polygon points={`40,88 80,88 92,124 28,124`} fill={hex(ap.outfitColor)} />
      ) : (
        <rect x="44" y="86" width="32" height="34" rx="10" fill={hex(ap.outfitColor)} />
      )}
      <rect x="34" y={ap.outfitStyle === 'dress' ? 124 : 120} width="10" height="16" rx="5" fill={hex(ap.skin)} />
      <rect x="76" y={ap.outfitStyle === 'dress' ? 124 : 120} width="10" height="16" rx="5" fill={hex(ap.skin)} />
      {ap.hair === 'long' && <ellipse cx="60" cy="70" rx="30" ry="32" fill={hair} />}
      {ap.hair === 'ponytail' && <ellipse cx="84" cy="80" rx="9" ry="18" fill={hair} />}
      {ap.hair === 'bun' && <circle cx="60" cy="38" r="14" fill={hair} />}
      <circle cx="60" cy="62" r="24" fill={hex(ap.skin)} />
      {ap.hair !== 'bun' && <ellipse cx="60" cy="48" rx="26" ry="14" fill={hair} />}
      <circle cx="52" cy="62" r="5.5" fill="#fff" />
      <circle cx="68" cy="62" r="5.5" fill="#fff" />
      <circle cx="52" cy="63" r="3.4" fill={hex(ap.eyeColor)} />
      <circle cx="68" cy="63" r="3.4" fill={hex(ap.eyeColor)} />
      <circle cx="51" cy="60" r="1.2" fill="#fff" />
      <circle cx="67" cy="60" r="1.2" fill="#fff" />
      <circle cx="45" cy="70" r="3.4" fill="rgba(255,150,130,0.45)" />
      <circle cx="75" cy="70" r="3.4" fill="rgba(255,150,130,0.45)" />
      <rect x="57" y="72" width="6" height="2.5" rx="1.2" fill="#d98a7a" />
      {ap.accessory === 'flower' && <circle cx="80" cy="40" r="6" fill="#f78fb3" />}
      {ap.accessory === 'ribbon' && <polygon points="74,36 90,30 88,44" fill="#ff6b8a" />}
      {ap.accessory === 'beanie' && <path d="M36 50 Q60 26 84 50 L84 44 Q60 22 36 44 Z" fill="#5a8fd8" />}
      {ap.accessory === 'glasses' && (
        <g stroke="#4a3a52" strokeWidth="2.4" fill="none">
          <circle cx="52" cy="62" r="7.5" />
          <circle cx="68" cy="62" r="7.5" />
          <line x1="59.5" y1="62" x2="60.5" y2="62" />
        </g>
      )}
    </svg>
  );
}

export function CharacterCreator({ initial, onDone }: { initial?: Partial<PlayerAppearance>; onDone: () => void }) {
  const [ap, setAp] = useState<PlayerAppearance>({
    hair: initial?.hair ?? 'long',
    hairColor: initial?.hairColor ?? HAIR_COLORS[0],
    skin: initial?.skin ?? SKINS[0],
    eyeColor: initial?.eyeColor ?? EYE_COLORS[0],
    outfitColor: initial?.outfitColor ?? OUTFIT_COLORS[0],
    outfitStyle: initial?.outfitStyle ?? 'dress',
    accentColor: initial?.accentColor ?? ACCENTS[0],
    accessory: initial?.accessory ?? 'none',
  });
  const [name, setName] = useState(store.profile?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.updateAppearance(ap);
      if (name.trim()) {
        const s = await api.getSession();
        if (s) await api.sb().from('profiles').update({ display_name: name.trim() }).eq('id', s.user.id);
      }
      if (store.profile) {
        store.profile = { ...store.profile, appearance: ap, name: name.trim() || store.profile.name };
      }
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const Swatches = ({ list, value, onPick }: { list: number[]; value: number; onPick: (c: number) => void }) => (
    <div className="opt-row">
      {list.map((c) => (
        <div key={c} className={`swatch ${value === c ? 'sel' : ''}`} style={{ background: hex(c) }} onClick={() => { onPick(c); audio.sfx('ui'); }} />
      ))}
    </div>
  );

  return (
    <div className="screen-center">
      <div className="panel" style={{ padding: 24, display: 'flex', gap: 26, maxWidth: 720 }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div className="title">Who are you?</div>
          <div style={{ background: 'rgba(255,246,234,0.08)', borderRadius: 16, padding: 10 }}>
            <ChibiPreview ap={ap} />
          </div>
          <input className="field" style={{ width: 160 }} placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
        </div>
        <div style={{ flex: 1 }}>
          <div className="subtitle">Hair style</div>
          <div className="opt-row">
            {HAIR_STYLES.map((h) => (
              <button key={h} className={`opt-btn ${ap.hair === h ? 'sel' : ''}`} onClick={() => setAp({ ...ap, hair: h })}>{h}</button>
            ))}
          </div>
          <div className="subtitle">Hair color</div>
          <Swatches list={HAIR_COLORS} value={ap.hairColor} onPick={(c) => setAp({ ...ap, hairColor: c })} />
          <div className="subtitle">Skin</div>
          <Swatches list={SKINS} value={ap.skin} onPick={(c) => setAp({ ...ap, skin: c })} />
          <div className="subtitle">Eyes</div>
          <Swatches list={EYE_COLORS} value={ap.eyeColor} onPick={(c) => setAp({ ...ap, eyeColor: c })} />
          <div className="subtitle">Outfit</div>
          <div className="opt-row">
            <button className={`opt-btn ${ap.outfitStyle === 'dress' ? 'sel' : ''}`} onClick={() => setAp({ ...ap, outfitStyle: 'dress' })}>dress</button>
            <button className={`opt-btn ${ap.outfitStyle === 'pants' ? 'sel' : ''}`} onClick={() => setAp({ ...ap, outfitStyle: 'pants' })}>pants</button>
          </div>
          <Swatches list={OUTFIT_COLORS} value={ap.outfitColor} onPick={(c) => setAp({ ...ap, outfitColor: c })} />
          <div className="subtitle">Accent</div>
          <Swatches list={ACCENTS} value={ap.accentColor} onPick={(c) => setAp({ ...ap, accentColor: c })} />
          <div className="subtitle">Accessory</div>
          <div className="opt-row">
            {ACCESSORIES.map((a) => (
              <button key={a} className={`opt-btn ${ap.accessory === a ? 'sel' : ''}`} onClick={() => setAp({ ...ap, accessory: a })}>{a}</button>
            ))}
          </div>
          {error && <div className="error-text">{error}</div>}
          <button className="btn" style={{ width: '100%' }} disabled={busy} onClick={save}>Save & continue</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- world hub
const ACTIVE_WORLD_KEY = 'evernest.activeWorld';

// Same stamp as the menu layer (kept local to avoid an import cycle).
function hubBuildStamp(): string {
  try {
    return new Date(__APP_BUILD__).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'dev';
  }
}

export function WorldHub({ onEnterWorld, onLogout }: { onEnterWorld: (worldId: string) => void; onLogout: () => void }) {
  const [world, setWorld] = useState<api.WorldRow | null | 'loading'>('loading');
  const [name, setName] = useState('Our Nest');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    void (async () => {
      try {
        const worlds = await api.fetchMyWorlds();
        // Sticky: the world the user last chose (e.g. the partner's nest they
        // joined by code) wins, even when re-joining doesn't bump joined_at.
        let active: api.WorldRow | null = null;
        try {
          const saved = localStorage.getItem(ACTIVE_WORLD_KEY);
          if (saved) active = worlds.find((w) => w.id === saved) ?? null;
        } catch {
          /* private mode */
        }
        setWorld(active ?? worlds[0] ?? null);
      } catch {
        setWorld(null);
      }
    })();
  }, []);

  const choose = (w: api.WorldRow) => {
    setWorld(w);
    try {
      localStorage.setItem(ACTIVE_WORLD_KEY, w.id);
    } catch {
      /* private mode */
    }
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      choose(await api.createWorld(name.trim() || 'Our Nest'));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const joined = await api.joinWorld(code);
      choose(joined);
      setCode('');
      // Go STRAIGHT into the world. Previously a successful code join landed
      // back on the hub with another button to find, which read as "it didn't
      // join" — especially since the old screen showed no confirmation at all.
      // If connecting fails, the connect-state error handler shows the reason
      // and bounces back to this hub with the joined world still selected.
      onEnterWorld(joined.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (world === 'loading') {
    return <div className="screen-center"><div className="panel menu-card"><div className="subtitle">opening the door…</div></div></div>;
  }

  return (
    <div className="screen-center">
      <div className="panel menu-card" style={{ minWidth: 380 }}>
        <Icons.nest />
        <div className="title">{world ? world.name : 'Create or join a world'}</div>
        {world ? (
          <>
            <div className="subtitle">invite code</div>
            <div className="chip" style={{ fontSize: 22, letterSpacing: 4, fontWeight: 800 }}>{world.invite_code}</div>
            <div className="subtitle" style={{ fontSize: 12 }}>Share this code with your partner so they can join.</div>
            <button className="btn" style={{ minWidth: 220 }} onClick={() => onEnterWorld(world.id)}>Enter our world</button>
            <div className="subtitle" style={{ fontSize: 12, marginTop: 10 }}>— or move into your partner's nest —</div>
            <input
              className="field"
              style={{ width: 280 }}
              placeholder="Partner's invite code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={8}
            />
            <button className="btn ghost" style={{ width: 280 }} disabled={busy || code.trim().length < 6} onClick={join}>{busy ? 'Moving in…' : 'Join with code'}</button>
          </>
        ) : (
          <>
            <input className="field" style={{ width: 280 }} placeholder="World name" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn" style={{ width: 280 }} disabled={busy} onClick={create}>Create our world</button>
            <div className="subtitle">— or join with a code —</div>
            <input className="field" style={{ width: 280 }} placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} />
            <button className="btn ghost" style={{ width: 280 }} disabled={busy || code.length < 6} onClick={join}>{busy ? 'Moving in…' : 'Join with code'}</button>
          </>
        )}
        {error && <div className="error-text">{error}</div>}
        <div className="menu-links">
          <a className="link-btn" href="/how-to-play" target="_blank" rel="noreferrer">How to play</a>
        </div>
        <button className="btn ghost small" onClick={onLogout}>Log out</button>
        <div className="build-stamp">cozy full build · {hubBuildStamp()}</div>
      </div>
    </div>
  );
}
