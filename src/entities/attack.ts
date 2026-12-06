export interface AttackTuning {
  durationMs: number;
  hitStartMs: number;
  hitEndMs: number;
}

/**
 * Состояние удара без Phaser — легко тестировать.
 * Окно урона — часть удара; каждую цель удар задевает не больше одного раза.
 */
export class AttackState<T = unknown> {
  private startedAt = -Infinity;
  private active = false;
  angle = 0;
  private readonly hit = new Set<T>();

  constructor(private readonly tuning: AttackTuning) {}

  start(now: number, angle: number): boolean {
    if (this.isActive(now)) return false;
    this.active = true;
    this.startedAt = now;
    this.angle = angle;
    this.hit.clear();
    return true;
  }

  isActive(now: number): boolean {
    if (this.active && now - this.startedAt >= this.tuning.durationMs) this.active = false;
    return this.active;
  }

  inHitWindow(now: number): boolean {
    const t = now - this.startedAt;
    return this.isActive(now) && t >= this.tuning.hitStartMs && t < this.tuning.hitEndMs;
  }

  /** Отмечает цель задетой; false — если уже задета этим ударом. */
  markHit(target: T): boolean {
    if (this.hit.has(target)) return false;
    this.hit.add(target);
    return true;
  }

  cancel(): void {
    this.active = false;
  }
}
