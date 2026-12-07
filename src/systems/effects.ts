import Phaser from 'phaser';
import { DISPLAY, FX, ROOM, WARRIOR } from '../config/game';
import { drawSlash } from '../graphics/placeholders';
import { spinRotationAt } from '../utils/geometry';

/** Визуальные эффекты: шлейф деша, круговой взмах, дуга удара врага, летающая пыль. Смерть врагов — deathFx.ts. */
export class Effects {
  private readonly dust: Array<{ img: Phaser.GameObjects.Image; vx: number; vy: number; phase: number }> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  /** Полупрозрачный силуэт, который тает на месте (шлейф деша). */
  afterimage(source: Phaser.GameObjects.Sprite, tint: number): void {
    const ghost = this.scene.add
      .image(source.x, source.y, source.texture.key, source.frame.name)
      .setOrigin(source.originX, source.originY)
      .setDepth(source.depth - 1)
      .setTint(tint)
      .setAlpha(0.55)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      duration: WARRIOR.dash.trailFadeMs,
      onComplete: () => ghost.destroy(),
    });
  }

  /** Дуга удара цветом `color`, повёрнутая на угол `angle` (радианы), вокруг центра бойца. */
  slash(source: Phaser.GameObjects.Sprite, angle: number, color: number, reach: number, arcDegrees: number): void {
    const key = `slash-${color.toString(16)}-${reach}-${arcDegrees}`;
    if (!this.scene.textures.exists(key)) drawSlash(this.scene, key, reach, arcDegrees, color);
    const img = this.scene.add
      .image(source.x, source.y - 10, key)
      .setRotation(angle)
      .setDepth(source.depth + 2)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.95);
    // Поворот считаем от angle сами: rotation в Phaser обёрнут в −π..π, и при angle ≈ π твин крутил бы почти круг.
    const fade = { t: 0 };
    this.scene.tweens.add({
      targets: fade,
      t: 1,
      duration: WARRIOR.attack.slashFadeMs,
      onUpdate: () => img.setRotation(angle + 0.35 * fade.t).setAlpha(0.95 * (1 - fade.t)),
      onComplete: () => img.destroy(),
    });
  }

  /**
   * Круговой взмах воина: яркий серп проходит полный круг — начинается за спиной,
   * идёт через верх и заканчивается под воином; за ним остаётся тающее кольцо.
   */
  spin(source: Phaser.GameObjects.Sprite, angle: number, color: number): void {
    const a = WARRIOR.attack;
    const blade = `spin-blade-${color.toString(16)}-${a.reach}`;
    const ring = `spin-ring-${color.toString(16)}-${a.reach}`;
    if (!this.scene.textures.exists(blade)) drawSlash(this.scene, blade, a.reach, 150, color);
    if (!this.scene.textures.exists(ring)) drawSlash(this.scene, ring, a.reach, 360, color);
    // Твин ведёт долю взмаха, а не rotation: Phaser оборачивает rotation в −π..π (см. spinRotationAt).
    const follow = (img: Phaser.GameObjects.Image) => () => img.setPosition(source.x, source.y - 10).setDepth(source.depth + 2);
    const head = this.scene.add
      .image(source.x, source.y - 10, blade)
      .setRotation(spinRotationAt(angle, 0))
      .setDepth(source.depth + 2)
      .setBlendMode(Phaser.BlendModes.ADD);
    const sweep = { t: 0 };
    this.scene.tweens.add({
      targets: sweep,
      t: 1,
      duration: a.sweepMs,
      ease: 'Cubic.easeOut',
      onUpdate: () => {
        head.setRotation(spinRotationAt(angle, sweep.t));
        follow(head)();
      },
      onComplete: () => {
        head.destroy();
        const trail = this.scene.add
          .image(source.x, source.y - 10, ring)
          .setRotation(angle)
          .setDepth(source.depth + 2)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setAlpha(0.7);
        this.scene.tweens.add({
          targets: trail,
          alpha: 0,
          duration: a.slashFadeMs,
          onUpdate: follow(trail),
          onComplete: () => trail.destroy(),
        });
      },
    });
  }

  /** Медленно плывущие светлые пылинки над полом. */
  createDust(): void {
    const w = ROOM.walkable;
    for (let i = 0; i < FX.dustParticles; i++) {
      const img = this.scene.add
        .image(Phaser.Math.Between(w.left, w.right), Phaser.Math.Between(20, w.bottom), i % 4 === 0 ? 'dust-teal' : 'dust')
        .setAlpha(Phaser.Math.FloatBetween(0.25, 0.7))
        .setDepth(10000)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.dust.push({ img, vx: Phaser.Math.FloatBetween(-4, 4), vy: Phaser.Math.FloatBetween(-6, -2), phase: Math.random() * 6 });
    }
  }

  update(deltaMs: number, now: number): void {
    const dt = deltaMs / 1000;
    for (const p of this.dust) {
      p.img.x += (p.vx + Math.sin(now / 900 + p.phase) * 3) * dt;
      p.img.y += p.vy * dt;
      if (p.img.y < 10) {
        p.img.y = DISPLAY.height - 12;
        p.img.x = Phaser.Math.Between(ROOM.walkable.left, ROOM.walkable.right);
      }
      if (p.img.x < 0) p.img.x = DISPLAY.width;
      if (p.img.x > DISPLAY.width) p.img.x = 0;
    }
  }
}
