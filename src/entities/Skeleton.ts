import Phaser from 'phaser';
import { SHEETS } from '../config/animations';
import { SKELETON, WARRIOR } from '../config/game';
import { PALETTE } from '../graphics/palette';
import { getAudio } from '../systems/audio';
import type { DeathFx } from '../systems/deathFx';
import type { Effects } from '../systems/effects';
import { inArc, type Point } from '../systems/hitboxes';
import { directionFromVector } from '../utils/vector';
import { Fighter } from './Fighter';
import { SkeletonBrain } from './skeletonBrain';

export interface SkeletonOptions {
  effects: Effects;
  deathFx: DeathFx;
  /** Игровое время в момент появления. */
  now: number;
  /** Кого атаковать (живые игроки). */
  targets: () => readonly Fighter[];
}

/**
 * Скелет: идёт к ближайшему игроку (60% скорости воина), замахивается 0,7 с с красной
 * вспышкой, бьёт на 20, отдыхает 1 с. От урона — белая вспышка и лёгкий отброс.
 */
export class Skeleton extends Fighter {
  readonly brain: SkeletonBrain;
  private strikeAngle = 0;
  private readonly speed = WARRIOR.moveSpeed * SKELETON.speedFactor;
  private readonly glow: Phaser.GameObjects.Image;
  /** Окончательно исчез (после анимации смерти). */
  gone = false;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly opts: SkeletonOptions) {
    super(scene, x, y, SHEETS.skeleton, SKELETON);
    this.brain = new SkeletonBrain(SKELETON, opts.now);
    this.glow = scene.add.image(x, y - 12, 'glow-red').setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    this.playAnimation('idle');
    // Поднимается из пола.
    this.setAlpha(0);
    scene.tweens.add({ targets: this, alpha: 1, duration: SKELETON.riseMs });
  }

  get debugStrikeAngle(): number {
    return this.strikeAngle;
  }

  isInvulnerable(): boolean {
    return false;
  }

  takeDamage(amount: number, now: number, from?: Point): boolean {
    if (!super.takeDamage(amount, now, from)) return false;
    this.flash(now, SKELETON.hurtFlashMs);
    if (from) this.knockback(from, SKELETON.knockback, SKELETON.knockbackMs, now);
    if (!this.isAlive) this.die(from);
    return true;
  }

  /** Смерть: белеет (хитстоп), потом разлетается кровью и костями — см. systems/deathFx.ts. */
  private die(from?: Point): void {
    this.overlayTint = 0xffffff;
    this.glow.setVisible(false);
    this.body.enable = false;
    this.setVelocity(0, 0);
    this.anims.pause();
    this.scene.tweens.killTweensOf(this);
    this.setAlpha(1);
    this.opts.deathFx.kill(this, from, SKELETON.deathType);
  }

  /** Разлетелся: спрайт больше не нужен. */
  burst(): void {
    this.gone = true;
    this.destroy();
  }

  private nearestTarget(): Fighter | null {
    let best: Fighter | null = null;
    let bestD = Infinity;
    for (const t of this.opts.targets()) {
      if (!t.isAlive) continue;
      const d = Phaser.Math.Distance.Between(this.x, this.y, t.x, t.y);
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    return best;
  }

  updateFighter(now: number): void {
    if (!this.isAlive) return;
    const target = this.nearestTarget();
    const dist = target ? Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y) : null;
    const event = this.brain.update(now, dist);

    if (event === 'windup' && target) {
      const c = this.center();
      const tc = target.center();
      this.strikeAngle = Math.atan2(tc.y - c.y, tc.x - c.x);
      this.facing = directionFromVector({ x: Math.cos(this.strikeAngle), y: Math.sin(this.strikeAngle) }, this.facing);
      this.playAnimation('windup', true);
      getAudio().play('skeletonWindup');
    } else if (event === 'strike') {
      this.playAnimation('strike', true);
      this.strike(now);
    }

    // Красная вспышка замаха: мигает всё чаще к удару, плюс красное свечение.
    const p = this.brain.windupProgress(now);
    if (this.brain.phase === 'windup') {
      const period = 140 - 90 * p;
      this.overlayTint = Math.floor((now - 0) / period) % 2 === 0 ? PALETTE.danger : null;
      this.glow.setVisible(true).setAlpha(0.4 + 0.6 * p).setPosition(this.x, this.y - 12).setDepth(this.depth + 1);
    } else {
      this.overlayTint = null;
      this.glow.setVisible(false);
    }

    if (this.applyKnockback(now)) return;

    if (this.brain.moves && target) {
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const len = Math.hypot(dx, dy) || 1;
      this.setVelocity((dx / len) * this.speed, (dy / len) * this.speed);
      this.facing = directionFromVector({ x: dx, y: dy }, this.facing);
      this.playAnimation('walk');
    } else {
      this.setVelocity(0, 0);
      if (this.brain.phase === 'chase' || this.brain.phase === 'recover' || this.brain.phase === 'rise') this.playAnimation('idle');
    }
  }

  /** Удар в зафиксированном при замахе направлении: деш в сторону спасает. */
  private strike(now: number): void {
    const origin = this.center();
    this.opts.effects.slash(this, this.strikeAngle, PALETTE.danger, SKELETON.strikeReach, SKELETON.strikeArcDegrees);
    for (const t of this.opts.targets()) {
      if (!t.isAlive) continue;
      if (inArc(origin, this.strikeAngle, SKELETON.strikeReach, SKELETON.strikeArcDegrees, t.center())) {
        t.takeDamage(SKELETON.damage, now, origin);
      }
    }
  }

  destroy(fromScene?: boolean): void {
    this.glow.destroy();
    super.destroy(fromScene);
  }
}
