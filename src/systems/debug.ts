import Phaser from 'phaser';
import { SKELETON, WARRIOR } from '../config/game';
import type { Fighter } from '../entities/Fighter';
import type { Skeleton } from '../entities/Skeleton';
import type { Warrior } from '../entities/Warrior';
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
      .setScrollFactor(0)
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

  update(
    now: number,
    players: readonly Warrior[],
    skeletons: readonly Skeleton[],
    obstacles: readonly Phaser.Physics.Arcade.StaticBody[],
    extra: string[] = [],
  ): void {
    if (!this.visible) return;
    const fighters: Fighter[] = [...players, ...skeletons];
    const g = this.gfx;
    g.clear();
    for (const o of obstacles) {
      g.lineStyle(1, 0x8888ff, 0.9).strokeRect(o.x, o.y, o.width, o.height);
    }
    for (const f of fighters) {
      if (!f.isAlive) continue;
      const b = f.body;
      g.lineStyle(1, 0x50ff7a, 1).strokeRect(Math.round(b.x), Math.round(b.y), b.width, b.height);
      const hb = boxInWorld(f, f.stats.hurtbox);
      const inv = f.isInvulnerable(now);
      g.lineStyle(1, inv ? 0x00e5ff : 0xffd84a, 1).strokeRect(Math.round(hb.x), Math.round(hb.y), hb.width, hb.height);
    }
    // Дуги ударов: белая — окно урона воина, красная — удар скелета.
    for (const p of players) {
      if (p.isAlive && p.attack.isActive(now)) {
        const c = p.center();
        const color = p.attack.inHitWindow(now) ? 0xffffff : 0x777799;
        this.arc(c.x, c.y, WARRIOR.attack.reach, p.attack.angle, WARRIOR.attack.arcDegrees, color);
      }
    }
    for (const s of skeletons) {
      if (s.isAlive && (s.brain.phase === 'windup' || s.brain.phase === 'strike')) {
        const c = s.center();
        this.arc(c.x, c.y, SKELETON.strikeReach, s.debugStrikeAngle, SKELETON.strikeArcDegrees, 0xff3b4e);
      }
    }
    const lines = [
      `FPS ${Math.round(this.scene.game.loop.actualFps)}`,
      `keys: ${this.input.heldCodes().join(' ') || '-'}`,
      ...players.map(
        (f) => `${f.id} hp ${f.hp} ${Math.round(f.x)},${Math.round(f.y)} ${f.facing}${f.isInvulnerable(now) ? ' INVULN' : ''}`,
      ),
      `skeletons ${skeletons.filter((s) => s.isAlive).length}: ${skeletons.map((s) => `${s.hp}/${s.brain.phase}`).join(' ')}`,
      ...extra,
      'green body  yellow hurtbox  cyan invuln  arcs: hits',
    ];
    this.text.setText(lines);
  }

  private arc(x: number, y: number, r: number, angle: number, deg: number, color: number): void {
    const half = (deg * Math.PI) / 360;
    this.gfx.lineStyle(1, color, 0.9);
    this.gfx.beginPath();
    this.gfx.moveTo(x, y);
    this.gfx.arc(x, y, r, angle - half, angle + half);
    this.gfx.closePath();
    this.gfx.strokePath();
  }
}
