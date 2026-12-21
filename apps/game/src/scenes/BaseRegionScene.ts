import Phaser from 'phaser';
import {
  HARVEST_NODES, NPCS, RESOURCE_MAP, REGION_MAP, type RegionId,
} from '@evernest/shared';
import { bus, EV } from '../net/bus.js';
import { store, gameClient } from '../net/gameClient.js';
import { buildScenery, type SceneryHandle } from '../art/scenery.js';
import { CharacterAvatar, type AnimName } from '../art/character.js';
import { ResourceNodeView } from '../actors/ResourceNodeView.js';
import { audio } from '../audio/engine.js';

export interface SpotDef {
  id: string;
  kind: string;
  x: number;
  label: string;
}
export interface DoorDef {
  to: RegionId;
  x: number;
  label: string;
}

export interface RegionConfig {
  id: RegionId;
  width: number;
  groundY: number;
  platforms?: { x: number; y: number; w: number }[];
  spots?: SpotDef[];
  doors?: DoorDef[];
  interior?: boolean;
}

interface NpcView {
  def: (typeof NPCS)[number];
  avatar: CharacterAvatar;
}

export class BaseRegionScene extends Phaser.Scene {
  protected cfg: RegionConfig;
  protected player!: CharacterAvatar;
  protected playerBody!: Phaser.Physics.Arcade.Body;
  protected nodes = new Map<string, ResourceNodeView>();
  protected npcViews = new Map<string, NpcView>();
  protected partnerAvatars = new Map<string, { avatar: CharacterAvatar; targetX: number; targetY: number }>();
  protected spotViews = new Map<string, { x: number; label: string; kind: string; graphics: Phaser.GameObjects.Graphics }>();
  protected doorViews = new Map<string, { x: number; label: string; to: RegionId; graphics: Phaser.GameObjects.Graphics }>();
  protected scenery: SceneryHandle | null = null;
  protected cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  protected keys!: Record<string, Phaser.Input.Keyboard.Key>;
  protected nearby: { kind: 'node' | 'npc' | 'spot' | 'door'; id: string; label: string } | null = null;
  protected handHoldPartner: string | null = null;
  protected unsubscribers: (() => void)[] = [];
  protected viewW = 1280;
  protected groundBodies!: Phaser.Physics.Arcade.StaticGroup;
  protected promptText!: Phaser.GameObjects.Text;

  constructor(cfg: RegionConfig) {
    super({ key: `region:${cfg.id}` });
    this.cfg = cfg;
  }

  create(): void {
    const { width: W, groundY } = this.cfg;
    this.groundBodies = this.physics.add.staticGroup();
    this.physics.world.setBounds(0, -400, W, groundY + 600);
    this.cameras.main.setBounds(0, -200, W, groundY + 260);
    this.cameras.main.setBackgroundColor(this.cfg.interior ? 0x4a3850 : 0xaee3ff);

    // scenery + ground
    if (!this.cfg.interior) {
      this.scenery = buildScenery(this, this.cfg.id, W, this.scale.height, groundY);
    } else {
      this.buildInteriorShell();
    }
    this.buildGround();

    // resource nodes for this region
    for (const def of HARVEST_NODES.filter((n) => n.region === this.cfg.id)) {
      const view = new ResourceNodeView(this, def.x, groundY, def.item);
      view.setReady(true);
      this.nodes.set(def.id, view);
    }

    // NPCs assigned to this region
    for (const def of NPCS.filter((n) => n.region === this.cfg.id)) {
      const avatar = new CharacterAvatar(
        this,
        def.x,
        groundY,
        { hairColor: def.hair, outfitColor: def.color, outfitStyle: 'dress', hair: def.id === 'oldpine' || def.id === 'coral' ? 'short' : 'bun', accessory: 'none' },
        def.name,
        true,
        def.role,
      );
      avatar.setDepth(10);
      this.npcViews.set(def.id, { def, avatar });
    }

    // special spots
    for (const spot of this.cfg.spots ?? []) {
      const g = this.add.graphics();
      this.drawSpot(g, spot);
      this.spotViews.set(spot.id, { x: spot.x, label: spot.label, kind: spot.kind, graphics: g });
    }

    // doors
    for (const door of this.cfg.doors ?? []) {
      const g = this.add.graphics();
      this.drawDoor(g, door);
      this.doorViews.set(`${door.to}`, { x: door.x, label: door.label, to: door.to, graphics: g });
    }

    // player
    this.player = new CharacterAvatar(this, 480, groundY - 120, this.ownAppearance(), store.profile?.name ?? 'You');
    this.physics.world.enable([this.player]);
    this.playerBody = this.player.body as Phaser.Physics.Arcade.Body;
    this.playerBody.setSize(34, 84);
    this.playerBody.setOffset(-17, -84);
    this.playerBody.setCollideWorldBounds(true);
    this.physics.add.collider(this.player, this.groundBodies);

    // camera + input
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12, 0, 120);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = {
      w: this.input.keyboard!.addKey('W'),
      a: this.input.keyboard!.addKey('A'),
      s: this.input.keyboard!.addKey('S'),
      d: this.input.keyboard!.addKey('D'),
      space: this.input.keyboard!.addKey('SPACE'),
      shift: this.input.keyboard!.addKey('SHIFT'),
      e: this.input.keyboard!.addKey('E'),
      esc: this.input.keyboard!.addKey('ESC'),
    };

    // prompt
    this.promptText = this.add
      .text(0, 0, '', { fontFamily: 'Nunito, sans-serif', fontSize: '14px', color: '#fff8ec', backgroundColor: 'rgba(45,36,54,0.7)', padding: { x: 8, y: 4 } })
      .setOrigin(0.5, 1)
      .setDepth(200);

    this.wireNetwork();
    audio.startMusic();
    audio.startAmbience(this.cfg.id);
    bus.emit(EV.GAME_READY, { region: this.cfg.id });

    this.events.once('shutdown', () => this.cleanup());
  }

  protected buildInteriorShell(): void {
    // overridden by HomeScene
  }

  protected buildGround(): void {
    const { groundY } = this.cfg;
    const W = this.viewW;
    const g = this.add.graphics();
    const colors: Record<RegionId, number> = {
      garden: 0x9fd8a8, home: 0x8a5a3f, forest: 0x8fd89b, valley: 0x9b8fd8, seaside: 0xf2dcae, snow: 0xeef6ff,
    };
    g.fillStyle(colors[this.cfg.id], 1);
    g.fillRect(0, groundY, W, 200);
    g.fillStyle(Phaser.Display.Color.IntegerToColor(colors[this.cfg.id]).darken(15).color, 1);
    for (let i = 0; i < W; i += 46) {
      g.fillRect(i, groundY, 22, 6);
    }
    // blend the illustrated backdrop into the ground band with a soft shadow
    const seam = this.add.graphics().setDepth(-90);
    seam.fillStyle(0x1a1408, 0.28);
    seam.fillRect(0, groundY - 26, W, 26);
    seam.fillStyle(0x1a1408, 0.14);
    seam.fillRect(0, groundY - 44, W, 18);
    this.groundBodies.add(this.add.rectangle(W / 2, groundY + 40, W, 120) as unknown as Phaser.GameObjects.GameObject, true);
    // platforms
    for (const p of this.cfg.platforms ?? []) {
      const pg = this.add.graphics();
      pg.fillStyle(Phaser.Display.Color.IntegerToColor(colors[this.cfg.id]).darken(20).color, 1);
      pg.fillRoundedRect(p.x, p.y, p.w, 16, 8);
      pg.fillStyle(0xffffff, 0.25);
      pg.fillRect(p.x + 4, p.y, p.w - 8, 4);
      this.groundBodies.add(this.add.rectangle(p.x + p.w / 2, p.y + 8, p.w, 16) as unknown as Phaser.GameObjects.GameObject, true);
    }
  }

  protected drawSpot(g: Phaser.GameObjects.Graphics, spot: SpotDef): void {
    const groundY = this.cfg.groundY;
    g.x = 0;
    switch (spot.kind) {
      case 'picnic': {
        g.fillStyle(0xf2a6b8, 1);
        g.fillRoundedRect(spot.x - 44, groundY - 12, 88, 40, 8);
        g.fillStyle(0xffffff, 0.85);
        for (let i = 0; i < 3; i++) g.fillRect(spot.x - 34 + i * 28, groundY - 8, 12, 32);
        g.fillStyle(0xffd98a, 1);
        g.fillCircle(spot.x - 14, groundY - 16, 6);
        g.fillStyle(0x9fe0a8, 1);
        g.fillRoundedRect(spot.x + 6, groundY - 18, 16, 10, 3);
        g.fillStyle(0xf78fb3, 1);
        g.fillCircle(spot.x + 26, groundY - 14, 5);
        break;
      }
      case 'sunset_hill': {
        g.fillStyle(0xd9a05c, 1);
        g.fillEllipse(spot.x, groundY - 6, 120, 40);
        g.fillStyle(0xf2c98a, 1);
        g.fillEllipse(spot.x, groundY - 10, 100, 30);
        g.fillStyle(0xffd98a, 1);
        g.fillCircle(spot.x + 40, groundY - 44, 14);
        break;
      }
      case 'stargaze_peak': {
        g.fillStyle(0xb9c8e8, 1);
        g.fillEllipse(spot.x, groundY - 6, 130, 44);
        g.fillStyle(0xe8f0ff, 1);
        g.fillEllipse(spot.x, groundY - 10, 100, 30);
        g.fillStyle(0x9fe8c8, 0.9);
        g.fillCircle(spot.x - 20, groundY - 60, 5);
        g.fillCircle(spot.x + 6, groundY - 74, 4);
        g.fillCircle(spot.x + 30, groundY - 58, 3);
        break;
      }
      case 'valley_switches': {
        for (const dx of [0, 60]) {
          const x = spot.x + dx;
          g.fillStyle(0x5e3fd1, 1);
          g.fillRoundedRect(x - 14, groundY - 26, 28, 26, 6);
          g.fillStyle(0x7fd6ff, 1);
          g.fillTriangle(x - 10, groundY - 30, x, groundY - 52, x + 10, groundY - 30);
          const glow = this.add.image(x, groundY - 34, 'glow').setScale(0.9).setAlpha(0.5).setTint(0x7fd6ff);
          this.tweens.add({ targets: glow, alpha: 0.25, yoyo: true, repeat: -1, duration: 1200 });
        }
        const label = this.add
          .text(spot.x + 30, groundY - 62, 'twin switches', { fontSize: '12px', color: '#e8d8ff', fontFamily: 'Nunito, sans-serif' })
          .setOrigin(0.5);
        void label;
        break;
      }
      default:
        break;
    }
  }

  protected drawDoor(g: Phaser.GameObjects.Graphics, door: DoorDef): void {
    const groundY = this.cfg.groundY;
    g.fillStyle(0x6e4426, 1);
    g.fillRoundedRect(door.x - 34, groundY - 76, 68, 76, 10);
    g.fillStyle(0x8a5a33, 1);
    g.fillRoundedRect(door.x - 28, groundY - 70, 56, 66, 8);
    g.fillStyle(0xffd98a, 1);
    g.fillCircle(door.x + 14, groundY - 38, 5);
    const arrow = this.add
      .text(door.x, groundY - 88, door.to === 'home' ? '↩ Our Cottage' : '↪ ' + (REGION_MAP[door.to]?.name ?? door.to), {
        fontSize: '12px', color: '#ffe6b0', backgroundColor: 'rgba(45,36,54,0.5)', padding: { x: 5, y: 2 }, fontFamily: 'Nunito, sans-serif',
      })
      .setOrigin(0.5);
    void arrow;
  }

  protected ownAppearance(): Record<string, unknown> {
    const ap = store.profile?.appearance;
    return (ap && typeof ap === 'object' ? ap : {}) as Record<string, unknown>;
  }

  // ------------------------------------------------------------- networking
  protected wireNetwork(): void {
    this.unsubscribers.push(
      bus.on(EV.NODE, (msg: { nodeId: string; nextAt: number }) => {
        const view = this.nodes.get(msg.nodeId);
        if (view) {
          view.setReady(false);
          const delay = Math.max(0, msg.nextAt - Date.now());
          this.time.delayedCall(delay, () => view.setReady(true));
        }
      }),
      bus.on(EV.MOMENT, (msg: { kind: string; players: string[]; solo?: boolean }) => {
        this.playMoment(msg);
      }),
      bus.on(EV.GIFT, (msg: { from: string }) => {
        const av = this.partnerAvatars.get(msg.from)?.avatar;
        if (av) av.playHearts();
      }),
      bus.on(EV.CHEST, () => {
        const fx = this.add.image(this.player.x, this.player.y - 80, 'glow').setScale(1.6).setAlpha(0.8).setTint(0xffd98a);
        this.tweens.add({ targets: fx, scale: 2.6, alpha: 0, duration: 900, onComplete: () => fx.destroy() });
        audio.sfx('chime');
      }),
      bus.on(EV.TRAVEL, (msg: { region: RegionId }) => this.travel(msg.region)),
      bus.on(EV.PHOTO_TAKE, () => this.takeSnapshot()),
    );
  }

  protected playMoment(msg: { kind: string; players: string[]; solo?: boolean }): void {
    const ids = msg.players ?? [];
    const avatars: CharacterAvatar[] = [];
    if (ids.includes(store.sessionId)) avatars.push(this.player);
    for (const id of ids) {
      const p = this.partnerAvatars.get(id)?.avatar;
      if (p) avatars.push(p);
    }
    if (avatars.length === 0) return;
    for (const av of avatars) {
      if (msg.kind === 'hug') av.setAnim('hug');
      else if (msg.kind === 'handhold') av.setAnim('handhold');
      else if (msg.kind === 'sit_together') av.setAnim('sit');
      else if (msg.kind === 'sleep') av.setAnim('sleep');
      av.playHearts();
    }
    audio.sfx('heart');
    const mx = avatars.reduce((s, a) => s + a.x, 0) / avatars.length;
    const fx = this.add.image(mx, avatars[0].y - 110, 'glow').setScale(1.2).setAlpha(0.6).setTint(msg.solo ? 0xc9b8d8 : 0xff9ab0);
    this.tweens.add({ targets: fx, alpha: 0, scale: 2.2, duration: 1400, onComplete: () => fx.destroy() });
    this.time.delayedCall(2600, () => {
      for (const av of avatars) av.setAnim('idle');
    });
  }

  protected takeSnapshot(): void {
    audio.sfx('photo');
    this.game.renderer.snapshot((image) => {
      const src = (image as HTMLImageElement)?.src ?? String(image);
      bus.emit('ph:photo', src);
    });
  }

  protected travel(to: RegionId): void {
    if (!store.regions.includes(to)) {
      bus.emit(EV.TOAST, { kind: 'info', text: 'That place is still a mystery. Follow the story to unlock it!' });
      return;
    }
    audio.sfx('door');
    this.cameras.main.fadeOut(280, 30, 24, 40);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.start(`region:${to}`);
    });
  }

  protected cleanup(): void {
    for (const u of this.unsubscribers) u();
    this.unsubscribers = [];
    this.scenery?.destroy();
    audio.stopAmbience();
  }

  // ------------------------------------------------------------- interaction
  protected findNearest(): { kind: 'node' | 'npc' | 'spot' | 'door'; id: string; label: string; x: number; y: number } | null {
    const candidates: { kind: 'node' | 'npc' | 'spot' | 'door'; id: string; label: string; x: number; y: number; d: number }[] = [];
    const consider = (kind: 'node' | 'npc' | 'spot' | 'door', id: string, label: string, x: number, y: number, range: number) => {
      const d = Math.abs(this.player.x - x);
      if (d <= range) candidates.push({ kind, id, label, x, y, d });
    };
    for (const [id, view] of this.nodes) if (view.ready) consider('node', id, `Gather ${RESOURCE_MAP[view.itemId]?.name ?? ''}`, view.x, view.y - 60, 70);
    for (const [id, nv] of this.npcViews) consider('npc', id, `Talk to ${nv.def.name}`, nv.def.x, this.cfg.groundY - 80, 90);
    for (const [id, sp] of this.spotViews) consider('spot', id, sp.label, sp.x, this.cfg.groundY - 60, 90);
    for (const [id, dr] of this.doorViews) consider('door', id, dr.label, dr.x, this.cfg.groundY - 60, 80);
    candidates.sort((a, b) => a.d - b.d);
    const best = candidates[0];
    if (!best) return null;
    return { kind: best.kind, id: best.id, label: best.label, x: best.x, y: best.y };
  }

  protected handleInteract(target: { kind: 'node' | 'npc' | 'spot' | 'door'; id: string }): void {
    switch (target.kind) {
      case 'node': {
        const view = this.nodes.get(target.id);
        if (!view || !view.ready) return;
        // optimistic local feedback; server is authoritative
        view.popHarvest();
        audio.sfx('pop');
        gameClient.sendAction('harvest', { nodeId: target.id });
        break;
      }
      case 'npc': {
        const nv = this.npcViews.get(target.id);
        if (!nv) return;
        nv.avatar.setAnim('wave');
        this.time.delayedCall(1500, () => nv.avatar.setAnim('idle'));
        audio.sfx('ui');
        gameClient.sendAction('questTalk', { npcId: target.id });
        bus.emit(EV.NPC_DIALOG, {
          npcId: nv.def.id,
          name: nv.def.name,
          role: nv.def.role,
          lines: nv.def.lines,
        });
        break;
      }
      case 'spot': {
        const sp = this.spotViews.get(target.id);
        if (!sp) return;
        audio.sfx('heart');
        gameClient.sendAction('interact', { kind: sp.kind });
        bus.emit(EV.SPOT_NEAR, { id: target.id, kind: sp.kind, label: sp.label });
        break;
      }
      case 'door': {
        const dr = this.doorViews.get(target.id);
        if (!dr) return;
        this.travel(dr.to);
        break;
      }
    }
  }

  update(_time: number, delta: number): void {
    if (!this.playerBody) return;
    const speed = this.keys.shift.isDown ? 340 : 200;
    const left = this.cursors.left.isDown || this.keys.a.isDown;
    const right = this.cursors.right.isDown || this.keys.d.isDown;
    const grounded = this.playerBody.blocked.down || this.playerBody.touching.down;

    if (left) {
      this.playerBody.setVelocityX(-speed);
      this.player.setFacing(-1);
    } else if (right) {
      this.playerBody.setVelocityX(speed);
      this.player.setFacing(1);
    } else {
      this.playerBody.setVelocityX(0);
    }

    if ((this.cursors.space.isDown || this.keys.w.isDown) && grounded) {
      this.playerBody.setVelocityY(-520);
      audio.sfx('jump');
    }

    // pick animation
    let anim: AnimName = 'idle';
    if (!grounded) anim = 'jump';
    else if (left || right) anim = speed > 220 ? 'run' : 'walk';
    if (this.handHoldPartner && anim === 'idle') anim = 'handhold';
    this.player.setAnim(anim);

    // footstep sfx
    if (anim === 'walk' || anim === 'run') {
      this.stepT += delta;
      if (this.stepT > (anim === 'run' ? 240 : 320)) {
        this.stepT = 0;
        audio.sfx('step');
      }
    }

    // nearby prompt
    const near = this.findNearest();
    if (near?.id !== this.nearby?.id || near?.kind !== this.nearby?.kind) {
      for (const [, v] of this.nodes) v.showPrompt(null);
      this.nearby = near ? { kind: near.kind, id: near.id, label: near.label } : null;
      bus.emit(EV.NEARBY_CHANGED, this.nearby);
    }
    if (near) {
      if (near.kind === 'node') this.nodes.get(near.id)?.showPrompt(`Gather ${RESOURCE_MAP[this.nodes.get(near.id)!.itemId]?.name ?? ''}`);
      this.promptText.setText(`[E] ${near.label}`);
      this.promptText.setPosition(near.x, near.y - 20);
      this.promptText.setVisible(true);
    } else {
      this.promptText.setVisible(false);
    }

    if (Phaser.Input.Keyboard.JustDown(this.keys.e)) {
      if (this.nearby) this.handleInteract(this.nearby);
    }

    // nodes sway
    for (const [, v] of this.nodes) v.update(_time, delta);

    // partner avatars
    for (const [sid, rp] of store.players) {
      if (rp.region !== this.cfg.id) {
        const existing = this.partnerAvatars.get(sid);
        if (existing) {
          existing.avatar.destroy();
          this.partnerAvatars.delete(sid);
        }
        continue;
      }
      let entry = this.partnerAvatars.get(sid);
      if (!entry) {
        const avatar = new CharacterAvatar(this, rp.x, rp.y - 100, safeAppearance(rp.appearanceJson), rp.name);
        entry = { avatar, targetX: rp.x, targetY: rp.y };
        this.partnerAvatars.set(sid, entry);
        avatar.setAlpha(0);
        this.tweens.add({ targets: avatar, alpha: 1, duration: 400 });
      }
      entry.targetX = rp.x;
      entry.avatar.setPosition(rp.x, rp.y - (rp.anim === 'sit' ? 12 : 0));
      entry.avatar.setAnim(rp.anim as AnimName);
      entry.avatar.setFacing(rp.facing === -1 ? -1 : 1);
    }
    // remove players who left
    for (const [sid, entry] of this.partnerAvatars) {
      if (!store.players.has(sid)) {
        entry.avatar.destroy();
        this.partnerAvatars.delete(sid);
      }
    }

    // broadcast movement
    gameClient.sendMove(Math.round(this.player.x), Math.round(this.player.y), this.player.scaleX >= 0 ? 1 : -1, anim, this.cfg.id);
  }

  private stepT = 0;
}

function safeAppearance(json: string): Record<string, unknown> {
  try {
    return JSON.parse(json || '{}') as Record<string, unknown>;
  } catch {
    return {};
  }
}
