import { readPref, writePref } from '../core/storage';

/**
 * Game sounds, synthesized with Web Audio (oscillators and gain envelopes):
 * no audio files, no dependency. The context is created on `unlock()`, which
 * runs when the player starts the game (browsers only allow audio after a
 * gesture). Without Web Audio, or if it is blocked, the game is silent and
 * nothing throws. On/off is saved as `pxe-sound` ('on' | 'off'), on by default.
 */
export type SoundName =
  | 'jump'
  | 'flap'
  | 'wall'
  | 'land'
  | 'fish'
  | 'portal'
  | 'peck'
  | 'freeze'
  | 'step'
  | 'win'
  | 'ui';

const PREF = 'pxe-sound';
const MASTER = 0.25;

/** One tone: wave, start and end frequency (Hz), length (s), delay (s), volume. */
interface Tone {
  type: OscillatorType;
  from: number;
  to: number;
  len: number;
  at?: number;
  vol?: number;
}

const SOUNDS: Record<SoundName, Tone[]> = {
  jump: [{ type: 'square', from: 330, to: 660, len: 0.12, vol: 0.35 }],
  flap: [
    { type: 'triangle', from: 520, to: 880, len: 0.08 },
    { type: 'triangle', from: 600, to: 980, len: 0.08, at: 0.07 },
  ],
  wall: [{ type: 'square', from: 260, to: 720, len: 0.14, vol: 0.35 }],
  land: [{ type: 'sine', from: 160, to: 60, len: 0.12, vol: 0.8 }],
  fish: [
    { type: 'sine', from: 880, to: 880, len: 0.08 },
    { type: 'sine', from: 1320, to: 1320, len: 0.12, at: 0.08 },
  ],
  portal: [{ type: 'sawtooth', from: 200, to: 1200, len: 0.3, vol: 0.25 }],
  peck: [{ type: 'square', from: 1400, to: 900, len: 0.04, vol: 0.3 }],
  freeze: [{ type: 'sine', from: 2000, to: 2600, len: 0.05, vol: 0.15 }],
  step: [
    { type: 'triangle', from: 660, to: 660, len: 0.08 },
    { type: 'triangle', from: 990, to: 990, len: 0.12, at: 0.09 },
  ],
  win: [
    { type: 'triangle', from: 523, to: 523, len: 0.14 },
    { type: 'triangle', from: 659, to: 659, len: 0.14, at: 0.14 },
    { type: 'triangle', from: 784, to: 784, len: 0.14, at: 0.28 },
    { type: 'triangle', from: 1047, to: 1047, len: 0.4, at: 0.42 },
  ],
  ui: [{ type: 'sine', from: 700, to: 700, len: 0.05, vol: 0.4 }],
};

/** Minimum time between two plays of the same sound (s): ice freezing can come in bursts. */
const MIN_GAP: Partial<Record<SoundName, number>> = { freeze: 0.15, land: 0.1 };

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private isMuted: boolean;
  private readonly last = new Map<SoundName, number>();

  constructor(private readonly make: () => AudioContext | null = defaultContext) {
    this.isMuted = readPref(PREF) === 'off';
  }

  get muted(): boolean {
    return this.isMuted;
  }

  setMuted(m: boolean): void {
    this.isMuted = m;
    writePref(PREF, m ? 'off' : 'on');
  }

  /** Flips sound on/off; returns the new muted state. */
  toggle(): boolean {
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  /** Creates (or resumes) the audio context. Call from a player gesture. */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = this.make();
        if (this.ctx) {
          this.master = this.ctx.createGain();
          this.master.gain.value = MASTER;
          this.master.connect(this.ctx.destination);
        }
      }
      void this.ctx?.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  play(name: SoundName): void {
    const ctx = this.ctx;
    const master = this.master;
    if (this.isMuted || !ctx || !master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const gap = MIN_GAP[name];
    if (gap !== undefined && now - (this.last.get(name) ?? -1) < gap) return;
    this.last.set(name, now);
    try {
      for (const t of SOUNDS[name]) {
        const start = now + (t.at ?? 0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = t.type;
        osc.frequency.setValueAtTime(t.from, start);
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, t.to), start + t.len);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(t.vol ?? 0.5, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + t.len);
        osc.connect(gain).connect(master);
        osc.start(start);
        osc.stop(start + t.len + 0.02);
      }
    } catch {
      // A failed sound must never stop the game.
    }
  }

  suspend(): void {
    void this.ctx?.suspend().catch(() => undefined);
  }

  resume(): void {
    void this.ctx?.resume().catch(() => undefined);
  }

  close(): void {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.master = null;
  }
}

function defaultContext(): AudioContext | null {
  const Ctor =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
  return Ctor ? new Ctor() : null;
}
