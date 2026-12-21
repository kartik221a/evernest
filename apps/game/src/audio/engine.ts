/**
 * Evernest audio — 100% procedural, original sound via Web Audio.
 * Gentle generative music, per-region ambience, and soft UI/game SFX.
 */

type RegionId = 'garden' | 'home' | 'forest' | 'valley' | 'seaside' | 'snow';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private ambienceTimer: ReturnType<typeof setInterval> | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private currentRegion: RegionId | null = null;
  private chordIdx = 0;

  volumes = { music: 0.5, ambience: 0.5, sfx: 0.7 };

  init(): void {
    if (this.ctx) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.volumes.music * 0.5;
      this.musicGain.connect(this.master);
      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.volumes.ambience * 0.35;
      this.ambienceGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.volumes.sfx * 0.6;
      this.sfxGain.connect(this.master);
      this.noiseBuffer = this.makeNoise(2);
    } catch {
      /* audio unavailable */
    }
  }

  resume(): void {
    this.init();
    void this.ctx?.resume();
  }

  setVolume(kind: 'music' | 'ambience' | 'sfx', v: number): void {
    this.volumes[kind] = v;
    if (kind === 'music' && this.musicGain) this.musicGain.gain.value = v * 0.5;
    if (kind === 'ambience' && this.ambienceGain) this.ambienceGain.gain.value = v * 0.35;
    if (kind === 'sfx' && this.sfxGain) this.sfxGain.gain.value = v * 0.6;
  }

  private makeNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.5;
    }
    return buf;
  }

  // ---------------------------------------------------------------- music
  private static CHORDS: number[][] = [
    [220.0, 261.63, 329.63], // Am
    [196.0, 246.94, 293.66], // G
    [174.61, 220.0, 261.63], // F
    [164.81, 207.65, 246.94], // E (soft)
  ];
  private static PENTA = [329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

  startMusic(): void {
    this.init();
    if (!this.ctx || this.musicTimer) return;
    const beat = () => {
      if (!this.ctx || !this.musicGain) return;
      const chord = AudioEngine.CHORDS[this.chordIdx % AudioEngine.CHORDS.length];
      this.chordIdx++;
      // warm pad
      for (const f of chord) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.05, this.ctx.currentTime + 1.2);
        g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 4.6);
        o.connect(g).connect(this.musicGain);
        o.start();
        o.stop(this.ctx.currentTime + 5);
      }
      // sprinkle gentle melody plucks
      const plucks = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < plucks; i++) {
        const delay = Math.random() * 3.2;
        setTimeout(() => {
          if (!this.ctx || !this.musicGain) return;
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'sine';
          o.frequency.value = AudioEngine.PENTA[Math.floor(Math.random() * AudioEngine.PENTA.length)];
          const t = this.ctx.currentTime;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.08, t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
          o.connect(g).connect(this.musicGain);
          o.start();
          o.stop(t + 1.5);
        }, delay * 1000);
      }
    };
    beat();
    this.musicTimer = setInterval(beat, 4400);
  }

  stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  // ---------------------------------------------------------------- ambience
  startAmbience(region: RegionId): void {
    this.init();
    if (!this.ctx) return;
    if (this.currentRegion === region && this.ambienceTimer) return;
    this.stopAmbience();
    this.currentRegion = region;
    const ctx = this.ctx;
    const tick = () => {
      if (!this.ambienceGain) return;
      switch (region) {
        case 'forest':
        case 'garden':
          this.birdChirp();
          if (Math.random() < 0.4) setTimeout(() => this.birdChirp(), 600);
          break;
        case 'seaside':
          this.wave();
          break;
        case 'snow':
          this.wind();
          break;
        case 'valley':
          this.softChime();
          break;
        case 'home':
          if (Math.random() < 0.5) this.birdChirp(0.3);
          break;
      }
    };
    tick();
    this.ambienceTimer = setInterval(tick, 3500);
    // continuous layers
    if (region === 'seaside') this.startNoiseLayer(400, 0.045, 0.12);
    if (region === 'snow') this.startNoiseLayer(700, 0.03, 0.2);
    if (region === 'valley') this.startNoiseLayer(900, 0.012, 0.35);
  }

  private noiseLayer: { src: AudioBufferSourceNode; lfo: OscillatorNode } | null = null;
  private startNoiseLayer(freq: number, level: number, lfoRate: number): void {
    if (!this.ctx || !this.noiseBuffer || !this.ambienceGain || this.noiseLayer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = level;
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = lfoRate;
    lfoGain.gain.value = level * 0.7;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(filter).connect(g).connect(this.ambienceGain!);
    src.start();
    lfo.start();
    this.noiseLayer = { src, lfo };
  }

  private stopNoiseLayer(): void {
    if (this.noiseLayer) {
      try {
        this.noiseLayer.src.stop();
        this.noiseLayer.lfo.stop();
      } catch { /* noop */ }
      this.noiseLayer = null;
    }
  }

  private birdChirp(vol = 0.5): void {
    if (!this.ctx || !this.ambienceGain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    o.type = 'sine';
    const f0 = 2000 + Math.random() * 1800;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f0 * (0.6 + Math.random() * 0.8), t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.03 * vol, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g).connect(this.ambienceGain);
    o.start();
    o.stop(t + 0.25);
  }

  private wave(): void {
    if (!this.ctx || !this.noiseBuffer || !this.ambienceGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 1.2);
    g.gain.linearRampToValueAtTime(0.0001, t + 2.8);
    src.connect(filter).connect(g).connect(this.ambienceGain);
    src.start();
    src.stop(t + 3);
  }

  private wind(): void {
    if (!this.ctx || !this.noiseBuffer || !this.ambienceGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 300 + Math.random() * 500;
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.04, t + 1.5);
    g.gain.linearRampToValueAtTime(0.0001, t + 3.2);
    src.connect(filter).connect(g).connect(this.ambienceGain);
    src.start();
    src.stop(t + 3.4);
  }

  private softChime(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    o.type = 'sine';
    o.frequency.value = [880, 987.77, 1174.66][Math.floor(Math.random() * 3)];
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.02, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(this.ambienceGain);
    o.start();
    o.stop(t + 1.7);
  }

  stopAmbience(): void {
    if (this.ambienceTimer) clearInterval(this.ambienceTimer);
    this.ambienceTimer = null;
    this.stopNoiseLayer();
    this.currentRegion = null;
  }

  // ---------------------------------------------------------------- sfx
  private blip(freq: number, dur: number, type: OscillatorType = 'sine', vol = 1, slide = 1): void {
    if (!this.ctx || !this.sfxGain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12 * vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxGain);
    o.start();
    o.stop(t + dur + 0.05);
  }

  sfx(name: 'pop' | 'craft' | 'step' | 'ui' | 'jump' | 'heart' | 'door' | 'chime' | 'fail' | 'photo'): void {
    this.init();
    switch (name) {
      case 'pop': this.blip(520, 0.12, 'sine', 1, 1.6); break;
      case 'craft': this.blip(660, 0.2, 'triangle', 1, 1.3); setTimeout(() => this.blip(880, 0.25, 'triangle', 0.8, 1.2), 90); break;
      case 'step': this.blip(140 + Math.random() * 60, 0.05, 'sine', 0.25); break;
      case 'ui': this.blip(740, 0.06, 'sine', 0.5); break;
      case 'jump': this.blip(300, 0.16, 'sine', 0.7, 1.8); break;
      case 'heart': this.blip(1046, 0.3, 'sine', 0.8, 1.25); break;
      case 'door': this.blip(220, 0.25, 'triangle', 0.8, 0.6); break;
      case 'chime': this.blip(1318, 0.5, 'sine', 0.9, 1); setTimeout(() => this.blip(1568, 0.6, 'sine', 0.8, 1), 140); break;
      case 'fail': this.blip(200, 0.22, 'square', 0.4, 0.7); break;
      case 'photo': this.blip(1000, 0.06, 'square', 0.5); setTimeout(() => this.blip(600, 0.08, 'square', 0.4), 70); break;
    }
  }

  stopAll(): void {
    this.stopMusic();
    this.stopAmbience();
  }
}

export const audio = new AudioEngine();
