import Phaser from 'phaser';
import type { SheetDef } from '../config/animations';
import { WARRIOR, type PlayerBindings } from '../config/game';
import type { InputSystem } from '../systems/input';
import type { Effects } from '../systems/effects';
import { getAudio } from '../systems/audio';
import { inArc, type Point } from '../systems/hitboxes';
import { directionFromVector, vectorFromDirection, type Vec2 } from '../utils/vector';
import { AttackState } from './attack';
import { Fighter } from './Fighter';
import { DashState } from './dash';

export interface WarriorOptions {
  id: 'p1' | 'p2';
  sheet: SheetDef;
  bindings: PlayerBindings;
  input: InputSystem;
  effects: Effects;
  /** Цвет шлейфа, дуги удара и метки игрока. */
  accent: number;
  /** Где возрождаться. */
  spawn: Point;
  /**
   * Куда бить: получает воина и направление последнего движения, возвращает угол (радианы).
   * Игрок 1 — по движению с автоприцелом, игрок 2 — в сторону курсора.
   */
  aim: (w: Warrior, moveDir: Vec2) => number;
  /** По кому бить (живые враги). */
  enemies: () => readonly Fighter[];
}

/** Воин: ходьба в 8 направлениях, деш, круговая атака, смерть и возрождение. Контратака и выпад — этап 3. */
export class Warrior extends Fighter {
  readonly id: 'p1' | 'p2';
  readonly dash = new DashState(WARRIOR.dash);
  /** Атака, нажатая во время деша (сработает после него). */
  private attackBufferedAt = -Infinity;
  /** Последний деш: откуда и куда (для отладки и автотестов). */
  lastDash: { fromX: number; fromY: number; toX: number; toY: number; startedAt: number; endedAt: number } | null = null;
  readonly attack = new AttackState<Fighter>(WARRIOR.attack);
  private lastTrailAt = -Infinity;
  private lastMoveDir: Vec2 = { x: 0, y: 1 };
  /** Когда возродиться (если мёртв). */
  respawnAt = Infinity;
  private respawnInvulnUntil = -Infinity;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly opts: WarriorOptions) {
    super(scene, x, y, opts.sheet, WARRIOR);
    this.id = opts.id;
    this.playAnimation('idle');
  }

  get accent(): number {
    return this.opts.accent;
  }

  isInvulnerable(now: number): boolean {
    return this.dash.isInvulnerable(now) || now < this.respawnInvulnUntil;
  }

  takeDamage(amount: number, now: number, from?: Point): boolean {
    if (!super.takeDamage(amount, now, from)) return false;
    this.flash(now, WARRIOR.hurtFlashMs);
    if (this.isAlive) {
      getAudio().play('playerHurt');
    } else {
      this.die(now);
    }
    return true;
  }

  private die(now: number): void {
    getAudio().play('playerDeath');
    this.respawnAt = now + WARRIOR.respawnMs;
    this.attack.cancel();
    this.dash.reset();
    this.setVelocity(0, 0);
    this.body.enable = false;
    this.anims.stop();
    this.playAnimation('idle');
    this.anims.pause();
    this.scene.tweens.add({ targets: this, alpha: 0.25, angle: this.facing === 'left' ? -90 : 90, duration: 300 });
  }

  private respawn(now: number): void {
    this.scene.tweens.killTweensOf(this);
    this.hp = this.stats.maxHp;
    this.respawnAt = Infinity;
    this.respawnInvulnUntil = now + WARRIOR.respawnInvulnerableMs;
    this.setPosition(this.opts.spawn.x, this.opts.spawn.y);
    this.setAlpha(1).setAngle(0);
    this.body.enable = true;
    this.body.reset(this.opts.spawn.x, this.opts.spawn.y);
    this.facing = 'down';
    this.anims.resume();
    this.playAnimation('idle', true);
    getAudio().play('respawn');
  }

  updateFighter(now: number, _deltaMs = 0): void {
    if (!this.isAlive) {
      if (now >= this.respawnAt) this.respawn(now);
      return;
    }
    // Мигание во время неуязвимости после возрождения.
    this.setAlpha(now < this.respawnInvulnUntil ? (Math.floor(now / 80) % 2 ? 0.4 : 1) : 1);

    const { input, bindings, effects, accent } = this.opts;
    const move = input.moveVector(bindings);
    if (move.x !== 0 || move.y !== 0) this.lastMoveDir = move;

    if (!this.dash.isDashing() && input.justPressed(bindings.dash)) {
      const dir = move.x !== 0 || move.y !== 0 ? move : vectorFromDirection(this.facing);
      if (this.dash.start(now, dir)) {
        this.attack.cancel(); // деш прерывает атаку
        this.facing = directionFromVector(dir, this.facing);
        this.playAnimation('dash', true);
        this.lastTrailAt = -Infinity;
        this.lastDash = { fromX: this.x, fromY: this.y, toX: this.x, toY: this.y, startedAt: now, endedAt: -1 };
        getAudio().play('dash');
      }
    }

    if (this.dash.isDashing()) {
      if (input.justPressed(bindings.attack)) this.attackBufferedAt = now;
      if (this.dash.update(now)) {
        const d = this.dash.direction;
        const v = this.dash.speedAt(now);
        this.setVelocity(d.x * v, d.y * v);
        if (now - this.lastTrailAt >= WARRIOR.dash.trailIntervalMs) {
          this.lastTrailAt = now;
          effects.afterimage(this, accent);
        }
        if (this.lastDash) {
          this.lastDash.toX = this.x;
          this.lastDash.toY = this.y;
        }
        return;
      }
      if (this.lastDash) {
        this.lastDash.toX = this.x;
        this.lastDash.toY = this.y;
        this.lastDash.endedAt = now;
      }
      this.setVelocity(0, 0);
    }

    const buffered = now - this.attackBufferedAt <= WARRIOR.dash.attackBufferMs;
    if ((input.justPressed(bindings.attack) || buffered) && !this.attack.isActive(now)) {
      this.attackBufferedAt = -Infinity;
      const angle = this.opts.aim(this, this.lastMoveDir);
      this.attack.start(now, angle);
      this.facing = directionFromVector({ x: Math.cos(angle), y: Math.sin(angle) }, this.facing);
      this.playAnimation('attack', true);
      effects.spin(this, angle, accent);
      getAudio().play('swing');
    }

    if (this.attack.isActive(now)) {
      if (this.attack.inHitWindow(now)) this.applyHits(now);
      const f = WARRIOR.attack.moveFactor * WARRIOR.moveSpeed;
      this.setVelocity(move.x * f, move.y * f);
      return;
    }

    this.setVelocity(move.x * WARRIOR.moveSpeed, move.y * WARRIOR.moveSpeed);
    this.facing = directionFromVector(move, this.facing);
    this.playAnimation(move.x !== 0 || move.y !== 0 ? 'walk' : 'idle');
  }

  private applyHits(now: number): void {
    const a = WARRIOR.attack;
    const origin = this.center();
    for (const enemy of this.opts.enemies()) {
      if (!enemy.isAlive) continue;
      if (!inArc(origin, this.attack.angle, a.reach, a.arcDegrees, enemy.center())) continue;
      if (!this.attack.markHit(enemy)) continue;
      // Добивающий удар звучит звуком смерти (systems/deathFx.ts), обычный — 'hit'.
      if (enemy.takeDamage(a.damage, now, origin) && enemy.isAlive) getAudio().play('hit');
    }
  }
}
