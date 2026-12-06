export type SkeletonPhase = 'rise' | 'chase' | 'windup' | 'strike' | 'recover';

export interface SkeletonBrainTuning {
  attackRange: number;
  windupMs: number;
  strikeMs: number;
  recoverMs: number;
  riseMs: number;
}

/**
 * Поведение скелета без Phaser: идёт к цели → замах → удар → пауза → снова идёт.
 * `update` получает расстояние до ближайшего живого игрока (или null) и говорит, что делать.
 */
export class SkeletonBrain {
  phase: SkeletonPhase = 'rise';
  private phaseAt: number;

  constructor(private readonly t: SkeletonBrainTuning, now: number) {
    this.phaseAt = now;
  }

  private go(phase: SkeletonPhase, now: number): void {
    this.phase = phase;
    this.phaseAt = now;
  }

  /** Возвращает событие этого кадра: начать замах или нанести удар. */
  update(now: number, distance: number | null): 'windup' | 'strike' | null {
    const t = now - this.phaseAt;
    switch (this.phase) {
      case 'rise':
        if (t >= this.t.riseMs) this.go('chase', now);
        return null;
      case 'chase':
        if (distance !== null && distance <= this.t.attackRange) {
          this.go('windup', now);
          return 'windup';
        }
        return null;
      case 'windup':
        if (t >= this.t.windupMs) {
          this.go('strike', now);
          return 'strike';
        }
        return null;
      case 'strike':
        if (t >= this.t.strikeMs) this.go('recover', now);
        return null;
      case 'recover':
        if (t >= this.t.recoverMs) this.go('chase', now);
        return null;
    }
  }

  /** Двигаться ли к цели в этой фазе. */
  get moves(): boolean {
    return this.phase === 'chase';
  }

  /** Доля пройденного замаха 0..1 (для вспышки). */
  windupProgress(now: number): number {
    return this.phase === 'windup' ? Math.min(1, (now - this.phaseAt) / this.t.windupMs) : 0;
  }
}
