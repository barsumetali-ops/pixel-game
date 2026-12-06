/**
 * Все звуки игры в одном месте.
 *
 * Каждый звук по умолчанию синтезируется кодом (Web Audio) по рецепту ниже — файлы не нужны.
 * Чтобы заменить звук, положите файл в /assets под именем из поля `file`
 * (или с тем же именем и расширением .mp3 / .ogg) и пересоберите игру: файл встроится в сборку
 * и будет играть вместо синтеза. Громкость и вкл/выкл — SOUND в src/config/game.ts.
 */

export type Wave = 'sine' | 'square' | 'triangle' | 'sawtooth' | 'noise';

/** Один голос звука: тон или шум с огибающей и необязательным фильтром. */
export interface Voice {
  wave: Wave;
  /** Частота в начале и в конце (Гц); для шума не нужна. */
  freq?: [number, number];
  /** Задержка от начала звука, мс. */
  delayMs?: number;
  durationMs: number;
  /** Нарастание громкости, мс. */
  attackMs?: number;
  /** Громкость голоса 0..1. */
  gain: number;
  /** Фильтр: тип и частота среза в начале и в конце. */
  filter?: { type: BiquadFilterType; freq: [number, number]; q?: number };
  /** Дрожание громкости (Гц) — «дребезг» для костей. */
  tremoloHz?: number;
}

export interface SoundDef {
  /** Имя файла-замены в /assets. */
  file: string;
  /** Громкость этого звука относительно общей. */
  volume: number;
  voices: Voice[];
}

export const SOUNDS = {
  /** Кувырок: короткий шорох-взмах. */
  roll: {
    file: 'roll.wav',
    volume: 0.5,
    voices: [{ wave: 'noise', durationMs: 240, attackMs: 40, gain: 0.6, filter: { type: 'bandpass', freq: [500, 1600], q: 1.2 } }],
  },
  /** Взмах меча. */
  swing: {
    file: 'swing.wav',
    volume: 0.55,
    voices: [
      { wave: 'noise', durationMs: 150, attackMs: 10, gain: 0.7, filter: { type: 'bandpass', freq: [2600, 700], q: 2 } },
      { wave: 'triangle', freq: [900, 300], durationMs: 90, gain: 0.12 },
    ],
  },
  /** Попадание по врагу. */
  hit: {
    file: 'hit.wav',
    volume: 0.7,
    voices: [
      { wave: 'square', freq: [220, 60], durationMs: 110, gain: 0.35, filter: { type: 'lowpass', freq: [2400, 600] } },
      { wave: 'noise', durationMs: 60, gain: 0.5, filter: { type: 'highpass', freq: [1500, 1500] } },
    ],
  },
  /** Замах скелета: нарастающий скрип и дребезг костей. */
  skeletonWindup: {
    file: 'skeleton-windup.wav',
    volume: 0.45,
    voices: [
      { wave: 'sawtooth', freq: [160, 420], durationMs: 650, attackMs: 300, gain: 0.18, filter: { type: 'lowpass', freq: [800, 2200] } },
      { wave: 'noise', durationMs: 600, attackMs: 100, gain: 0.25, tremoloHz: 28, filter: { type: 'bandpass', freq: [2500, 3500], q: 3 } },
    ],
  },
  /** Скелет попал по игроку. */
  playerHurt: {
    file: 'player-hurt.wav',
    volume: 0.7,
    voices: [
      { wave: 'square', freq: [160, 70], durationMs: 200, gain: 0.3, filter: { type: 'lowpass', freq: [1800, 400] } },
      { wave: 'noise', durationMs: 90, gain: 0.35, filter: { type: 'lowpass', freq: [1200, 300] } },
    ],
  },
  /** Скелет рассыпался. */
  skeletonDeath: {
    file: 'skeleton-death.wav',
    volume: 0.5,
    voices: [
      { wave: 'noise', durationMs: 380, gain: 0.45, tremoloHz: 18, filter: { type: 'bandpass', freq: [3000, 900], q: 2 } },
      { wave: 'triangle', freq: [300, 90], durationMs: 300, gain: 0.15 },
    ],
  },
  /** Игрок погиб. */
  playerDeath: {
    file: 'player-death.wav',
    volume: 0.7,
    voices: [
      { wave: 'triangle', freq: [440, 70], durationMs: 700, gain: 0.35 },
      { wave: 'square', freq: [220, 40], durationMs: 600, gain: 0.12, filter: { type: 'lowpass', freq: [1200, 200] } },
    ],
  },
  /** Игрок возродился: короткое восходящее арпеджио. */
  respawn: {
    file: 'respawn.wav',
    volume: 0.5,
    voices: [
      { wave: 'triangle', freq: [523, 523], durationMs: 120, gain: 0.3 },
      { wave: 'triangle', freq: [659, 659], delayMs: 100, durationMs: 120, gain: 0.3 },
      { wave: 'triangle', freq: [784, 784], delayMs: 200, durationMs: 220, gain: 0.3 },
      { wave: 'sine', freq: [1568, 1568], delayMs: 200, durationMs: 260, gain: 0.08 },
    ],
  },
} satisfies Record<string, SoundDef>;

export type SoundId = keyof typeof SOUNDS;

/** Длительность звука по рецепту, мс. */
export function soundDurationMs(def: SoundDef): number {
  return Math.max(...def.voices.map((v) => (v.delayMs ?? 0) + v.durationMs));
}
