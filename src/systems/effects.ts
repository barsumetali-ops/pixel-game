import Phaser from 'phaser';
import { DISPLAY, FX, ROOM, WARRIOR } from '../config/game';

/** Визуальные эффекты. На этапе 1: шлейф кувырка и летающая пыль. */
export class Effects {
  private readonly dust: Array<{ img: Phaser.GameObjects.Image; vx: number; vy: number; phase: number }> = [];

  constructor(private readonly scene: Phaser.Scene) {}

  /** Полупрозрачный силуэт, который тает на месте (шлейф кувырка). */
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
      duration: WARRIOR.roll.trailFadeMs,
      onComplete: () => ghost.destroy(),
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
