import Phaser from 'phaser';
import type { SheetDef } from '../config/animations';
import { WARRIOR, type PlayerBindings } from '../config/game';
import type { InputSystem } from '../systems/input';
import type { Effects } from '../systems/effects';
import { directionFromVector, vectorFromDirection } from '../utils/vector';
import { Fighter } from './Fighter';
import { RollState } from './roll';

export interface WarriorOptions {
  id: 'p1' | 'p2';
  sheet: SheetDef;
  bindings: PlayerBindings;
  input: InputSystem;
  effects: Effects;
  /** Цвет шлейфа и метки игрока. */
  accent: number;
}

/** Воин: ходьба в 8 направлениях и кувырок. Атака, контратака и выпад — на следующих этапах. */
export class Warrior extends Fighter {
  readonly id: 'p1' | 'p2';
  readonly roll = new RollState(WARRIOR.roll);
  private lastTrailAt = -Infinity;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly opts: WarriorOptions) {
    super(scene, x, y, opts.sheet, WARRIOR);
    this.id = opts.id;
    this.playAnimation('idle');
  }

  isInvulnerable(now: number): boolean {
    return this.roll.isInvulnerable(now);
  }

  updateFighter(now: number, _deltaMs = 0): void {
    const { input, bindings, effects, accent } = this.opts;
    const move = input.moveVector(bindings);

    if (!this.roll.isRolling() && input.justPressed(bindings.roll)) {
      const dir = move.x !== 0 || move.y !== 0 ? move : vectorFromDirection(this.facing);
      if (this.roll.start(now, dir)) {
        this.facing = directionFromVector(dir, this.facing);
        this.playAnimation('roll', true);
        this.lastTrailAt = -Infinity;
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

    this.setVelocity(move.x * WARRIOR.moveSpeed, move.y * WARRIOR.moveSpeed);
    this.facing = directionFromVector(move, this.facing);
    this.playAnimation(move.x !== 0 || move.y !== 0 ? 'walk' : 'idle');
  }
}
