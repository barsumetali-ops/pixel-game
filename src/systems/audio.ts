import { SOUND } from '../config/game';
import { SOUNDS, type SoundDef, type SoundId, type Voice } from '../config/sounds';

/**
 * Файлы-замены звуков из /assets встраиваются в сборку как data:-строки (?inline),
 * поэтому игра не скачивает файлы во время работы и открывается даже с диска (file://).
 */
const SOUND_FILES = import.meta.glob('/assets/*.{wav,mp3,ogg}', {
  eager: true,
  query: '?inline',
  import: 'default',
}) as Record<string, string>;

/** Файл-замена для звука: точное имя из `file` или то же имя с другим расширением. */
export function soundFileFor(def: SoundDef, files: Record<string, string> = SOUND_FILES): string | undefined {
  const base = def.file.replace(/\.[a-z0-9]+$/i, '');
  for (const ext of [def.file.slice(base.length), '.wav', '.mp3', '.ogg']) {
    const hit = files[`/assets/${base}${ext}`];
    if (hit) return hit;
  }
  return undefined;
}

function dataUriToArrayBuffer(uri: string): ArrayBuffer {
  const comma = uri.indexOf(',');
  const meta = uri.slice(0, comma);
  const payload = uri.slice(comma + 1);
  if (!meta.includes(';base64')) return new TextEncoder().encode(decodeURIComponent(payload)).buffer as ArrayBuffer;
  const bin = atob(payload);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/**
 * Звуки на Web Audio. Браузер разрешает звук только после действия игрока, поэтому
 * AudioContext создаётся при первом нажатии клавиши или кнопки мыши; до этого play() молчит.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly buffers = new Map<SoundId, AudioBuffer>();
  enabled: boolean = SOUND.enabled;
  /** Сколько раз звучал каждый звук (для автотестов и отладки). */
  readonly played: Partial<Record<SoundId, number>> = {};
  /** Высота тона последних звуков (для автотестов и отладки). */
  readonly lastPitch: Partial<Record<SoundId, number>> = {};

  constructor(target: Window = window) {
    const unlock = () => this.unlock();
    for (const type of ['keydown', 'mousedown', 'pointerdown', 'touchstart'] as const) {
      target.addEventListener(type, unlock, { capture: true });
    }
  }

  get unlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = SOUND.masterVolume;
        this.master.connect(this.ctx.destination);
        this.noise = this.makeNoise(this.ctx);
        this.decodeOverrides(this.ctx);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      // Нет звука — играем без него.
    }
  }

  /** Звуки, взятые из файлов /assets (а не синтеза). */
  fromFiles(): SoundId[] {
    return [...this.buffers.keys()];
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  /**
   * Сыграть звук. pitch — высота тона (1 — как есть, 1.1 — на 10% выше),
   * volume — множитель громкости этого раза.
   */
  play(id: SoundId, opts: { pitch?: number; volume?: number } = {}): void {
    const pitch = opts.pitch ?? 1;
    this.played[id] = (this.played[id] ?? 0) + 1;
    this.lastPitch[id] = pitch;
    const ctx = this.ctx;
    if (!this.enabled || !ctx || !this.master || ctx.state !== 'running') return;
    const def: SoundDef = SOUNDS[id];
    const out = ctx.createGain();
    out.gain.value = def.volume * (opts.volume ?? 1);
    out.connect(this.master);
    const file = this.buffers.get(id);
    if (file) {
      const src = ctx.createBufferSource();
      src.buffer = file;
      src.playbackRate.value = pitch;
      src.connect(out);
      src.start();
      return;
    }
    for (const v of def.voices) this.playVoice(ctx, out, v, pitch);
  }

  private playVoice(ctx: AudioContext, out: AudioNode, v: Voice, pitch = 1): void {
    const t0 = ctx.currentTime + (v.delayMs ?? 0) / 1000;
    const dur = v.durationMs / 1000;
    const t1 = t0 + dur;
    const env = ctx.createGain();
    const attack = Math.min((v.attackMs ?? 5) / 1000, dur * 0.9);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, v.gain), t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    let src: AudioScheduledSourceNode;
    if (v.wave === 'noise') {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      n.playbackRate.value = pitch;
      src = n;
    } else {
      const o = ctx.createOscillator();
      o.type = v.wave;
      const [f0, f1] = v.freq ?? [440, 440];
      o.frequency.setValueAtTime(f0 * pitch, t0);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1 * pitch), t1);
      src = o;
    }

    let node: AudioNode = src;
    if (v.filter) {
      const f = ctx.createBiquadFilter();
      f.type = v.filter.type;
      f.Q.value = v.filter.q ?? 0.7;
      f.frequency.setValueAtTime(v.filter.freq[0] * pitch, t0);
      f.frequency.exponentialRampToValueAtTime(Math.max(1, v.filter.freq[1] * pitch), t1);
      node.connect(f);
      node = f;
    }
    if (v.tremoloHz) {
      const trem = ctx.createGain();
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.type = 'square';
      lfo.frequency.value = v.tremoloHz * pitch;
      depth.gain.value = 0.5;
      trem.gain.value = 0.5;
      lfo.connect(depth).connect(trem.gain);
      lfo.start(t0);
      lfo.stop(t1 + 0.05);
      node.connect(trem);
      node = trem;
    }
    node.connect(env).connect(out);
    src.start(t0);
    src.stop(t1 + 0.05);
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private decodeOverrides(ctx: AudioContext): void {
    for (const id of Object.keys(SOUNDS) as SoundId[]) {
      const uri = soundFileFor(SOUNDS[id]);
      if (!uri) continue;
      ctx
        .decodeAudioData(dataUriToArrayBuffer(uri))
        .then((buf) => this.buffers.set(id, buf))
        .catch(() => console.warn(`Не удалось прочитать звук ${SOUNDS[id].file}, играет синтез`));
    }
  }
}

let instance: AudioSystem | null = null;

/** Один на всю игру: переживает перезапуск комнаты (клавиша 3). */
export function getAudio(): AudioSystem {
  instance ??= new AudioSystem();
  return instance;
}
