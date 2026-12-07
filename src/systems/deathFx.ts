import Phaser from 'phaser';
import { ENEMY_DEATH, KILL, type EnemyDeathType } from '../config/kill-effects';
import { getAudio } from './audio';
import type { Point } from './hitboxes';
import type { Impact } from './impact';
import {
  KillCombo,
  between,
  intBetween,
  jitterPitch,
  launchDrop,
  pick,
  snapRotation,
  splitBudget,
  stepDrop,
  stepGib,
  type Bounds,
  type Drop,
  type Gib,
} from './gore';

/** Что нужно от врага, чтобы он умер «сочно». Подходит любой спрайт (скелет и будущие враги). */
export interface Dying {
  x: number;
  y: number;
  texture: Phaser.Textures.Texture;
  frame: Phaser.Textures.Frame;
  displayOriginX: number;
  displayOriginY: number;
  depth: number;
  /** Где у врага тело в кадре (из него режутся ошмётки). */
  stats: { hurtbox: { width: number; height: number; offsetX: number; offsetY: number } };
  center(): Point;
  /** Вызывается, когда враг разлетелся: убрать его спрайт. */
  burst(): void;
}

interface DropSlot extends Drop {
  img: Phaser.GameObjects.Image;
  active: boolean;
  size: number;
  color: number;
}

interface StainSlot {
  img: Phaser.GameObjects.Image;
  active: boolean;
  bornAt: number;
  life: number;
}

interface GibSlot extends Gib {
  img: Phaser.GameObjects.Image;
  active: boolean;
  restAt: number;
  /** Цвет капельки крови, которую ошмёток оставляет при первом касании пола. */
  color: number;
}

interface Pending {
  enemy: Dying;
  type: EnemyDeathType;
  angle: number;
  at: number;
}

const STAIN_DEPTH = -9500;

/**
 * Смерть врага: хитстоп → белая вспышка → разлёт крови и ошмётков, пятна, тряска, звук в три слоя.
 * Все капли, пятна и ошмётки — из заранее созданных пулов с лимитами (KILL.limits), поэтому
 * даже 10+ смертей сразу не создают новых объектов и не тормозят.
 */
export class DeathFx {
  private readonly drops: DropSlot[] = [];
  private readonly stains: StainSlot[] = [];
  private readonly gibs: GibSlot[] = [];
  private stainCursor = 0;
  private readonly pending: Pending[] = [];
  private readonly combo = new KillCombo(KILL.combo);
  private lastSoundAt = -Infinity;
  private realNow = 0;
  readonly stats = {
    kills: 0,
    bursts: 0,
    killSounds: 0,
    lastPitches: [] as number[],
    /** Тон серии (без случайного сдвига) у последнего звука убийства. */
    lastBasePitch: 1,
    comboStep: 0,
    maxDropsAlive: 0,
    dropsSpawned: 0,
    wallStains: 0,
  };

  constructor(
    scene: Phaser.Scene,
    private readonly impact: Impact,
    private readonly bounds: Bounds,
  ) {
    const L = KILL.limits;
    for (let i = 0; i < L.bloodDrops; i++) {
      const img = scene.add.image(0, 0, 'px').setOrigin(0, 0).setVisible(false);
      this.drops.push({ img, active: false, size: 1, color: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 });
    }
    for (let i = 0; i < L.stains; i++) {
      const img = scene.add.image(0, 0, 'px').setOrigin(0, 0).setVisible(false).setDepth(STAIN_DEPTH);
      this.stains.push({ img, active: false, bornAt: 0, life: 0 });
    }
    for (let i = 0; i < L.gibs; i++) {
      const img = scene.add.image(0, 0, 'px').setVisible(false);
      this.gibs.push({ img, active: false, restAt: 0, color: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, spin: 0, resting: false, bounces: 0 });
    }
  }

  /**
   * Враг убит ударом из точки `from`. Сразу: хитстоп и звук; враг белеет.
   * Через KILL.flash.ms (и не раньше конца хитстопа) — разлетается.
   */
  kill(enemy: Dying, from: Point | undefined, type: EnemyDeathType): void {
    const now = this.realNow;
    this.stats.kills++;
    const c = enemy.center();
    const angle = from ? Math.atan2(c.y - from.y, c.x - from.x) : Math.random() * Math.PI * 2;
    this.impact.hitStop(now, KILL.hitStop.ms, KILL.hitStop.minGapMs);
    this.stats.comboStep = this.combo.register(now);
    if (now - this.lastSoundAt >= KILL.sound.minGapMs) {
      this.lastSoundAt = now;
      this.playKillSound();
    }
    this.pending.push({ enemy, type, angle, at: now + KILL.flash.ms });
  }

  private playKillSound(): void {
    const s = KILL.sound;
    const base = this.combo.pitch();
    this.stats.lastBasePitch = base;
    const audio = getAudio();
    const layers = [
      ['killThud', s.layers.thud],
      ['killSplat', s.layers.splat],
      ['killCrunch', s.layers.crunch],
    ] as const;
    this.stats.lastPitches = [];
    for (const [id, vol] of layers) {
      const pitch = jitterPitch(base, s.pitchRandom);
      this.stats.lastPitches.push(pitch);
      audio.play(id, { pitch, volume: s.volume * vol });
    }
    this.stats.killSounds++;
  }

  /** Раз в кадр. realNow — реальное время (мс), gameDeltaMs — 0 во время хитстопа. */
  update(realNow: number, gameDeltaMs: number): void {
    this.realNow = realNow;
    const frozen = this.impact.isFrozen(realNow);
    if (!frozen) this.burstDue(realNow);
    const dt = gameDeltaMs / 1000;
    if (dt > 0) {
      this.updateDrops(dt, realNow);
      this.updateGibs(dt, realNow);
    }
    this.updateStains(realNow);
  }

  /** Все разлёты, чьё время пришло, — вместе: капли делятся поровну в пределах лимита. */
  private burstDue(now: number): void {
    const due: Pending[] = [];
    for (let i = this.pending.length - 1; i >= 0; i--) {
      if (now >= this.pending[i].at) due.push(...this.pending.splice(i, 1));
    }
    if (due.length === 0) return;
    const free = this.drops.reduce((n, d) => n + (d.active ? 0 : 1), 0);
    const wanted = due.map((p) => Math.round(intBetween(KILL.blood.count) * ENEMY_DEATH[p.type].bloodAmount));
    const counts = splitBudget(free, wanted);
    due.forEach((p, i) => {
      const def = ENEMY_DEATH[p.type];
      this.spawnBlood(p.enemy, p.angle, counts[i], def.bloodColors);
      this.spawnGibs(p.enemy, p.angle, intBetween(def.gibs), def.bloodColors[0]);
      p.enemy.burst();
      this.stats.bursts++;
    });
    this.impact.shake(now, KILL.shake.px, KILL.shake.ms);
  }

  private spawnBlood(enemy: Dying, angle: number, count: number, colors: readonly number[]): void {
    let made = 0;
    for (const d of this.drops) {
      if (made >= count) break;
      if (d.active) continue;
      Object.assign(d, launchDrop({ x: enemy.x, y: enemy.y }, angle, KILL.blood));
      d.active = true;
      d.size = pick(KILL.blood.sizes);
      d.color = pick(colors);
      d.img.setTint(d.color).setScale(d.size).setAlpha(1).setVisible(true);
      this.placeDrop(d);
      made++;
    }
    this.stats.dropsSpawned += made;
  }

  private placeDrop(d: DropSlot): void {
    const h = Math.floor(d.size / 2);
    d.img.setPosition(Math.round(d.x) - h, Math.round(d.y - d.z) - h).setDepth(d.y + 0.5);
  }

  private updateDrops(dt: number, now: number): void {
    let alive = 0;
    for (const d of this.drops) {
      if (!d.active) continue;
      const landed = stepDrop(d, dt, KILL.blood.gravity, this.bounds);
      if (landed) {
        d.active = false;
        d.img.setVisible(false);
        this.addStain(landed.x, landed.y, d.size, d.color, now);
        if (landed.kind === 'wall') this.stats.wallStains++;
      } else {
        this.placeDrop(d);
        alive++;
      }
    }
    this.stats.maxDropsAlive = Math.max(this.stats.maxDropsAlive, alive);
  }

  /** Пятно: при нехватке места заменяет самое старое. */
  private addStain(x: number, y: number, size: number, color: number, now: number): void {
    const s = this.stains[this.stainCursor];
    this.stainCursor = (this.stainCursor + 1) % this.stains.length;
    const h = Math.floor(size / 2);
    s.active = true;
    s.bornAt = now;
    s.life = between(KILL.stains.lifeMs);
    s.img
      .setPosition(Math.round(x) - h, Math.round(y) - h)
      .setScale(size)
      .setTint(color)
      .setAlpha(KILL.stains.alpha)
      .setVisible(true);
  }

  private updateStains(now: number): void {
    const { fadeMs, alpha } = KILL.stains;
    for (const s of this.stains) {
      if (!s.active) continue;
      const left = s.bornAt + s.life - now;
      if (left <= 0) {
        s.active = false;
        s.img.setVisible(false);
      } else if (left < fadeMs) {
        s.img.setAlpha((alpha * left) / fadeMs);
      }
    }
  }

  /** Ошмётки — кусочки текущего кадра врага: работает с любым спрайтом, и с картинками из /assets. */
  private spawnGibs(enemy: Dying, angle: number, count: number, color: number): void {
    const hb = enemy.stats.hurtbox;
    const cols = 2;
    const rows = 3;
    const cells: Array<{ x: number; y: number; w: number; h: number }> = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = Math.round((hb.width * c) / cols);
        const x1 = Math.round((hb.width * (c + 1)) / cols);
        const y0 = Math.round((hb.height * r) / rows);
        const y1 = Math.round((hb.height * (r + 1)) / rows);
        cells.push({ x: hb.offsetX + x0, y: hb.offsetY + y0, w: x1 - x0, h: y1 - y0 });
      }
    }
    // Случайные кусочки без повторов.
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const frame = enemy.frame;
    const tex = enemy.texture;
    const left = enemy.x - enemy.displayOriginX;
    const top = enemy.y - enemy.displayOriginY;
    const t = KILL.gibs;
    let made = 0;
    for (const g of this.gibs) {
      if (made >= Math.min(count, cells.length)) break;
      if (g.active) continue;
      const cell = cells[made];
      const name = `gib:${frame.name}:${cell.x},${cell.y},${cell.w},${cell.h}`;
      if (!tex.has(name)) tex.add(name, frame.sourceIndex, frame.cutX + cell.x, frame.cutY + cell.y, cell.w, cell.h);
      const wx = left + cell.x + cell.w / 2;
      const wy = top + cell.y + cell.h / 2;
      // Наружу от центра тела, с уклоном по направлению удара.
      const out = Math.atan2(wy - (top + hb.offsetY + hb.height / 2), wx - (left + hb.offsetX + hb.width / 2));
      const a = Math.atan2(Math.sin(out) + 1.6 * Math.sin(angle), Math.cos(out) + 1.6 * Math.cos(angle)) + (Math.random() - 0.5) * 0.6;
      const v = between(t.speed);
      Object.assign(g, {
        active: true,
        color,
        resting: false,
        bounces: 0,
        restAt: 0,
        x: wx,
        y: enemy.y + (Math.random() * 2 - 1) * 2,
        z: Math.max(1, enemy.y - wy),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.7,
        vz: between(t.upSpeed),
        rot: 0,
        spin: ((Math.random() < 0.5 ? -1 : 1) * between(t.spinDegPerSec) * Math.PI) / 180,
      });
      g.img.setTexture(tex.key, name).setOrigin(0.5, 0.5).setAlpha(1).setVisible(true);
      this.placeGib(g);
      made++;
    }
  }

  private placeGib(g: GibSlot): void {
    g.img
      .setPosition(Math.round(g.x), Math.round(g.y - g.z))
      .setRotation(snapRotation(g.rot, KILL.gibs.rotationStepDegrees))
      .setDepth(g.y);
  }

  private updateGibs(dt: number, now: number): void {
    const t = KILL.gibs;
    for (const g of this.gibs) {
      if (!g.active) continue;
      if (g.resting) {
        if (!g.restAt) g.restAt = now;
        const k = (now - g.restAt - t.lieMs) / t.fadeMs;
        if (k >= 1) {
          g.active = false;
          g.img.setVisible(false);
        } else if (k > 0) g.img.setAlpha(1 - k);
        continue;
      }
      if (stepGib(g, dt, t, this.bounds) && g.bounces === 1) {
        // На первом касании пола — капелька крови под ошмётком.
        this.addStain(g.x, g.y, 1, g.color, now);
      }
      this.placeGib(g);
    }
  }

  /** Для отладки и автотестов. */
  snapshot() {
    return {
      ...this.stats,
      drops: this.drops.filter((d) => d.active).length,
      stains: this.stains.filter((s) => s.active).length,
      gibs: this.gibs.filter((g) => g.active).length,
      pending: this.pending.length,
      limits: { ...KILL.limits },
    };
  }
}
