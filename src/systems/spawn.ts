import Phaser from 'phaser';
import { SHEETS } from '../config/animations';
import { CONTROLS, SPAWN } from '../config/game';
import { Warrior } from '../entities/Warrior';
import type { Effects } from './effects';
import type { InputSystem } from './input';

/** Появление бойцов. На этапе 1 — игроки (Enter включает второго); скелеты добавятся на этапе 2. */
export class Spawner {
  readonly players: Warrior[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly input: InputSystem,
    private readonly effects: Effects,
    private readonly onSpawn: (w: Warrior) => void,
  ) {}

  spawnPlayer1(): Warrior {
    const w = new Warrior(this.scene, SPAWN.player1.x, SPAWN.player1.y, {
      id: 'p1',
      sheet: SHEETS.warriorP1,
      bindings: CONTROLS.player1,
      input: this.input,
      effects: this.effects,
      accent: SHEETS.warriorP1.placeholder.accent,
    });
    this.players.push(w);
    this.onSpawn(w);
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
    });
    this.players.push(w);
    this.onSpawn(w);
  }
}
