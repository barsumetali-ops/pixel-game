import Phaser from 'phaser';
import { CONTROLS, ROOM, DISPLAY, SPAWN } from '../config/game';
import { buildSheetsAndAnimations, sheetsFromAssets } from '../systems/assets';
import { getAudio } from '../systems/audio';
import { Hud } from '../systems/hud';
import type { Point } from '../systems/hitboxes';
import { DebugOverlay } from '../systems/debug';
import { GameClock, attachClock } from '../systems/clock';
import { DeathFx } from '../systems/deathFx';
import { Impact } from '../systems/impact';
import { Effects } from '../systems/effects';
import { InputSystem, collectBlockedCodes } from '../systems/input';
import { Spawner } from '../systems/spawn';
import type { Warrior } from '../entities/Warrior';
import type { Skeleton } from '../entities/Skeleton';
import { drawDot, drawGlow, drawPillar, drawRoom, drawShadow } from '../graphics/placeholders';
import { PALETTE } from '../graphics/palette';

export interface DebugState {
  debugOverlay: boolean;
  players: Array<{
    id: string;
    x: number;
    y: number;
    facing: string;
    dashing: boolean;
    lastDash: Warrior['lastDash'];
    invulnerable: boolean;
    anim: string;
    hp: number;
    alive: boolean;
    attacking: boolean;
    attackAngle: number;
  }>;
  skeletons: Array<{ x: number; y: number; hp: number; phase: string; flashing: boolean; alive: boolean }>;
  toast: string;
  nextSkeletonMs: number;
  sound: { unlocked: boolean; enabled: boolean; played: Record<string, number>; lastPitch: Record<string, number>; fromFiles: string[] };
  sheetsFromAssets: string[];
  fx: ReturnType<DeathFx['snapshot']> & { frozen: boolean; impact: Impact['stats']; camera: { x: number; y: number } };
  gameNow: number;
}

/** Единственная комната прототипа. */
export class RoomScene extends Phaser.Scene {
  private input2!: InputSystem;
  private spawner!: Spawner;
  private effects!: Effects;
  private debug!: DebugOverlay;
  private pillars!: Phaser.Physics.Arcade.StaticGroup;
  private toast!: Phaser.GameObjects.Text;
  private markers = new Map<Warrior, Phaser.GameObjects.Image>();
  private hud!: Hud;
  private skeletonGroup!: Phaser.Physics.Arcade.Group;
  private toastTimer?: Phaser.Time.TimerEvent;
  /** Игровое время: стоит во время хитстопа. */
  private clock!: GameClock;
  private impact!: Impact;
  private deathFx!: DeathFx;
  private wasFrozen = false;

  constructor() {
    super('room');
  }

  create(): void {
    this.markers.clear();
    this.clock = new GameClock(this.time.now);
    attachClock(this, this.clock);
    this.impact = new Impact();
    this.wasFrozen = false;
    this.anims.resumeAll();
    this.ensureTextures();
    buildSheetsAndAnimations(this);

    const w = ROOM.walkable;
    this.physics.world.setBounds(w.left, w.top, w.right - w.left, w.bottom - w.top);
    this.add.image(0, 0, 'room').setOrigin(0, 0).setDepth(-10000);
    for (const lx of [72, 176, 304, 408]) {
      this.add.image(lx, 23, 'glow-teal').setBlendMode(Phaser.BlendModes.ADD).setDepth(-9000);
    }
    this.add.image(DISPLAY.width / 2, 160, 'glow-teal-big').setBlendMode(Phaser.BlendModes.ADD).setDepth(-9000).setAlpha(0.5).setScale(1, 0.55);

    this.pillars = this.physics.add.staticGroup();
    for (const p of ROOM.pillars) {
      const img = this.add.image(p.x, p.y, 'pillar').setOrigin(0.5, 1).setDepth(p.y);
      this.add.image(p.x, p.y - 26, 'glow-teal').setBlendMode(Phaser.BlendModes.ADD).setDepth(p.y + 1).setScale(0.5);
      void img;
      const zone = this.add.zone(p.x, p.y - 5, 18, 8);
      this.physics.add.existing(zone, true);
      this.pillars.add(zone);
    }

    this.input2 = new InputSystem(window, collectBlockedCodes(CONTROLS));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.input2.destroy());
    this.effects = new Effects(this);
    this.effects.createDust();
    this.deathFx = new DeathFx(this, this.impact, ROOM.walkable);
    this.skeletonGroup = this.physics.add.group();
    this.physics.add.collider(this.skeletonGroup, this.pillars);
    this.physics.add.collider(this.skeletonGroup, this.skeletonGroup);
    this.spawner = new Spawner(this, this.input2, this.effects, this.deathFx, {
      now: () => this.clock.now,
      pointer: () => this.pointerWorld(),
      onSkeleton: (s: Skeleton) => {
        this.skeletonGroup.add(s);
        s.body.setCollideWorldBounds(true);
      },
      onPlayer: (warrior) => this.onPlayer(warrior),
    });
    this.spawner.spawnPlayer1();
    this.debug = new DebugOverlay(this, this.input2);
    this.hud = new Hud(this);

    const hud = { fontFamily: 'monospace', fontSize: '8px', color: '#9fa8d8' };
    this.add.text(16, DISPLAY.height - 11, 'Enter: 2-й игрок   1: скелет   2: отладка   3: заново   M: звук', hud).setDepth(15000).setScrollFactor(0);
    this.toast = this.add
      .text(DISPLAY.width / 2, 60, '', { ...hud, color: '#ffffff', backgroundColor: '#0b0a16cc' })
      .setOrigin(0.5, 0)
      .setPadding(3, 1, 3, 1)
      .setDepth(20002)
      .setScrollFactor(0)
      .setVisible(false);
  }

  private onPlayer(warrior: Warrior): void {
    this.physics.add.collider(warrior, this.pillars);
    this.physics.add.collider(warrior, this.skeletonGroup);
    for (const other of this.spawner.players) {
      if (other !== warrior) this.physics.add.collider(warrior, other);
    }
    {
      const marker = this.add
        .image(warrior.x, warrior.y - 30, 'marker-' + warrior.id)
        .setDepth(15000);
      this.markers.set(warrior, marker);
      warrior.once(Phaser.GameObjects.Events.DESTROY, () => {
        marker.destroy();
        this.markers.delete(warrior);
      });
    }
  }

  /** Курсор в координатах игры 480x270. */
  pointerWorld(): Point {
    const canvas = this.game.canvas;
    const r = canvas.getBoundingClientRect();
    const p = this.input2.pointer;
    return {
      x: ((p.clientX - r.left) / (r.width || 1)) * DISPLAY.width,
      y: ((p.clientY - r.top) / (r.height || 1)) * DISPLAY.height,
    };
  }

  private ensureTextures(): void {
    const t = this.textures;
    if (!t.exists('room')) drawRoom(this, 'room');
    if (!t.exists('pillar')) drawPillar(this, 'pillar');
    if (!t.exists('shadow')) drawShadow(this, 'shadow');
    if (!t.exists('glow-teal')) drawGlow(this, 'glow-teal', PALETTE.teal, 20);
    if (!t.exists('glow-teal-big')) drawGlow(this, 'glow-teal-big', PALETTE.teal, 70);
    if (!t.exists('dust')) drawDot(this, 'dust', 0xbfc8ff);
    if (!t.exists('px')) drawDot(this, 'px', 0xffffff);
    if (!t.exists('dust-teal')) drawDot(this, 'dust-teal', PALETTE.teal);
    if (!t.exists('marker-p1')) this.drawMarker('marker-p1', 0x5fd8ff);
    if (!t.exists('marker-p2')) this.drawMarker('marker-p2', 0xff6fb5);
    if (!t.exists('glow-red')) drawGlow(this, 'glow-red', PALETTE.danger, 16);
  }

  /** Маленькая стрелка над головой игрока его цветом. */
  private drawMarker(key: string, color: number): void {
    const g = this.make.graphics({}, false);
    g.fillStyle(PALETTE.outline).fillRect(0, 0, 7, 2).fillRect(1, 2, 5, 1).fillRect(2, 3, 3, 1).fillRect(3, 4, 1, 1);
    g.fillStyle(color).fillRect(1, 0, 5, 1).fillRect(2, 1, 3, 1).fillRect(3, 2, 1, 1);
    g.generateTexture(key, 7, 5);
    g.destroy();
  }

  private showToast(message: string): void {
    this.toast.setText(message).setVisible(true);
    this.toastTimer?.remove();
    this.toastTimer = this.time.delayedCall(1500, () => this.toast.setVisible(false));
  }

  /** Хитстоп: останавливает физику, анимации и твины; игровое время не идёт. */
  private setFrozen(frozen: boolean): void {
    if (frozen === this.wasFrozen) return;
    this.wasFrozen = frozen;
    if (frozen) {
      this.physics.pause();
      this.tweens.pauseAll();
      this.anims.pauseAll();
    } else {
      this.physics.resume();
      this.tweens.resumeAll();
      this.anims.resumeAll();
    }
  }

  update(time: number, delta: number): void {
    const frozen = this.impact.isFrozen(time);
    this.setFrozen(frozen);
    const gameDelta = frozen ? 0 : delta;
    this.clock.advance(gameDelta);
    const now = this.clock.now;
    this.deathFx.update(time, gameDelta);
    this.impact.apply(time, this.cameras.main);
    // Нажатия во время хитстопа не теряются: их прочитают в первом кадре после него.
    if (frozen) return;

    const input = this.input2;
    input.beginFrame();

    if (input.justPressed(CONTROLS.debug.restart)) {
      this.scene.restart();
      return;
    }
    if (input.justPressed(CONTROLS.debug.toggleOverlay)) this.debug.toggle();
    if (input.justPressed(CONTROLS.debug.spawnSkeleton) && !this.spawner.spawnSkeleton()) {
      this.showToast(`Уже ${SPAWN.maxSkeletons} скелетов — это максимум`);
    }
    if (input.justPressed(CONTROLS.togglePlayer2)) this.spawner.togglePlayer2();
    if (input.justPressed(CONTROLS.toggleSound)) this.showToast(getAudio().toggle() ? 'Звук включён' : 'Звук выключен');

    this.spawner.update(now);
    for (const p of this.spawner.players) p.updateFighter(now, gameDelta);
    for (const s of [...this.spawner.skeletons]) s.updateFighter(now);
    for (const [w, m] of this.markers) m.setPosition(Math.round(w.x), Math.round(w.y - 30)).setVisible(w.isAlive);
    this.effects.update(gameDelta, now);
    this.hud.update(now, this.spawner.players, this.spawner.skeletons);
    const fx = this.deathFx.snapshot();
    this.debug.update(
      now,
      this.spawner.players,
      this.spawner.skeletons,
      this.pillars.getChildren().map((c) => (c as Phaser.GameObjects.Zone).body as Phaser.Physics.Arcade.StaticBody),
      [
        `next skeleton ${Math.ceil(this.spawner.clock.msUntilNext(now) / 1000)}s  sound ${getAudio().unlocked ? 'on' : 'locked'}${getAudio().enabled ? '' : ' (muted)'}`,
        `kills ${fx.kills} combo ${fx.comboStep}  drops ${fx.drops}/${fx.limits.bloodDrops} stains ${fx.stains} gibs ${fx.gibs}  hitstops ${this.impact.stats.hitStops}`,
      ],
    );
  }

  /** Для автотестов: выпустить скелета в точке (ignoreLimit — для проверки нагрузки 10+ врагов). */
  testSpawnSkeleton(x: number, y: number, ignoreLimit = false): boolean {
    return this.spawner.spawnSkeleton({ x, y }, ignoreLimit);
  }

  /** Для автотестов: поставить здоровье всем живым скелетам. */
  testSetSkeletonHp(hp: number): void {
    for (const s of this.spawner.skeletons) if (s.isAlive) s.hp = hp;
  }

  /** Для автотестов: поставить здоровье игроку. */
  testSetHp(id: string, hp: number): void {
    const p = this.spawner.players.find((w) => w.id === id);
    if (p) p.hp = hp;
  }

  /** Состояние для автотестов (e2e) и отладки из консоли. */
  debugState(): DebugState {
    const now = this.clock.now;
    const cam = this.cameras.main;
    return {
      gameNow: now,
      fx: { ...this.deathFx.snapshot(), frozen: this.impact.isFrozen(this.time.now), impact: { ...this.impact.stats }, camera: { x: cam.scrollX, y: cam.scrollY } },
      debugOverlay: this.debug.visible,
      toast: this.toast.visible ? this.toast.text : '',
      players: this.spawner.players.map((p) => ({
        id: p.id,
        x: p.x,
        y: p.y,
        facing: p.facing,
        dashing: p.dash.isDashing(),
        lastDash: p.lastDash ? { ...p.lastDash } : null,
        invulnerable: p.isInvulnerable(now),
        anim: p.anims.currentAnim?.key ?? '',
        hp: p.hp,
        alive: p.isAlive,
        attacking: p.attack.isActive(now),
        attackAngle: p.attack.angle,
      })),
      skeletons: this.spawner.skeletons.map((s) => ({
        x: s.x,
        y: s.y,
        hp: s.hp,
        phase: s.brain.phase,
        flashing: s.isFlashing(now),
        alive: s.isAlive,
      })),
      nextSkeletonMs: this.spawner.clock.msUntilNext(now),
      sound: {
        unlocked: getAudio().unlocked,
        enabled: getAudio().enabled,
        played: { ...getAudio().played } as Record<string, number>,
        lastPitch: { ...getAudio().lastPitch } as Record<string, number>,
        fromFiles: getAudio().fromFiles(),
      },
      sheetsFromAssets: sheetsFromAssets(),
    };
  }
}
