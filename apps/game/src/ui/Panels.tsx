import React, { useEffect, useState } from 'react';
import {
  ALL_QUESTS, FURNITURE_MAP, RECIPES, REGIONS, RESOURCE_MAP, ROOM_STYLES, QUEST_MAP, HOME_ROOMS, type RegionId,
} from '@evernest/shared';
import { bus, EV } from '../net/bus.js';
import { store, gameClient } from '../net/gameClient.js';
import { audio } from '../audio/engine.js';
import * as api from '../net/supabaseClient.js';
import { useGameTick } from './App.js';
import { Icons } from './Icons.js';
import { ItemIcon, itemLabel } from './ItemIcon.js';

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="panel sheet">
      <div className="row" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        <button className="btn ghost small" onClick={() => { audio.sfx('ui'); onClose(); }}>Close</button>
      </div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- inventory
export function InventoryPanel({ onClose }: { onClose: () => void }) {
  useGameTick([EV.INV, EV.PERSONAL]);
  const [tab, setTab] = useState<'personal' | 'shared'>('personal');
  const shared = Object.entries(store.inventory).filter(([, n]) => n > 0);
  const mine = Object.entries(store.personalMine).filter(([, n]) => n > 0);
  const entries = tab === 'personal' ? mine : shared;
  const [gifting, setGifting] = useState<string | null>(null);

  const row = ([id, n]: [string, number]) => {
    const res = RESOURCE_MAP[id];
    const furn = FURNITURE_MAP[id];
    const isTool = ['basket', 'watering_can', 'fishing_rod'].includes(id);
    const isStyle = ROOM_STYLES.some((s) => s.id === id);
    return (
      <div key={`${tab}-${id}`} className="card inv-card">
        <div className="row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ItemIcon id={id} size={46} />
            <div>
              <div className="item-name">{itemLabel(id)}</div>
              <div className="item-desc">{res?.desc ?? furn?.desc ?? (isTool ? 'A useful tool for your adventures.' : isStyle ? 'A decoration style for your rooms.' : '')}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="chip">x{n}</span>
            {furn && (
              <button className="btn small" onClick={() => {
                bus.emit(EV.DECORATE_MODE, { active: false });
                setTimeout(() => bus.emit(EV.DECORATE_MODE, { active: true, mode: 'place', item: id }), 30);
                onClose();
              }}>Place</button>
            )}
            {!furn && !isTool && !isStyle && tab === 'personal' && (
              <button className="btn ghost small" onClick={() => setGifting(gifting === id ? null : id)}>Gift</button>
            )}
          </div>
        </div>
        {gifting === id && (
          <div style={{ marginTop: 8 }}>
            <button className="btn small" onClick={() => { gameClient.sendAction('gift', { item: id }); setGifting(null); }}>
              Send this with love
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <Sheet title="Inventory" onClose={onClose}>
      <div className="tab-row">
        <button className={`tab ${tab === 'personal' ? 'on' : ''}`} onClick={() => setTab('personal')}>
          Personal {mine.length > 0 && <span className="tab-count">{mine.length}</span>}
        </button>
        <button className={`tab ${tab === 'shared' ? 'on' : ''}`} onClick={() => setTab('shared')}>
          Shared {shared.length > 0 && <span className="tab-count">{shared.length}</span>}
        </button>
      </div>
      <div className="item-desc" style={{ marginBottom: 8 }}>
        {tab === 'personal'
          ? 'Things you gathered and made yourself. Gift them to your partner!'
          : 'The shared storage — crafting and decorating use personal items first, then these.'}
      </div>
      {entries.length === 0 && <div className="subtitle">Nothing here yet — go explore and gather!</div>}
      {entries.map(row)}
    </Sheet>
  );
}

// ---------------------------------------------------------------- crafting
export function CraftingPanel({ onClose, onToast }: { onClose: () => void; onToast: (t: { kind: 'info' | 'success' | 'error'; text: string }) => void }) {
  useGameTick([EV.INV, EV.PERSONAL, EV.UNLOCKS]);
  const has = (id: string) => (store.personalMine[id] ?? 0) + (store.inventory[id] ?? 0);
  const isUnlocked = (recipeId: string) => {
    const r = RECIPES.find((x) => x.id === recipeId)!;
    return !r.unlockedBy || store.quests[r.unlockedBy]?.done || store.unlocks.includes(r.unlockedBy);
  };
  return (
    <Sheet title="Crafting" onClose={onClose}>
      {RECIPES.map((r) => {
        const unlocked = isUnlocked(r.id);
        const canAfford = Object.entries(r.cost).every(([item, need]) => has(item) >= need);
        const resultName = FURNITURE_MAP[r.result]?.name ?? ROOM_STYLES.find((s) => s.id === r.result)?.name ?? r.result.replace(/_/g, ' ');
        return (
          <div key={r.id} className={`card craft-card ${!unlocked ? 'dim' : ''}`}>
            <div className="row">
              <div className="craft-head">
                <ItemIcon id={r.result} size={56} />
                <div>
                  <div className="item-name">{resultName}</div>
                  <div className="item-desc">{r.desc}</div>
                </div>
              </div>
              <button
                className="btn small"
                disabled={!unlocked || !canAfford}
                onClick={() => {
                  gameClient.sendAction('craft', { recipeId: r.id });
                  onToast({ kind: 'success', text: `Crafting ${resultName}…` });
                }}
              >
                Craft
              </button>
            </div>
            <div className="cost-line">
              {Object.entries(r.cost).map(([item, need]) => (
                <span key={item} className={`cost-chip ${has(item) >= need ? 'cost-ok' : 'cost-miss'}`}>
                  <ItemIcon id={item} size={22} />
                  {itemLabel(item)} {Math.min(has(item), need)}/{need}
                </span>
              ))}
            </div>
            {!unlocked && <div className="item-desc" style={{ marginTop: 4 }}>Discovered through the story…</div>}
          </div>
        );
      })}
    </Sheet>
  );
}

// ---------------------------------------------------------------- quests
export function QuestPanel({ onClose }: { onClose: () => void }) {
  useGameTick([EV.QUESTS, EV.QUEST_DONE]);
  const has = (id: string) => store.inventory[id] ?? 0;
  return (
    <Sheet title="Quest Journal" onClose={onClose}>
      {ALL_QUESTS.map((q) => {
        const state = store.quests[q.id];
        const active = state?.started && !state.done;
        const current = state ? Math.min(state.step, q.steps.length - 1) : 0;
        const counts = state?.counts ?? {};
        return (
          <div key={q.id} className={`card ${!state?.started && !MAIN_ACTIVE(q.id) ? 'dim' : ''}`}>
            <div className="row">
              <div className="item-name">{q.title}</div>
              <span className="chip">{state?.done ? 'done' : active ? 'active' : 'upcoming'}</span>
            </div>
            <div className="item-desc">{q.summary}</div>
            {state?.started && !state.done && (
              <div style={{ marginTop: 6 }}>
                <div className="item-name" style={{ fontSize: 12.5 }}>
                  → {q.steps[current].desc}
                </div>
                {q.steps[current].gather && (
                  <div className="q-counts" style={{ fontSize: 11.5, color: '#c9b8d8' }}>
                    {Object.entries(q.steps[current].gather!).map(([item, need]) => (
                      <span key={item} style={{ marginRight: 8 }}>
                        {RESOURCE_MAP[item]?.name ?? item}: {Math.min(counts[item] ?? 0, need)}/{need}
                      </span>
                    ))}
                  </div>
                )}
                {q.steps[current].withPartner && <div className="item-desc">best shared together — but you can wish alone</div>}
              </div>
            )}
            {state?.done && <div className="ok-text" style={{ marginTop: 4 }}>Completed — rewards granted.</div>}
          </div>
        );
      })}
      <div className="subtitle" style={{ fontSize: 11 }}>
        Owned resources update the counters automatically. {(Object.entries(store.inventory).filter(([, n]) => n > 0).map(([id, n]) => `${RESOURCE_MAP[id]?.name ?? id} x${n}`)).slice(0, 4).join(' · ')} {has('wood') ? '' : ''}
      </div>
    </Sheet>
  );
}

function MAIN_ACTIVE(qid: string): boolean {
  // main quests are sequential; side quests show when their region is unlocked
  const def = QUEST_MAP[qid];
  if (def.rewardRegions) return true;
  const state = store.quests[qid];
  if (state) return true;
  return store.regions.includes(def.region);
}

// ---------------------------------------------------------------- journal
export function JournalPanel({ onClose, onToast }: { onClose: () => void; onToast: (t: { kind: 'info' | 'success' | 'error'; text: string }) => void }) {
  const [memories, setMemories] = useState<import('@evernest/shared').MemoryEntry[] | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setMemories(await api.fetchMemories());
    } catch (err) {
      onToast({ kind: 'error', text: `Journal unavailable: ${(err as Error).message}` });
      setMemories([]);
    }
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveNote = async () => {
    if (!title.trim() && !body.trim()) return;
    setBusy(true);
    try {
      await api.addMemory({ kind: 'note', title: title.trim() || 'A little note', body: body.trim() });
      setTitle('');
      setBody('');
      await load();
      onToast({ kind: 'success', text: 'Saved to your journal.' });
    } catch (err) {
      onToast({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Our Memory Journal" onClose={onClose}>
      <div className="card">
        <div className="item-name">Write a memory</div>
        <input className="field" style={{ marginTop: 8 }} placeholder="Title (e.g. First picnic!)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
        <textarea className="field" style={{ marginTop: 8, minHeight: 60, resize: 'vertical' }} placeholder="What happened today…" value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} />
        <button className="btn small" style={{ marginTop: 8 }} disabled={busy} onClick={saveNote}>Save memory</button>
      </div>
      {memories === null && <div className="subtitle">reading old pages…</div>}
      {memories?.length === 0 && <div className="subtitle">No memories yet. Take photos and write notes as you play!</div>}
      {memories?.map((m) => (
        <div key={m.id} className="card">
          <div className="item-name">{m.title}</div>
          {m.photo && <img className="photo-img" style={{ marginTop: 6 }} src={m.photo} alt={m.title} />}
          {m.body && <div className="item-desc" style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div>}
          <div className="item-desc" style={{ marginTop: 4 }}>— {m.authorName}, {new Date(m.createdAt).toLocaleDateString()}</div>
        </div>
      ))}
    </Sheet>
  );
}

// ---------------------------------------------------------------- map
const MAP_SPOTS: { id: RegionId; left: string; top: string; emoji: string }[] = [
  { id: 'snow', left: '10%', top: '6%', emoji: '❄️' },
  { id: 'forest', left: '72%', top: '4%', emoji: '🌲' },
  { id: 'home', left: '44%', top: '38%', emoji: '🏡' },
  { id: 'seaside', left: '6%', top: '72%', emoji: '🌊' },
  { id: 'valley', left: '70%', top: '70%', emoji: '🍄' },
];

export function MapPanel({ onClose, region }: { onClose: () => void; region: string }) {
  useGameTick([EV.REGIONS]);
  const travel = (r: RegionId) => {
    bus.emit(EV.TRAVEL, { region: r });
    onClose();
  };
  return (
    <Sheet title="Adventure Map" onClose={onClose}>
      <div className="adventure-map">
        <div className="map-sea" />
        <div className="map-island" />
        <div className="map-path" />
        {MAP_SPOTS.map((spot) => {
          const r = REGIONS.find((x) => x.id === spot.id)!;
          const unlocked = store.regions.includes(r.id);
          const here = r.id === region;
          return (
            <button
              key={r.id}
              className={`map-pin ${here ? 'here' : ''} ${!unlocked ? 'locked' : ''}`}
              style={{ left: spot.left, top: spot.top }}
              onClick={() => unlocked && !here && travel(r.id)}
              title={unlocked ? r.desc : 'Still hidden beyond the story…'}
            >
              <span className="map-pin-emoji">{unlocked ? spot.emoji : '❓'}</span>
              <span className="map-pin-label">{r.name}{here ? ' — you are here' : ''}</span>
              {unlocked && !here && <span className="map-pin-go">Travel</span>}
            </button>
          );
        })}
      </div>
      <div className="card">
        <div className="item-name">Discoveries ({store.discoveries.length})</div>
        <div className="item-desc">{store.discoveries.length ? store.discoveries.map((d) => d.replace(/_/g, ' ')).join(' · ') : 'Explore to find secrets.'}</div>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- settings & pause
export function SettingsPanel({ onClose, onLogout }: { onClose: () => void; onLogout: () => void }) {
  const [vols, setVols] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('evernest_volumes') ?? '{"music":0.5,"ambience":0.5,"sfx":0.7}');
    } catch {
      return { music: 0.5, ambience: 0.5, sfx: 0.7 };
    }
  });
  const setVol = (k: 'music' | 'ambience' | 'sfx', v: number) => {
    const next = { ...vols, [k]: v };
    setVols(next);
    audio.setVolume(k, v);
    localStorage.setItem('evernest_volumes', JSON.stringify(next));
  };
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="slider-row"><label>Music</label><input type="range" min={0} max={1} step={0.05} value={vols.music} onChange={(e) => setVol('music', Number(e.target.value))} /></div>
      <div className="slider-row"><label>Ambience</label><input type="range" min={0} max={1} step={0.05} value={vols.ambience} onChange={(e) => setVol('ambience', Number(e.target.value))} /></div>
      <div className="slider-row"><label>Sounds</label><input type="range" min={0} max={1} step={0.05} value={vols.sfx} onChange={(e) => setVol('sfx', Number(e.target.value))} /></div>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="item-name">How to play</div>
        <div className="item-desc">
          WASD / arrows move · Shift run · Space jump · E interact · I inventory · C craft · J journal · M map · Esc pause.
          Gather materials, craft furniture, decorate the cottage, follow the story, and make memories together.
        </div>
      </div>
      <button className="btn danger" onClick={onLogout}>Log out</button>
    </Sheet>
  );
}

export function PausePanel({ onClose, onOpen, onLogout }: { onClose: () => void; onOpen: (p: 'settings' | 'decorate' | 'map' | 'quests') => void; onLogout: () => void }) {
  return (
    <div className="screen-center">
      <div className="panel pause-list" style={{ padding: 24 }}>
        <div className="title">Paused</div>
        <div className="subtitle">The world waits warmly for you.</div>
        <button className="btn" onClick={onClose}>Resume</button>
        <button className="btn ghost" onClick={() => onOpen('settings')}>Settings & controls</button>
        <button className="btn ghost" onClick={() => onOpen('map')}>World map</button>
        <button className="btn ghost" onClick={() => onOpen('quests')}>Quests</button>
        <button className="btn ghost" onClick={() => onOpen('decorate')}>Decorate home</button>
        <button className="btn danger" onClick={onLogout}>Log out</button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- decorate
export function DecoratePanel({ onClose, region, onToast }: { onClose: () => void; region: string; onToast: (t: { kind: 'info' | 'success' | 'error'; text: string }) => void }) {
  useGameTick([EV.INV, EV.HOME]);
  const inHome = region === 'home';
  const furniture = Object.entries(store.inventory).filter(([id, n]) => n > 0 && FURNITURE_MAP[id]);
  const styles = Object.entries(store.inventory).filter(([id, n]) => n > 0 && ROOM_STYLES.some((s) => s.id === id));
  const [room, setRoom] = useState('living');

  const note = () => {
    if (!inHome) onToast({ kind: 'info', text: 'Step inside Our Cottage first — then place away!' });
  };
  return (
    <Sheet title="Decorate Our Home" onClose={onClose}>
      {!inHome && (
        <div className="card">
          <div className="item-name">You are outside</div>
          <div className="item-desc">Open the map and travel to <b>Our Cottage</b> to decorate. You can still browse here.</div>
          <div className="grid-2" style={{ marginTop: 8 }}>
            {REGIONS.filter((r) => r.id === 'home').map((r) => (
              <button key={r.id} className="btn small" onClick={() => { bus.emit(EV.TRAVEL, { region: r.id }); onClose(); }}>Go to cottage</button>
            ))}
          </div>
        </div>
      )}
      <div className="card">
        <div className="row">
          <div className="item-name">Move furniture</div>
          <button className="btn ghost small" onClick={() => { if (!inHome) return note(); bus.emit(EV.DECORATE_MODE, { active: true, mode: 'move' }); onClose(); }}>Move</button>
        </div>
        <div className="row" style={{ marginTop: 6 }}>
          <div className="item-name">Put back to storage</div>
          <button className="btn ghost small" onClick={() => { if (!inHome) return note(); bus.emit(EV.DECORATE_MODE, { active: true, mode: 'remove' }); onClose(); }}>Remove</button>
        </div>
      </div>
      <div className="item-name" style={{ margin: '8px 0' }}>Place furniture</div>
      {furniture.length === 0 && <div className="subtitle">Craft furniture first (open Crafting).</div>}
      {furniture.map(([id, n]) => (
        <div key={id} className="card">
          <div className="row">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ItemIcon id={id} size={44} />
              <div>
                <div className="item-name">{FURNITURE_MAP[id]?.name}</div>
                <div className="item-desc">x{n} in storage</div>
              </div>
            </div>
            <button className="btn small" onClick={() => { if (!inHome) return note(); bus.emit(EV.DECORATE_MODE, { active: true, mode: 'place', item: id }); onClose(); }}>Place</button>
          </div>
        </div>
      ))}
      <div className="item-name" style={{ margin: '10px 0 6px' }}>Wallpaper & floors</div>
      <div className="chip" style={{ marginBottom: 8 }}>Room: {HOME_ROOMS.find((r) => r.id === room)?.name}</div>
      <div className="grid-2">
        {HOME_ROOMS.map((r) => (
          <button key={r.id} className={`opt-btn ${room === r.id ? 'sel' : ''}`} onClick={() => setRoom(r.id)}>{r.name}</button>
        ))}
      </div>
      {styles.length === 0 && <div className="subtitle" style={{ marginTop: 8 }}>Craft wallpapers/floors to restyle rooms.</div>}
      {styles.map(([id, n]) => {
        const s = ROOM_STYLES.find((x) => x.id === id)!;
        return (
          <div key={id} className="card">
            <div className="row">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 18, height: 18, borderRadius: 6, background: '#' + s.color.toString(16).padStart(6, '0') }} />
                <div>
                  <div className="item-name">{s.name}</div>
                  <div className="item-desc">{s.kind} · x{n}</div>
                </div>
              </div>
              <button className="btn small" onClick={() => {
                if (!inHome) return note();
                gameClient.sendAction('styleRoom', { room, kind: s.kind, styleId: id });
              }}>Apply</button>
            </div>
          </div>
        );
      })}
    </Sheet>
  );
}

// ---------------------------------------------------------------- photo composer
export function PhotoComposer({ src, onClose, onToast }: { src: string; onClose: () => void; onToast: (t: { kind: 'info' | 'success' | 'error'; text: string }) => void }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api.addMemory({ kind: 'photo', title: title.trim() || 'A photo of us', body: '', photo: downscale(src) });
      gameClient.sendAction('interact', { kind: 'photo' });
      onToast({ kind: 'success', text: 'Photo saved to your journal!' });
      onClose();
    } catch (err) {
      onToast({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen-center">
      <div className="panel" style={{ padding: 20, width: 460, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="title">A moment to keep</div>
        <img className="photo-img" src={downscale(src)} alt="captured moment" />
        <input className="field" placeholder="Caption (e.g. Sunset hill, just us)" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} />
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={save}>Save to journal</button>
          <button className="btn ghost" onClick={onClose}>Discard</button>
        </div>
      </div>
    </div>
  );
}

function downscale(dataUrl: string): string {
  try {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    img.src = dataUrl;
    // synchronous-ish: images from snapshot are same-origin; wait isn't possible here
    if (img.width === 0) return dataUrl;
    const maxW = 560;
    const scale = Math.min(1, maxW / img.width);
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  } catch {
    return dataUrl;
  }
}
