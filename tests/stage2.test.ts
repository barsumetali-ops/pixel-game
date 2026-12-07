import { describe, expect, it } from 'vitest';
import { SKELETON, SOUND, SPAWN, WARRIOR, CONTROLS } from '../src/config/game';
import { SOUNDS, soundDurationMs } from '../src/config/sounds';
import { SHEETS } from '../src/config/animations';
import { AttackState } from '../src/entities/attack';
import { SkeletonBrain } from '../src/entities/skeletonBrain';
import { autoAim, inArc, angleDiff } from '../src/utils/geometry';
import { SpawnClock, farthestPoint } from '../src/systems/spawnClock';
import { soundFileFor } from '../src/systems/audio';

const deg = (d: number) => (d * Math.PI) / 180;

describe('числа из ТЗ лежат в конфиге', () => {
  it('воин и скелет', () => {
    expect(WARRIOR.maxHp).toBe(100);
    expect(WARRIOR.attack.damage).toBe(20);
    expect(WARRIOR.attack.durationMs).toBe(350);
    expect(WARRIOR.respawnMs).toBe(5000);
    expect(SKELETON.maxHp).toBe(60);
    expect(SKELETON.speedFactor).toBe(0.6);
    expect(SKELETON.windupMs).toBe(700);
    expect(SKELETON.damage).toBe(20);
    expect(SKELETON.recoverMs).toBe(1000);
    expect(SPAWN.skeletonIntervalMs).toBe(20000);
    expect(SPAWN.maxSkeletons).toBe(5);
  });
  it('клавиши атаки: G у игрока 1, ЛКМ у игрока 2, M — звук', () => {
    expect(CONTROLS.player1.attack).toEqual(['KeyG']);
    expect(CONTROLS.player2.attack).toEqual(['Mouse0']);
    expect(CONTROLS.toggleSound).toEqual(['KeyM']);
    expect(SOUND.masterVolume).toBeGreaterThan(0);
  });
});

describe('удар', () => {
  it('длится 0,35 с, урон только в окне и по одной цели один раз', () => {
    const a = new AttackState<string>(WARRIOR.attack);
    expect(a.start(1000, 0)).toBe(true);
    expect(a.start(1100, 0)).toBe(false);
    expect(a.inHitWindow(1000 + WARRIOR.attack.hitStartMs - 1)).toBe(false);
    expect(a.inHitWindow(1000 + WARRIOR.attack.hitStartMs)).toBe(true);
    expect(a.markHit('скелет')).toBe(true);
    expect(a.markHit('скелет')).toBe(false);
    expect(a.isActive(1349)).toBe(true);
    expect(a.isActive(1350)).toBe(false);
    expect(a.start(1350, 0)).toBe(true);
    expect(a.markHit('скелет')).toBe(true);
  });
  it('узкая дуга (как удар скелета) задевает цель впереди и не задевает сзади и далеко', () => {
    const o = { x: 100, y: 100 };
    expect(inArc(o, 0, 30, 120, { x: 120, y: 100 })).toBe(true);
    expect(inArc(o, 0, 30, 120, { x: 115, y: 115 })).toBe(true);
    expect(inArc(o, 0, 30, 120, { x: 80, y: 100 })).toBe(false);
    expect(inArc(o, 0, 30, 120, { x: 140, y: 100 })).toBe(false);
  });
  it('удар воина круговой: задевает со всех сторон, но не дальше reach', () => {
    const a = WARRIOR.attack;
    expect(a.arcDegrees).toBe(360);
    const o = { x: 100, y: 100 };
    for (let deg = 0; deg < 360; deg += 15) {
      const r = (deg * Math.PI) / 180;
      expect(inArc(o, 0, a.reach, a.arcDegrees, { x: 100 + Math.cos(r) * (a.reach - 2), y: 100 + Math.sin(r) * (a.reach - 2) }), `${deg}°`).toBe(true);
    }
    expect(inArc(o, 0, a.reach, a.arcDegrees, { x: 100 - a.reach - 10, y: 100 })).toBe(false);
  });
  it('автоприцел доворачивает до 30° и не дальше', () => {
    const o = { x: 0, y: 0 };
    const near = { x: 40, y: 40 * Math.tan(deg(20)) };
    expect(angleDiff(autoAim(o, 0, [near], 30, 64), deg(20))).toBeLessThan(1e-9);
    const wide = { x: 40, y: 40 * Math.tan(deg(45)) };
    expect(autoAim(o, 0, [wide], 30, 64)).toBe(0);
    const far = { x: 100, y: 0 };
    expect(autoAim(o, deg(5), [far], 30, 64)).toBe(deg(5));
  });
});

describe('скелет', () => {
  const t = { ...SKELETON };
  it('идёт → замах 0,7 с → удар → пауза 1 с → снова идёт', () => {
    const b = new SkeletonBrain(t, 0);
    expect(b.update(100, 10)).toBe(null); // ещё поднимается
    b.update(t.riseMs, 100);
    expect(b.phase).toBe('chase');
    expect(b.moves).toBe(true);
    expect(b.update(1000, t.attackRange)).toBe('windup');
    expect(b.moves).toBe(false);
    expect(b.update(1000 + 699, 50)).toBe(null);
    expect(b.update(1000 + 700, 50)).toBe('strike');
    b.update(1700 + t.strikeMs, 50);
    expect(b.phase).toBe('recover');
    b.update(1700 + t.strikeMs + 999, 5);
    expect(b.phase).toBe('recover');
    b.update(1700 + t.strikeMs + 1000, 5);
    expect(b.phase).toBe('chase');
  });
  it('без живых игроков стоит', () => {
    const b = new SkeletonBrain(t, 0);
    b.update(t.riseMs, null);
    expect(b.update(5000, null)).toBe(null);
    expect(b.phase).toBe('chase');
  });
});

describe('появление скелетов', () => {
  it('каждые 20 с, при пяти на поле — пропуск', () => {
    const c = new SpawnClock(5000, 20000, 5, 0);
    expect(c.update(4999, 0)).toBe(false);
    expect(c.update(5000, 0)).toBe(true);
    expect(c.update(24999, 1)).toBe(false);
    expect(c.update(25000, 5)).toBe(false);
    expect(c.update(45000, 4)).toBe(true);
  });
  it('точка появления — подальше от игроков', () => {
    expect(farthestPoint(SPAWN.skeletonPoints, [{ x: 40, y: 70 }])).toEqual({ x: 440, y: 245 });
  });
});

describe('звуки', () => {
  it('у каждого звука есть рецепт и имя файла-замены', () => {
    for (const [id, def] of Object.entries(SOUNDS)) {
      expect(def.voices.length, id).toBeGreaterThan(0);
      expect(soundDurationMs(def), id).toBeGreaterThan(0);
      expect(soundDurationMs(def), id).toBeLessThan(1500);
      expect(def.file, id).toMatch(/\.(wav|mp3|ogg)$/);
    }
    for (const id of ['dash', 'swing', 'hit', 'skeletonWindup', 'playerHurt', 'playerDeath', 'respawn', 'killThud', 'killSplat', 'killCrunch']) expect(SOUNDS).toHaveProperty(id);
  });
  it('файл из /assets заменяет синтез, подходит и другое расширение', () => {
    const files = { '/assets/swing.mp3': 'data:audio/mpeg;base64,AA==' };
    expect(soundFileFor(SOUNDS.swing, files)).toBe('data:audio/mpeg;base64,AA==');
    expect(soundFileFor(SOUNDS.hit, files)).toBeUndefined();
  });
});

describe('листы спрайтов', () => {
  it('у скелета 4 анимации, у воина появилась атака', () => {
    expect(Object.keys(SHEETS.skeleton.animations)).toEqual(['idle', 'walk', 'windup', 'strike']);
    expect(SHEETS.warriorP1.animations.attack.frames).toBe(3);
  });
});
