import Phaser from 'phaser';
import type { Fighter } from '../entities/Fighter';
import type { Warrior } from '../entities/Warrior';
import { PALETTE } from '../graphics/palette';

/** Полоски здоровья над бойцами и отсчёт до возрождения. */
export class Hud {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly labels = new Map<Warrior, Phaser.GameObjects.Text>();

  constructor(private readonly scene: Phaser.Scene) {
    this.gfx = scene.add.graphics().setDepth(14000);
  }

  update(now: number, players: readonly Warrior[], enemies: readonly Fighter[]): void {
    const g = this.gfx;
    g.clear();
    for (const p of players) {
      if (p.isAlive) this.bar(p, p.accent, 16, -26);
      this.respawnLabel(p, now);
    }
    for (const e of enemies) {
      // У врагов полоска появляется после первого урона.
      if (e.isAlive && e.hp < e.stats.maxHp) this.bar(e, PALETTE.hpRed, 14, -27);
    }
    for (const [w, label] of this.labels) {
      if (!players.includes(w)) {
        label.destroy();
        this.labels.delete(w);
      }
    }
  }

  private bar(f: Fighter, color: number, width: number, dy: number): void {
    const x = Math.round(f.x - width / 2);
    const y = Math.round(f.y + dy);
    const filled = Math.min(width, Math.ceil((width * f.hp) / f.stats.maxHp));
    this.gfx.fillStyle(PALETTE.hpBack, 0.9).fillRect(x - 1, y - 1, width + 2, 4);
    this.gfx.fillStyle(color, 1).fillRect(x, y, filled, 2);
  }

  private respawnLabel(p: Warrior, now: number): void {
    let label = this.labels.get(p);
    if (p.isAlive) {
      label?.setVisible(false);
      return;
    }
    if (!label) {
      label = this.scene.add
        .text(0, 0, '', { fontFamily: 'monospace', fontSize: '8px', color: '#ffffff', backgroundColor: '#0b0a16cc' })
        .setOrigin(0.5, 1)
        .setPadding(2, 1, 2, 1)
        .setDepth(20003);
      this.labels.set(p, label);
    }
    const s = Math.max(0, Math.ceil((p.respawnAt - now) / 1000));
    label
      .setText(`${p.id === 'p1' ? 'Игрок 1' : 'Игрок 2'}: возрождение ${s}`)
      .setColor(p.id === 'p1' ? '#7fe3ff' : '#ff9fcd')
      .setPosition(Math.round(p.x), Math.round(p.y - 28))
      .setVisible(true);
  }
}
