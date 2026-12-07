import Phaser from 'phaser';
import { SHEETS } from '../config/animations';
import { CONTROLS, SPAWN, WARRIOR } from '../config/game';
import { Warrior } from '../entities/Warrior';
import { Skeleton } from '../entities/Skeleton';
import type { DeathFx } from './deathFx';
import type { Effects } from './effects';
import type { InputSystem } from './input';
import { autoAim, type Point } from './hitboxes';
import { SpawnClock, farthestPoint } from './spawnClock';

import type { Vec2 } from '../utils/vector';

/** Появление бойцов: игроки (Enter включает второго) и скелеты (по таймеру и на клавишу 1). */
export class Spawner {
  readonly players: Warrior[] = [];
  readonly skeletons: Skeleton[] = [];
  readonly clock: SpawnClock;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly input: InputSystem,
    private readonly effects: Effects,
    private readonly deathFx: DeathFx,
    private readonly hooks: {
      /** Игровое время (стоит во время хитстопа). */
      now: () => number;
      onPlayer: (w: Warrior) => void;
      onSkeleton: (s: Skeleton) => void;
      /** Курсор в координатах игры (для прицела игрока 2). */
      pointer: () => Point;
    },
  ) {
    this.clock = new SpawnClock(SPAWN.firstSkeletonMs, SPAWN.skeletonIntervalMs, SPAWN.maxSkeletons, hooks.now());
  }

  private enemies = () => this.skeletons.filter((s) => s.isAlive);
  private alivePlayers = () => this.players.filter((p) => p.isAlive);

  /** Игрок 1: по направлению движения с лёгким автоприцелом. */
  private aimByMovement = (w: Warrior, moveDir: Vec2): number => {
    const angle = Math.atan2(moveDir.y, moveDir.x);
    const a = WARRIOR.attack;
    return autoAim(w.center(), angle, this.enemies().map((e) => e.center()), a.autoAimDegrees, a.autoAimRange);
  };

  /** Игрок 2: в сторону курсора. */
  private aimByCursor = (w: Warrior): number => {
    const c = w.center();
    const p = this.hooks.pointer();
    return Math.atan2(p.y - c.y, p.x - c.x);
  };

  spawnPlayer1(): Warrior {
    const w = new Warrior(this.scene, SPAWN.player1.x, SPAWN.player1.y, {
      id: 'p1',
      sheet: SHEETS.warriorP1,
      bindings: CONTROLS.player1,
      input: this.input,
      effects: this.effects,
      accent: SHEETS.warriorP1.placeholder.accent,
      spawn: SPAWN.player1,
      aim: this.aimByMovement,
      enemies: this.enemies,
    });
    this.players.push(w);
    this.hooks.onPlayer(w);
    return w;
  }

  player2(): Warrior | undefined {
    return this.players.find((p) => p.id === 'p2');
  }

  togglePlayer2(): void {
    const existing = this.player2();
    if (existing) {
      this.players.splice(this.players.indexOf(existing), 1);
      existing.destroy();
      return;
    }
    const w = new Warrior(this.scene, SPAWN.player2.x, SPAWN.player2.y, {
      id: 'p2',
      sheet: SHEETS.warriorP2,
      bindings: CONTROLS.player2,
      input: this.input,
      effects: this.effects,
      accent: SHEETS.warriorP2.placeholder.accent,
      spawn: SPAWN.player2,
      aim: this.aimByCursor,
      enemies: this.enemies,
    });
    this.players.push(w);
    this.hooks.onPlayer(w);
  }

  /** Сколько скелетов на поле (умирающие не считаются). */
  skeletonCount(): number {
    return this.enemies().length;
  }

  /**
   * Выпустить скелета (в точке `at` или в самой далёкой от игроков). false — уже максимум.
   * `ignoreLimit` — только для автотестов нагрузки (клавиша 1 и таймер лимит соблюдают).
   */
  spawnSkeleton(at?: Point, ignoreLimit = false): boolean {
    if (!ignoreLimit && this.skeletonCount() >= SPAWN.maxSkeletons) return false;
    const p = at ?? farthestPoint(SPAWN.skeletonPoints, this.alivePlayers());
    const s = new Skeleton(this.scene, p.x, p.y, { effects: this.effects, deathFx: this.deathFx, now: this.hooks.now(), targets: this.alivePlayers });
    this.skeletons.push(s);
    s.once(Phaser.GameObjects.Events.DESTROY, () => {
      const i = this.skeletons.indexOf(s);
      if (i >= 0) this.skeletons.splice(i, 1);
    });
    this.hooks.onSkeleton(s);
    return true;
  }

  /** Раз в кадр: таймер появления скелетов. */
  update(now: number): void {
    if (this.clock.update(now, this.skeletonCount())) this.spawnSkeleton();
  }
}
