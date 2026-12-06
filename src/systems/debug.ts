import Phaser from 'phaser';
import type { Fighter } from '../entities/Fighter';
import { boxInWorld } from './hitboxes';
import type { InputSystem } from './input';

/** Отладочный слой (клавиша 2): хитбоксы, тела столкновений и зажатые клавиши. */
export class DebugOverlay {
  visible = false;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;

  constructor(private readonly scene: Phaser.Scene, private readonly input: InputSystem) {
    this.gfx = scene.add.graphics().setDepth(20000);
    this.text = scene.add
      .text(16, 52, '', { fontFamily: 'monospace', fontSize: '8px', color: '#e8f7ff', backgroundColor: '#0b0a16cc' })
      .setDepth(20001)
      .setPadding(2, 1, 2, 1);
    this.apply();
  }

  toggle(): void {
    this.visible = !this.visible;
    this.apply();
  }

  private apply(): void {
    this.gfx.setVisible(this.visible);
    this.text.setVisible(this.visible);
  }

  update(now: number, fighters: readonly Fighter[], obstacles: readonly Phaser.Physics.Arcade.StaticBody[]): void {
    if (!this.visible) return;
    const g = this.gfx;
    g.clear();
    for (const o of obstacles) {
      g.lineStyle(1, 0x8888ff, 0.9).strokeRect(o.x, o.y, o.width, o.height);
    }
    for (const f of fighters) {
      const b = f.body;
      g.lineStyle(1, 0x50ff7a, 1).strokeRect(Math.round(b.x), Math.round(b.y), b.width, b.height);
      const hb = boxInWorld(f, f.stats.hurtbox);
      const inv = f.isInvulnerable(now);
      g.lineStyle(1, inv ? 0x00e5ff : 0xffd84a, 1).strokeRect(Math.round(hb.x), Math.round(hb.y), hb.width, hb.height);
    }
    const lines = [
      `FPS ${Math.round(this.scene.game.loop.actualFps)}`,
      `keys: ${this.input.heldCodes().join(' ') || '-'}`,
      ...fighters.map(
        (f) => `${(f as Fighter & { id?: string }).id ?? '?'} ${Math.round(f.x)},${Math.round(f.y)} ${f.facing}${f.isInvulnerable(now) ? ' INVULN' : ''}`,
      ),
      'green body  yellow hurtbox  cyan invuln',
    ];
    this.text.setText(lines);
  }
}
