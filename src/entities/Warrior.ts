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
import { RollState } from './roll';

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

/** Воин: ходьба в 8 направлениях, кувырок, атака, смерть и возрождение. Контратака и выпад — этап 3. */
export class Warrior extends Fighter {
  readonly id: 'p1' | 'p2';
  readonly roll = new RollState(WARRIOR.roll);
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
    return this.roll.isInvulnerable(now) || now < this.respawnInvulnUntil;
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
    this.roll.reset();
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

    if (!this.roll.isRolling() && input.justPressed(bindings.roll)) {
      const dir = move.x !== 0 || move.y !== 0 ? move : vectorFromDirection(this.facing);
      if (this.roll.start(now, dir)) {
        this.attack.cancel(); // кувырок прерывает атаку
        this.facing = directionFromVector(dir, this.facing);
        this.playAnimation('roll', true);
        this.lastTrailAt = -Infinity;
        getAudio().play('roll');
      }
    }

    if (this.roll.update(now)) {
      const d = this.roll.direction;
      this.setVelocity(d.x * WARRIOR.roll.speed, d.y * WARRIOR.roll.speed);
      if (now - this.lastTrailAt >= WARRIOR.roll.trailIntervalMs) {
        this.lastTrailAt = now;
        effects.afterimage(this, accent);
      }
      return;
    }

    if (input.justPressed(bindings.attack) && !this.attack.isActive(now)) {
      const angle = this.opts.aim(this, this.lastMoveDir);
      this.attack.start(now, angle);
      this.facing = directionFromVector({ x: Math.cos(angle), y: Math.sin(angle) }, this.facing);
      this.playAnimation('attack', true);
      effects.slash(this, angle, accent);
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
      if (enemy.takeDamage(a.damage, now, origin)) getAudio().play('hit');
    }
  }
}
