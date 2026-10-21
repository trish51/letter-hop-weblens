// audio.ts — tiny synthesized chiptune sounds (no audio files).
// The AudioContext is created/resumed inside a user gesture (unlockAudio on the first tap).

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function unlockAudio(): void {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function suspendAudio(): void {
  if (ctx && ctx.state === "running") void ctx.suspend();
}
export function resumeAudio(): void {
  if (ctx && ctx.state === "suspended") void ctx.resume();
}
export function setMuted(m: boolean): void {
  muted = m;
}
export const isMuted = (): boolean => muted;

function tone(freq: number, at: number, dur: number, vol: number, type: OscillatorType = "square", slideTo?: number): void {
  if (!ctx || !master || muted) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

const N = (semi: number) => 440 * 2 ** (semi / 12); // semitones from A4

export const sfx = {
  /** Keyboard key / tile select. */
  key: () => tone(N(7), 0, 0.035, 0.05),
  select: () => tone(N(12), 0, 0.05, 0.05, "triangle"),
  /** A valid hop: a quick upward chirp, pitched up as you get closer to the end. */
  hop: (closeness01 = 0) => {
    const base = 3 + Math.round(closeness01 * 7);
    tone(N(base), 0, 0.07, 0.09);
    tone(N(base + 7), 0.06, 0.1, 0.08);
  },
  /** Not a word / not allowed. */
  bad: () => {
    tone(140, 0, 0.16, 0.1, "sawtooth", 90);
    tone(147, 0.01, 0.16, 0.05, "square", 95);
  },
  undo: () => tone(N(5), 0, 0.08, 0.06, "triangle", N(-2)),
  hint: () => {
    tone(N(15), 0, 0.06, 0.05, "triangle");
    tone(N(19), 0.07, 0.06, 0.05, "triangle");
    tone(N(22), 0.14, 0.1, 0.05, "triangle");
  },
  /** Solved: a little arpeggio fanfare. */
  solve: () => {
    const notes = [0, 4, 7, 12, 16, 19, 24];
    notes.forEach((s, i) => tone(N(s + 3), i * 0.07, 0.14, 0.08));
    tone(N(27), 0.5, 0.45, 0.07, "triangle");
    tone(N(15), 0.5, 0.45, 0.05, "square");
  },
  /** Hopper's croak when poked. */
  croak: () => {
    tone(190, 0, 0.11, 0.07, "square", 120);
    tone(170, 0.13, 0.13, 0.07, "square", 105);
  },
  /** Score count-up tick. */
  tick: () => tone(N(24), 0, 0.025, 0.03),
  button: () => tone(N(19), 0, 0.05, 0.06),
};
