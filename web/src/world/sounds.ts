type Wave = OscillatorType;

interface Note {
  wave: Wave;
  from: number;
  to: number;
  seconds: number;
  volume: number;
  delay?: number;
}

const SOUNDS = {
  swing: [{ wave: "sawtooth", from: 520, to: 140, seconds: 0.11, volume: 0.05 }],
  hit: [
    { wave: "square", from: 220, to: 70, seconds: 0.1, volume: 0.12 },
    { wave: "triangle", from: 640, to: 180, seconds: 0.09, volume: 0.13 },
  ],
  pop: [
    { wave: "sine", from: 260, to: 980, seconds: 0.14, volume: 0.22 },
    { wave: "sine", from: 880, to: 1320, seconds: 0.12, volume: 0.1, delay: 0.08 },
  ],
  stone: [
    { wave: "triangle", from: 1480, to: 1180, seconds: 0.22, volume: 0.13 },
    { wave: "sine", from: 2217, to: 2217, seconds: 0.4, volume: 0.05 },
  ],
  hurt: [{ wave: "sawtooth", from: 190, to: 80, seconds: 0.2, volume: 0.13 }],
  jump: [{ wave: "sine", from: 240, to: 460, seconds: 0.12, volume: 0.08 }],
  gate: [
    { wave: "triangle", from: 880, to: 880, seconds: 0.12, volume: 0.14 },
    { wave: "triangle", from: 1319, to: 1319, seconds: 0.2, volume: 0.12, delay: 0.07 },
  ],
  hoof: [{ wave: "triangle", from: 130, to: 52, seconds: 0.055, volume: 0.13 }],
  land: [{ wave: "sine", from: 110, to: 34, seconds: 0.34, volume: 0.32 }],
  win: [523, 659, 784, 1047].map((pitch, i) => ({
    wave: "triangle" as Wave,
    from: pitch,
    to: pitch,
    seconds: 0.32,
    volume: 0.13,
    delay: i * 0.1,
  })),
  skill: [
    { wave: "sawtooth", from: 300, to: 1500, seconds: 0.2, volume: 0.05 },
    { wave: "sine", from: 660, to: 1980, seconds: 0.28, volume: 0.12 },
  ],
  toll: [
    { wave: "sine", from: 98, to: 96, seconds: 3.4, volume: 0.34 },
    { wave: "sine", from: 233, to: 231, seconds: 2.4, volume: 0.14 },
    { wave: "triangle", from: 294, to: 292, seconds: 1.7, volume: 0.07 },
    { wave: "sine", from: 523, to: 520, seconds: 1.1, volume: 0.05 },
  ],
  clang: [
    { wave: "square", from: 420, to: 190, seconds: 0.12, volume: 0.07 },
    { wave: "triangle", from: 1720, to: 1240, seconds: 0.2, volume: 0.09 },
  ],
  crumble: [
    { wave: "sawtooth", from: 90, to: 38, seconds: 0.4, volume: 0.1 },
    { wave: "square", from: 62, to: 30, seconds: 0.5, volume: 0.08, delay: 0.09 },
  ],
  ultimate: [
    { wave: "sine", from: 70, to: 32, seconds: 0.9, volume: 0.4 },
    { wave: "sawtooth", from: 180, to: 1200, seconds: 0.5, volume: 0.06 },
    { wave: "triangle", from: 784, to: 1568, seconds: 0.7, volume: 0.14, delay: 0.1 },
  ],
} satisfies Record<string, Note[]>;

export type SoundName = keyof typeof SOUNDS;

export class Sounds {
  muted = false;
  private context: AudioContext | undefined;

  play(name: SoundName): void {
    if (this.muted) return;
    this.context ??= new AudioContext();
    if (this.context.state === "suspended") void this.context.resume();
    for (const note of SOUNDS[name]) this.playNote(this.context, note);
  }

  dispose(): void {
    void this.context?.close();
  }

  private playNote(
    context: AudioContext,
    { wave, from, to, seconds, volume, delay = 0 }: Note,
  ): void {
    const start = context.currentTime + delay;
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.type = wave;
    tone.frequency.setValueAtTime(from, start);
    tone.frequency.exponentialRampToValueAtTime(to, start + seconds);
    level.gain.setValueAtTime(volume, start);
    level.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    tone.connect(level).connect(context.destination);
    tone.start(start);
    tone.stop(start + seconds);
  }
}
