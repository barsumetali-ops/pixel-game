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
  /** Деш: короткий резкий рывок воздуха. */
  dash: {
    file: 'dash.wav',
    volume: 0.5,
    voices: [
      { wave: 'noise', durationMs: 120, attackMs: 8, gain: 0.7, filter: { type: 'bandpass', freq: [900, 3200], q: 1.4 } },
      { wave: 'sine', freq: [260, 520], durationMs: 70, gain: 0.08 },
    ],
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
  /** Убийство, слой 1: низкий удар. Громкость слоёв, тон и серия — в src/config/kill-effects.ts. */
  killThud: {
    file: 'kill-thud.wav',
    volume: 1,
    voices: [
      { wave: 'sine', freq: [120, 38], durationMs: 240, attackMs: 2, gain: 0.9 },
      { wave: 'noise', durationMs: 110, attackMs: 2, gain: 0.5, filter: { type: 'lowpass', freq: [500, 90] } },
    ],
  },
  /** Убийство, слой 2: влажный шлепок. */
  killSplat: {
    file: 'kill-splat.wav',
    volume: 0.8,
    voices: [
      { wave: 'noise', durationMs: 170, attackMs: 3, gain: 0.8, tremoloHz: 32, filter: { type: 'bandpass', freq: [1100, 300], q: 1.6 } },
      { wave: 'sine', freq: [340, 110], durationMs: 90, gain: 0.25 },
    ],
  },
  /** Убийство, слой 3: хруст. */
  killCrunch: {
    file: 'kill-crunch.wav',
    volume: 0.7,
    voices: [
      { wave: 'noise', durationMs: 150, attackMs: 2, gain: 0.7, tremoloHz: 70, filter: { type: 'highpass', freq: [2600, 1400] } },
      { wave: 'square', freq: [1300, 380], delayMs: 10, durationMs: 45, gain: 0.08 },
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
