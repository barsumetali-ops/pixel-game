import type { Vec2 } from '../utils/vector';

export interface RollTuning {
  durationMs: number;
  invulnerableMs: number;
  cooldownMs: number;
}

/**
 * Состояние кувырка без Phaser — легко тестировать.
 * Время передаётся снаружи (мс игрового времени).
 */
export class RollState {
  private startedAt = -Infinity;
  private endedAt = -Infinity;
  private active = false;
  direction: Vec2 = { x: 0, y: 1 };

  constructor(private readonly tuning: RollTuning) {}

  canStart(now: number): boolean {
    return !this.active && now - this.endedAt >= this.tuning.cooldownMs;
  }

  start(now: number, direction: Vec2): boolean {
    if (!this.canStart(now)) return false;
    this.active = true;
    this.startedAt = now;
    this.direction = direction;
    return true;
  }

  /** Возвращает true, пока кувырок идёт. */
  update(now: number): boolean {
    if (this.active && now - this.startedAt >= this.tuning.durationMs) {
      this.active = false;
      this.endedAt = this.startedAt + this.tuning.durationMs;
    }
    return this.active;
  }

  isRolling(): boolean {
    return this.active;
  }

  isInvulnerable(now: number): boolean {
    return now - this.startedAt < this.tuning.invulnerableMs && now >= this.startedAt;
  }

  /** Доля оставшейся перезарядки 0..1 (для интерфейса). */
  cooldownLeft(now: number): number {
    if (this.active) return 1;
    return Math.max(0, 1 - (now - this.endedAt) / this.tuning.cooldownMs);
  }

  reset(): void {
    this.active = false;
    this.startedAt = -Infinity;
    this.endedAt = -Infinity;
  }
}
