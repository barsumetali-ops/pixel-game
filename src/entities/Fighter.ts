import Phaser from 'phaser';
import { animationKey, type Direction, type SheetDef } from '../config/animations';
import { gameNow } from '../systems/clock';
import { boxInWorld, type BoxDef, type Point } from '../systems/hitboxes';

export interface FighterStats {
  maxHp: number;
  body: BoxDef;
  hurtbox: BoxDef;
}

/** Высота «ног» в кадре 32x32: точка (x, y) бойца — там, где он стоит. */
const FEET_Y = 29;
/** Центр корпуса — на столько выше ног (для ударов и прицела). */
const CENTER_UP = 10;

/**
 * Общая основа бойца: спрайт с физическим телом у ног, тень, направление взгляда,
 * здоровье, неуязвимость, хитбоксы, вспышка при уроне и отброс.
 * На ней построены Воин и Скелет; так же добавляются другие классы и враги.
 */
export abstract class Fighter extends Phaser.Physics.Arcade.Sprite {
  facing: Direction = 'down';
  hp: number;
  readonly shadow: Phaser.GameObjects.Image;
  declare body: Phaser.Physics.Arcade.Body;
  private currentAnim = '';
  private flashUntil = -Infinity;
  private knockUntil = -Infinity;
  private knockVel = { x: 0, y: 0 };
  /** Временная окраска (красная вспышка замаха и т. п.), поверх неё — белая вспышка урона. */
  protected overlayTint: number | null = null;

  protected constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    readonly sheet: SheetDef,
    readonly stats: FighterStats,
  ) {
    super(scene, x, y, sheet.key, 0);
    this.hp = stats.maxHp;
    this.setOrigin(0.5, FEET_Y / sheet.frameHeight);
    this.shadow = scene.add.image(x, y, 'shadow').setOrigin(0.5, 0.5);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body.setSize(stats.body.width, stats.body.height, false);
    this.body.setOffset(stats.body.offsetX, stats.body.offsetY);
    this.body.setCollideWorldBounds(true);
  }

  get isAlive(): boolean {
    return this.hp > 0;
  }

  /** Центр корпуса в мире. */
  center(): Point {
    return { x: this.x, y: this.y - CENTER_UP };
  }

  /** Неуязвим ли боец сейчас (деш, контратака…). */
  abstract isInvulnerable(now: number): boolean;

  abstract updateFighter(now: number, deltaMs: number): void;

  /** Нанести урон (from — откуда пришёл удар). Возвращает true, если урон прошёл. */
  takeDamage(amount: number, now: number, _from?: Point): boolean {
    if (!this.isAlive || this.isInvulnerable(now)) return false;
    this.hp = Math.max(0, this.hp - amount);
    return true;
  }

  /** Белая вспышка на `ms` миллисекунд. */
  flash(now: number, ms: number): void {
    this.flashUntil = now + ms;
  }

  isFlashing(now: number): boolean {
    return now < this.flashUntil;
  }

  /** Отбросить от точки `from` со скоростью `speed` на `ms`. */
  knockback(from: Point, speed: number, ms: number, now: number): void {
    const dx = this.x - from.x;
    const dy = this.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    this.knockVel = { x: (dx / len) * speed, y: (dy / len) * speed };
    this.knockUntil = now + ms;
  }

  /** Пока идёт отброс, он управляет скоростью. Возвращает true, если отброс идёт. */
  protected applyKnockback(now: number): boolean {
    if (now >= this.knockUntil) return false;
    this.setVelocity(this.knockVel.x, this.knockVel.y);
    return true;
  }

  hurtbox(): Phaser.Geom.Rectangle {
    return boxInWorld(this, this.stats.hurtbox);
  }

  playAnimation(name: string, restart = false): void {
    const key = animationKey(this.sheet.key, name, this.facing);
    if (key === this.currentAnim && !restart) return;
    this.currentAnim = key;
    this.anims.play(key, !restart);
  }

  protected preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    // Вспышки считаются по игровому времени (оно стоит во время хитстопа).
    const now = gameNow(this.scene);
    this.shadow.setPosition(Math.round(this.x), Math.round(this.y));
    this.setDepth(this.y);
    this.shadow.setDepth(this.y - 1000);
    if (now < this.flashUntil) {
      this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else if (this.overlayTint !== null) {
      this.setTint(this.overlayTint).setTintMode(Phaser.TintModes.FILL);
    } else {
      this.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
    }
  }

  destroy(fromScene?: boolean): void {
    this.shadow.destroy();
    super.destroy(fromScene);
  }
}
