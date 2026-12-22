import React, { useCallback, useEffect, useState } from 'react';
import { ALL_QUESTS, QUEST_MAP, MAIN_CHAIN_ORDER, type QuestDef } from '@evernest/shared';
import { bus, EV } from '../net/bus.js';
import { store, gameClient } from '../net/gameClient.js';
import { audio } from '../audio/engine.js';
import * as api from '../net/supabaseClient.js';
import { resetClock, gameTime } from '../util/worldClock.js';
import { AuthScreen, CharacterCreator, SetupScreen, WorldHub } from './Screens.js';
import {
  InventoryPanel, CraftingPanel, QuestPanel, ProgressPanel, TogetherPanel, JournalPanel, MapPanel, SettingsPanel, PausePanel, DecoratePanel, PhotoComposer,
} from './Panels.js';
import { MiniMap } from './MiniMap.js';
import { Icons } from './Icons.js';

export type Phase = 'boot' | 'menu' | 'auth' | 'setup' | 'character' | 'hub' | 'connecting' | 'game';

export function useGameTick(events: string[]): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const offs = events.map((e) => bus.on(e, () => setTick((t) => t + 1)));
    return () => offs.forEach((o) => o());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return tick;
}

interface Toast {
  id: number;
  kind: 'info' | 'success' | 'error';
  text: string;
}
interface DialogState {
  npcId: string;
  name: string;
  role: string;
  lines: string[];
  line: number;
}
type PanelId = 'inventory' | 'craft' | 'quests' | 'progress' | 'together' | 'journal' | 'map' | 'settings' | 'pause' | 'decorate' | null;

let toastId = 0;

export function App() {
  const [phase, setPhase] = useState<Phase>('boot');
  const [setupInfo, setSetupInfo] = useState<{ missing: string[]; permissionIssue: boolean; policyIssue: boolean } | null>(null);
  const [hasSession, setHasSession] = useState(false);
  const [panel, setPanel] = useState<PanelId>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [prompt, setPrompt] = useState<{ kind: string; id: string; label: string } | null>(null);
  const [partnerNear, setPartnerNear] = useState<{ name: string } | null>(null);
  const [connectState, setConnectState] = useState<{ state: string; detail?: string }>({ state: 'idle' });
  const [celebrate, setCelebrate] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [region, setRegion] = useState<string>('garden');
  const [newBuild, setNewBuild] = useState<number | null>(null);
  const tick = useGameTick([
    EV.SNAPSHOT, EV.INV, EV.QUESTS, EV.PLAYERS, EV.REGIONS, EV.NEARBY_CHANGED,
  ]);

  const pushToast = useCallback((t: { kind: 'info' | 'success' | 'error'; text: string }) => {
    const id = ++toastId;
    setToasts((list) => [...list.slice(-4), { id, ...t }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 3800);
  }, []);

  // ------------------------------------------------------------- boot
  useEffect(() => {
    void (async () => {
      const probe = await api.probeTables();
      if (!probe.ok) {
        setSetupInfo({ missing: probe.missing, permissionIssue: probe.permissionIssue, policyIssue: probe.policyIssue });
        setPhase('setup');
        return;
      }
      const session = await api.getSession();
      setHasSession(!!session);
      if (!session) {
        setPhase('menu');
        return;
      }
      const profile = await api.fetchOwnProfile();
      if (!profile || !profile.appearance) {
        setPhase('character');
        return;
      }
      store.profile = { id: profile.id, name: profile.display_name, appearance: profile.appearance };
      setPhase('hub');
    })();
  }, []);

  // ------------------------------------------------------------- server events
  useEffect(() => {
    const offs = [
      bus.on(EV.TOAST, pushToast),
      bus.on(EV.SNAPSHOT, () => {
        // Remember that this tab has a live room, so the fresh-build guard
        // below never yanks a player out of the world mid-session.
        try { sessionStorage.setItem('evernest.inGame', '1'); } catch { /* private mode */ }
        setPhase('game');
      }),
      bus.on(EV.NPC_DIALOG, (d: { npcId: string; name: string; role: string; lines: string[] }) => {
        setDialog({ ...d, line: 0 });
      }),
      bus.on(EV.GAME_READY, (r: { region: string }) => { setRegion(r.region); setPrompt(null); }),
      bus.on(EV.NEARBY_CHANGED, (p) => setPrompt(p)),
      bus.on(EV.CONNECT_STATE, (s) => {
        setConnectState(s);
        if (s.state === 'error') {
          if (s.detail) pushToast({ kind: 'error', text: s.detail });
          setPhase((p) => (p === 'connecting' ? 'hub' : p));
        }
      }),
      bus.on(EV.QUEST_DONE, (m: { title: string }) => {
        setCelebrate(m.title);
        audio.sfx('chime');
        setTimeout(() => setCelebrate(null), 3400);
      }),
      bus.on(EV.FATAL, (m: { message: string }) => pushToast({ kind: 'error', text: m.message })),
      bus.on('ph:photo', (src: string) => setPhoto(src)),
      bus.on(EV.SPOT_NEAR, (s: { kind: string }) => {
        if (s.kind === 'photo') return;
        pushToast({ kind: 'success', text: 'A lovely moment together…' });
      }),
    ];
    return () => offs.forEach((o) => o());
  }, [pushToast]);

  // partner proximity pill
  useEffect(() => {
    // Never treat our own session as the partner (the server echoes our join)
    const p = [...store.players.values()].find((pl) => pl.region === region && pl.sessionId !== store.sessionId);
    setPartnerNear(p ? { name: p.name } : null);
  }, [tick, region]);

  // keyboard shortcuts
  useEffect(() => {
    if (phase !== 'game') return;
    const onKey = (e: KeyboardEvent) => {
      if (dialog) return;
      const k = e.key.toLowerCase();
      if (k === 'escape') setPanel((p) => (p ? null : 'pause'));
      if (k === 'i') setPanel((p) => (p === 'inventory' ? null : 'inventory'));
      if (k === 'c') setPanel((p) => (p === 'craft' ? null : 'craft'));
      if (k === 'q') setPanel((p) => (p === 'quests' ? null : 'quests'));
      if (k === 'p') setPanel((p) => (p === 'progress' ? null : 'progress'));
      if (k === 't') setPanel((p) => (p === 'together' ? null : 'together'));
      if (k === 'j') setPanel((p) => (p === 'journal' ? null : 'journal'));
      if (k === 'm') setPanel((p) => (p === 'map' ? null : 'map'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, dialog]);

  // ------------------------------------------------------------- actions
  const enterWorld = useCallback(() => {
    resetClock();
    bus.emit(EV.START_GAME, { region: 'garden' });
    setRegion('garden');
    setPhase('game');
  }, []);

  const connectWorld = useCallback(async (worldId: string) => {
    setConnectState({ state: 'idle' });
    setPhase('connecting');
    try {
      await gameClient.connect(worldId);
      // Join handshake succeeded — actually START the Phaser world scene now.
      // Without this the React HUD renders over the still-running menu scene:
      // the join worked, the hub was left behind, yet the world never appears —
      // a "stuck" menu-with-HUD page right after "Enter our world" / "Join with code".
      enterWorld();
    } catch {
      // The CONNECT_STATE error handler already showed a toast and bounced us
      // out of the connecting screen; this just guarantees we end up on the hub.
      setPhase('hub');
    }
  }, [enterWorld]);

  // ------------------------------------------------------------- fresh-build guard
  // A stale cached bundle made "join with code" look broken for days: the world
  // DID join, but the old client never started the scene. On boot ask the host
  // for version.json (no-store) and, if a newer build shipped and this tab has
  // no live room, reload exactly once to pick it up. While in a room, show a
  // banner instead of interrupting the session.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(`/version.json?cb=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const v = (await res.json()) as { build?: number };
        if (typeof v?.build !== 'number' || typeof __APP_BUILD__ !== 'number' || v.build <= __APP_BUILD__) return;
        let inGame = false;
        let reloaded = '';
        try {
          inGame = sessionStorage.getItem('evernest.inGame') === '1';
          reloaded = sessionStorage.getItem('evernest.reloadFor') ?? '';
        } catch { /* private mode */ }
        if (!inGame && reloaded !== String(v.build)) {
          try { sessionStorage.setItem('evernest.reloadFor', String(v.build)); } catch { /* private mode */ }
          window.location.reload();
          return;
        }
        if (!cancelled) setNewBuild(v.build);
      } catch { /* dev mode or offline — nothing to check */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const logout = useCallback(async () => {
    gameClient.leave();
    await api.signOut();
    bus.emit('ph:to_menu');
    try { sessionStorage.removeItem('evernest.inGame'); } catch { /* private mode */ }
    setHasSession(false);
    setPanel(null);
    setPhase('menu');
  }, []);

  // ------------------------------------------------------------- render
  if (phase === 'boot') {
    return <div className="screen-center"><div className="panel menu-card"><div className="menu-logo">Evernest</div><div className="subtitle">waking the world up…</div></div></div>;
  }

  if (phase === 'setup') {
    return <SetupScreen missing={setupInfo?.missing ?? []} permissionIssue={setupInfo?.permissionIssue ?? false} policyIssue={setupInfo?.policyIssue ?? false} onRetry={() => window.location.reload()} />;
  }

  if (phase === 'menu') {
    return (
      <MenuLayer
        onPlay={async () => {
          audio.resume();
          if (hasSession) {
            const profile = await api.fetchOwnProfile();
            if (!profile || !profile.appearance) setPhase('character');
            else {
              store.profile = { id: profile.id, name: profile.display_name, appearance: profile.appearance };
              setPhase('hub');
            }
          } else setPhase('auth');
        }}
      />
    );
  }

  if (phase === 'auth') {
    return (
      <AuthScreen
        onAuthed={async () => {
          setHasSession(true);
          const profile = await api.fetchOwnProfile();
          if (!profile || !profile.appearance) setPhase('character');
          else {
            store.profile = { id: profile.id, name: profile.display_name, appearance: profile.appearance };
            setPhase('hub');
          }
        }}
        onBack={() => setPhase('menu')}
      />
    );
  }

  if (phase === 'character') {
    return (
      <CharacterCreator
        initial={(store.profile?.appearance as never) ?? undefined}
        onDone={() => {
          if (store.profile) setPhase('hub');
          else setPhase('auth');
        }}
      />
    );
  }

  if (phase === 'hub') {
    return <WorldHub onEnterWorld={(wid) => void connectWorld(wid)} onLogout={logout} />;
  }

  if (phase === 'connecting') {
    return (
      <div className="screen-center">
        <div className="panel menu-card">
          <Icons.nest />
          <div className="title">Entering {store.worldName || 'our world'}…</div>
          <div className="subtitle">warming up the nest…</div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------- game HUD
  const worldDot = connectState.state === 'connected' ? 'ok' : connectState.state === 'reconnecting' || connectState.state === 'connecting' ? 'warn' : 'bad';
  // NOTE: no useMemo here — a hook placed after the early returns above made
  // React throw "rendered more hooks than the previous render" (#310) the moment
  // the phase became 'game', blanking the entire HUD and leaving only the canvas.
  const tracker = currentTracker();

  return (
    <>
      {newBuild != null && (
        <div className="update-banner">
          <span>A new version of Evernest just shipped — refresh to get it.</span>
          <button className="btn small" onClick={() => window.location.reload()}>Refresh</button>
        </div>
      )}
      <HudTop worldName={store.worldName} dot={worldDot} region={region} onRegion={(r) => setRegion(r)} onPanel={setPanel} onPhoto={() => bus.emit(EV.PHOTO_TAKE)} />
      {tracker && !panel && (
        <div className="panel quest-tracker">
          <div className="q-title">{tracker.title}</div>
          <div className="q-step">{tracker.step}</div>
          {tracker.counts && <div className="q-counts">{tracker.counts}</div>}
        </div>
      )}
      {prompt && !panel && !dialog && <div className="prompt-pill">[E] {prompt.label}</div>}
      {partnerNear && !panel && (
        <div className="partner-pill">
          <span className="chip">{partnerNear.name} is here</span>
          <button className="btn small" onClick={() => gameClient.sendAction('interact', { kind: 'hug' })}>Hug</button>
          <button className="btn small" onClick={() => gameClient.sendAction('interact', { kind: 'handhold' })}>Hold hands</button>
          <button className="btn small" onClick={() => setPanel('inventory')}>Give gift</button>
        </div>
      )}
      {dialog && <NpcDialog dialog={dialog} onLine={(line) => setDialog({ ...dialog, line })} onClose={() => setDialog(null)} />}
      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>
        ))}
      </div>
      {celebrate && (
        <div className="celebrate">
          <div className="big">Quest complete!</div>
          <div className="subtitle">{celebrate}</div>
        </div>
      )}
      {panel === 'inventory' && <InventoryPanel onClose={() => setPanel(null)} />}
      {panel === 'craft' && <CraftingPanel onClose={() => setPanel(null)} onToast={pushToast} />}
      {panel === 'quests' && <QuestPanel onClose={() => setPanel(null)} />}
      {panel === 'journal' && <JournalPanel onClose={() => setPanel(null)} onToast={pushToast} />}
      {panel === 'map' && <MapPanel onClose={() => setPanel(null)} region={region} />}
      {panel === 'progress' && <ProgressPanel onClose={() => setPanel(null)} onToast={pushToast} region={region} />}
      {panel === 'together' && <TogetherPanel onClose={() => setPanel(null)} region={region} onOpenInventory={() => setPanel('inventory')} partnerName={partnerNear?.name} onToast={pushToast} />}
      {panel === 'settings' && <SettingsPanel onClose={() => setPanel(null)} onLogout={logout} />}
      {panel === 'pause' && <PausePanel onClose={() => setPanel(null)} onOpen={(p) => setPanel(p)} onLogout={logout} />}
      {panel === 'decorate' && <DecoratePanel onClose={() => setPanel(null)} region={region} onToast={pushToast} />}
      {photo && <PhotoComposer src={photo} onClose={() => setPhoto(null)} onToast={pushToast} />}
    </>
  );
}

function currentTracker(): { title: string; step: string; counts?: string } | null {
  for (const qid of MAIN_CHAIN_ORDER) {
    const def = QUEST_MAP[qid];
    const q = store.quests[qid];
    if (q?.started && !q.done) {
      const stepDef = def.steps[Math.min(q.step, def.steps.length - 1)];
      const counts = Object.entries(q.counts ?? {})
        .map(([item, n]) => `${item} ${n}/${stepDef.gather?.[item] ?? 0}`)
        .join(' · ');
      return { title: def.title, step: `${q.step + 1}/${def.steps.length} — ${stepDef.desc}`, counts: counts || undefined };
    }
    if (!q?.done) {
      return { title: `Next: ${def.title}`, step: `Talk to ${questNpcName(qid)} to begin` };
    }
  }
  for (const q of ALL_QUESTS) {
    const state = store.quests[q.id];
    if (state?.started && !state.done) {
      const stepDef = q.steps[Math.min(state.step, q.steps.length - 1)];
      return { title: q.title, step: stepDef.desc };
    }
  }
  return { title: 'Our story continues…', step: 'Explore, craft, and make memories together.' };
}

function questNpcName(qid: string): string {
  const def = QUEST_MAP[qid];
  return def?.npc ? npcDisplay(def.npc) : 'the locals';
}
const NPC_NAMES: Record<string, string> = { mira: 'Mira', oldpine: 'Old Pine', glowl: 'Glowl', coral: 'Captain Coral', luna: 'Luna' };
function npcDisplay(id: string): string {
  return NPC_NAMES[id] ?? id;
}

function HudTop(props: {
  worldName: string;
  dot: string;
  region: string;
  onRegion: (r: string) => void;
  onPanel: (p: PanelId) => void;
  onPhoto: () => void;
}) {
  const offs = React.useRef<(() => void)[]>([]);
  const [clock, setClock] = useState(gameTime().label);
  React.useEffect(() => {
    offs.current.push(bus.on(EV.START_GAME, () => props.onRegion('garden')));
    const t = setInterval(() => setClock(gameTime().label), 1000);
    return () => {
      offs.current.forEach((o) => o());
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  void offs;
  return (
    <>
      <div className="hud-top-left">
        <span className="chip">
          <span className={`connect-dot ${props.dot}`} />
          {props.worldName || 'Evernest'}
        </span>
        <span className="chip">{regionName(props.region)}</span>
        {props.region !== 'home' && <span className="chip clock-chip">🕑 {clock}</span>}
      </div>
      <nav className="action-bar" aria-label="Game menu">
        <button className="action-btn" title="Adventure map (M)" onClick={() => props.onPanel('map')}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M2.5 4.8 7.5 3l5 1.8 5-1.8v11.4l-5 1.8-5-1.8-5 1.8V4.8Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M7.5 3v12M12.5 4.8v12" stroke="currentColor" strokeWidth="1.2" /></svg>
          <span>Map</span>
        </button>
        <button className="action-btn" title="Build &amp; decorate our cottage" onClick={() => props.onPanel('decorate')}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M3 9.4 10 3.4l7 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /><path d="M4.6 9v7h10.8V9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M8.4 16v-4h3.2v4" stroke="currentColor" strokeWidth="1.3" /></svg>
          <span>Build</span>
        </button>
        <button className="action-btn" title="Crafting, inventory &amp; quests (P)" onClick={() => props.onPanel('progress')}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m10 1.8 2.3 4.9 5.2.7-3.8 3.7.9 5.3-4.6-2.5-4.6 2.5.9-5.3L2.5 7.4l5.2-.7L10 1.8Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
          <span>Progress</span>
        </button>
        <button className="action-btn" title="Moments together (T)" onClick={() => props.onPanel('together')}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 17s-6.4-4.2-7.6-8.2C1.6 5.9 3.3 3.6 5.8 3.6c1.7 0 3.1.9 4.2 2.3 1.1-1.4 2.5-2.3 4.2-2.3 2.5 0 4.2 2.3 3.4 5.2C16.4 12.8 10 17 10 17Z" fill="currentColor" opacity="0.9" /></svg>
          <span>Together</span>
        </button>
        <button className="action-btn" title="How to play — the game guide" onClick={() => window.open('/how-to-play', '_blank', 'noopener')}>
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 3.8h8.6a2 2 0 0 1 2 2V16a1.4 1.4 0 0 0-1.4-1.4H4a1.6 1.6 0 0 1-1.6-1.6V5.4A1.6 1.6 0 0 1 4 3.8Z" stroke="currentColor" strokeWidth="1.5" /><path d="M6 7h6M6 9.6h4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /></svg>
          <span>Guide</span>
        </button>
      </nav>
      <div className="hud-top-right">
        <MiniMap region={props.region} onOpen={() => props.onPanel('map')} />
        <div className="hud-icons-row">
          <button className="hud-icon" title="Take a photo of the moment" onClick={props.onPhoto}><Icons.camera /></button>
          <button className="hud-icon" title="Journal — memories (J)" onClick={() => props.onPanel('journal')}><Icons.letter /></button>
          <button className="hud-icon" title="Pause menu (Esc)" onClick={() => props.onPanel('pause')}><Icons.pause /></button>
        </div>
      </div>
    </>
  );
}

// ------------------------------------------------------------- NPC dialog with quest flow
function NpcDialog({ dialog, onLine, onClose }: { dialog: DialogState; onLine: (line: number) => void; onClose: () => void }) {
  useGameTick([EV.QUESTS, EV.INV]);
  const quest = npcQuestState(dialog.npcId);
  const last = dialog.line >= dialog.lines.length - 1;
  return (
    <div className="panel dialog">
      <div>
        <span className="npc-name">{dialog.name}</span>
        <span className="npc-role">{dialog.role}</span>
      </div>
      <div className="npc-line">{dialog.lines[dialog.line]}</div>
      {quest && (
        <div className={`quest-offer ${quest.kind}`}>
          {quest.kind === 'offer' && (
            <>
              <div className="qo-title">{quest.def.title}</div>
              <div className="qo-summary">{quest.def.summary}</div>
              <div className="qo-steps">
                {quest.def.steps.map((s, i) => (
                  <div key={i}>· {s.desc}</div>
                ))}
              </div>
              {quest.def.rewardUnlocks?.length ? (
                <div className="qo-reward">Rewards: new recipes &amp; surprises</div>
              ) : null}
              <button className="btn small" onClick={() => {
                gameClient.sendAction('questTalk', { npcId: dialog.npcId });
                onClose();
              }}>Accept quest</button>
            </>
          )}
          {quest.kind === 'progress' && (
            <>
              <div className="qo-title">{quest.def.title} — in progress</div>
              <div className="qo-summary">→ {quest.def.steps[Math.min(quest.step, quest.def.steps.length - 1)].desc}</div>
            </>
          )}
          {quest.kind === 'done' && <div className="qo-title">“Thank you for everything you two have made.”</div>}
        </div>
      )}
      <div className="dlg-actions">
        {!last ? (
          <button className="btn" onClick={() => onLine(dialog.line + 1)}>Next</button>
        ) : (
          <button className="btn" onClick={onClose}>See you!</button>
        )}
        <button className="btn ghost" onClick={onClose}>Skip</button>
      </div>
    </div>
  );
}

function npcQuestState(npcId: string): { kind: 'offer' | 'progress' | 'done'; def: QuestDef; step: number } | null {
  const quests = Object.values(QUEST_MAP).filter((q) => q.npc === npcId);
  if (!quests.length) return null;
  // prefer the earliest main-chain quest, then side quests
  quests.sort((a, b) => (a.chapter ?? 99) - (b.chapter ?? 99));
  for (const def of quests) {
    const state = store.quests[def.id];
    if (state?.started && !state.done) return { kind: 'progress', def, step: state.step };
    if (state?.done) continue;
    if (questAvailableLocally(def)) return { kind: 'offer', def, step: 0 };
  }
  const anyDone = quests.every((q) => store.quests[q.id]?.done);
  if (anyDone) return { kind: 'done', def: quests[0], step: 0 };
  return null;
}

function questAvailableLocally(def: QuestDef): boolean {
  if (store.quests[def.id]) return false;
  const idx = MAIN_CHAIN_ORDER.indexOf(def.id);
  if (idx >= 0) {
    for (let i = 0; i < idx; i++) if (!store.quests[MAIN_CHAIN_ORDER[i]]?.done) return false;
    return true;
  }
  return store.regions.includes(def.region);
}

const REGION_NAMES: Record<string, string> = {
  garden: 'Our Garden', home: 'Our Cottage', forest: 'Whispering Forest',
  valley: 'Mushroom Valley', seaside: 'Seaside Village', snow: 'Snowy Peaks',
};
function regionName(r: string): string {
  return REGION_NAMES[r] ?? r;
}

function MenuLayer({ onPlay }: { onPlay: () => void }) {
  return (
    <div className="screen-center" style={{ paddingTop: 220 }}>
      <div className="menu-card panel" style={{ marginTop: '26vh' }}>
        <div className="title">Welcome to Evernest</div>
        <div className="subtitle">A cozy world for two — explore, craft, and build a home together.</div>
        <button className="btn" style={{ minWidth: 200 }} onClick={onPlay}>Play</button>
        <div className="menu-links">
          <a className="link-btn" href="/how-to-play" target="_blank" rel="noreferrer">How to play — the full game guide</a>
        </div>
        <div className="subtitle" style={{ fontSize: 11 }}>WASD / arrows to move · Shift to run · Space to jump · E to interact</div>
        <div className="build-stamp">cozy full build · {buildStamp()}</div>
      </div>
    </div>
  );
}

// Human-readable build date from the vite-injected timestamp — a quick visual
// proof of freshness when someone wonders whether they are seeing the new build.
function buildStamp(): string {
  try {
    return new Date(__APP_BUILD__).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'dev';
  }
}

export { buildStamp };
