/**
 * Игровое время сцены: идёт, только когда игра не стоит на хитстопе.
 * Вся логика (удары, замахи, перезарядки, вспышки) считается по нему, поэтому
 * хитстоп честно «останавливает» мир, а не съедает тайминги.
 */
export class GameClock {
  constructor(public now: number) {}

  advance(deltaMs: number): void {
    this.now += deltaMs;
  }
}

const clocks = new WeakMap<object, GameClock>();

export function attachClock(scene: object, clock: GameClock): void {
  clocks.set(scene, clock);
}

/** Игровое время сцены (если часов нет — время Phaser). */
export function gameNow(scene: { time: { now: number } }): number {
  return clocks.get(scene)?.now ?? scene.time.now;
}
