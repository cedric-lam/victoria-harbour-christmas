import { MUSIC } from "../render/config";

/**
 * A soft music-box version of "Silent Night" (Franz Gruber, 1818, public domain), synthesised with WebAudio: no
 * audio files. Each note is a few sine partials with a quick strike and a long ringing decay, like the tines of a
 * music box, over a quiet low note at the start of every bar. It loops with a short rest between verses.
 *
 * Nothing is created until `start()` is called from a click, so the page makes no sound and asks for no audio
 * until the user turns the music on (browsers only allow audio after a user gesture anyway). `stop()` mutes at
 * once and then suspends the audio context, so it costs nothing while off.
 */

/** Semitones above middle C. */
const N = { C4: 0, D4: 2, E4: 4, F4: 5, G4: 7, A4: 9, B4: 11, C5: 12, D5: 14, E5: 16, F5: 17, G5: 19 } as const;

/** The melody, as [note, length in eighth notes], in 6/8. */
const MELODY: readonly (readonly [number, number])[] = [
  // Silent night, holy night
  [N.G4, 3], [N.A4, 1], [N.G4, 2], [N.E4, 6],
  [N.G4, 3], [N.A4, 1], [N.G4, 2], [N.E4, 6],
  // All is calm, all is bright
  [N.D5, 4], [N.D5, 2], [N.B4, 6],
  [N.C5, 4], [N.C5, 2], [N.G4, 6],
  // Round yon virgin mother and child
  [N.A4, 4], [N.A4, 2], [N.C5, 3], [N.B4, 1], [N.A4, 2],
  [N.G4, 3], [N.A4, 1], [N.G4, 2], [N.E4, 6],
  // Holy infant so tender and mild
  [N.A4, 4], [N.A4, 2], [N.C5, 3], [N.B4, 1], [N.A4, 2],
  [N.G4, 3], [N.A4, 1], [N.G4, 2], [N.E4, 6],
  // Sleep in heavenly peace
  [N.D5, 4], [N.D5, 2], [N.F5, 3], [N.D5, 1], [N.B4, 2],
  [N.C5, 6], [N.E5, 6],
  // Sleep in heavenly peace
  [N.C5, 3], [N.G4, 1], [N.E4, 2], [N.G4, 3], [N.F4, 1], [N.D4, 2],
  [N.C4, 12],
];

/** One low note per bar of six eighths: C, G7 and F, two octaves under the tune. */
const BASS: readonly number[] = [0, 0, 0, 0, 7, 7, 0, 0, 5, 5, 0, 0, 5, 5, 0, 0, 7, 7, 0, 0, 0, 7, 0, 0];
/** Eighths of rest between one verse and the next. */
const REST = 6;

const freq = (semitones: number, octave = 0): number => 261.63 * Math.pow(2, semitones / 12 + octave);

export class MusicBox {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private timer: number | null = null;
  /** Audio-clock time at which the next verse starts. */
  private verseStart = 0;
  /** Index of the next melody note and bass note to schedule in the current verse. */
  private nextNote = 0;
  private nextBar = 0;
  private playing = false;

  get isPlaying(): boolean {
    return this.playing;
  }

  /** True once an audio context exists, that is after the first `start()`. */
  get hasAudioContext(): boolean {
    return this.ctx !== null;
  }

  /** Starts the music. Call from a click or key press. */
  async start(): Promise<void> {
    if (this.playing) return;
    // Marked as playing before the await, so a quick second click or a pending suspend cannot interleave.
    this.playing = true;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      // A soft low-pass takes the edge off the high partials; the compressor keeps the peaks gentle.
      const lowpass = this.ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 3600;
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -24;
      compressor.ratio.value = 4;
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(lowpass).connect(compressor).connect(this.ctx.destination);
    }
    const ctx = this.ctx;
    await ctx.resume();
    if (!this.playing) return;
    const now = ctx.currentTime;
    this.master!.gain.cancelScheduledValues(now);
    this.master!.gain.setValueAtTime(0, now);
    this.master!.gain.linearRampToValueAtTime(MUSIC.volume, now + 0.4);
    this.verseStart = now + 0.15;
    this.nextNote = 0;
    this.nextBar = 0;
    this.schedule();
    this.timer = window.setInterval(() => this.schedule(), 100);
  }

  /** Mutes at once and stops. */
  stop(): void {
    if (!this.playing || !this.ctx || !this.master) return;
    this.playing = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    // A 10 ms fade: silent to the ear at once, without a click.
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.01);
    const ctx = this.ctx;
    window.setTimeout(() => {
      if (!this.playing) void ctx.suspend();
    }, 60);
  }

  toggle(): Promise<void> | void {
    return this.playing ? this.stop() : this.start();
  }

  private noise: AudioBuffer | null = null;
  /** A little variety between firework sounds, without `Math.random`. */
  private jitterSeed = 7;
  private readonly recentSounds: Record<"launch" | "burst", number[]> = { launch: [], burst: [] };
  private jitter(): number {
    this.jitterSeed = (this.jitterSeed * 16807) % 2147483647;
    return this.jitterSeed / 2147483647;
  }

  /**
   * A soft firework sound, only while the music is playing: a muffled whoosh for a launch, a low thump with a
   * short crackle for a burst. Quiet, under the same master volume, so the mute silences it at once.
   */
  firework(kind: "launch" | "burst"): void {
    if (!this.playing || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    // Volleys and the finale send many shells at once. Play at most three sounds of a kind in any 0.4 s, each a
    // little quieter than the one before, so a volley is no louder than a single shell plus a little.
    const recent = (this.recentSounds[kind] = this.recentSounds[kind].filter((t) => ctx.currentTime - t < 0.4));
    if (recent.length >= 3) return;
    recent.push(ctx.currentTime);
    const level = MUSIC.fireworkLevel / (1 + 0.6 * (recent.length - 1));
    if (!this.noise) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let s = 12345;
      for (let i = 0; i < data.length; i++) {
        s = (s * 16807) % 2147483647;
        data[i] = (s / 2147483647) * 2 - 1;
      }
      this.noise = buffer;
    }
    const now = ctx.currentTime + 0.02;
    const burst = (at: number, length: number, level: number, type: BiquadFilterType, freq: number): void => {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level, at + 0.01);
      g.gain.exponentialRampToValueAtTime(1e-4, at + length);
      src.connect(filter).connect(g).connect(this.master!);
      src.start(at, this.jitter() * 0.5);
      src.stop(at + length + 0.05);
    };
    if (kind === "launch") {
      burst(now, 0.7, level * 0.25, "bandpass", 900);
      return;
    }
    // The thump: a low sine falling in pitch, and filtered noise.
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(level, now + 0.01);
    g.gain.exponentialRampToValueAtTime(1e-4, now + 0.7);
    osc.connect(g).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.75);
    burst(now, 0.9, level * 0.6, "lowpass", 500);
    for (let i = 0; i < 6; i++) burst(now + 0.25 + i * 0.09 + this.jitter() * 0.05, 0.06, level * 0.18, "highpass", 3000);
  }

  /** Schedules every note that starts in the next half second. */
  private schedule(): void {
    const ctx = this.ctx!;
    const e = MUSIC.eighth;
    const horizon = ctx.currentTime + 0.5;
    for (;;) {
      let offset = 0;
      for (let i = 0; i < this.nextNote; i++) offset += MELODY[i]![1];
      const melodyAt = this.nextNote < MELODY.length ? this.verseStart + offset * e : Infinity;
      const barAt = this.nextBar < BASS.length ? this.verseStart + this.nextBar * 6 * e : Infinity;
      const at = Math.min(melodyAt, barAt);
      if (at === Infinity) {
        // End of the verse: start the next after a short rest.
        this.verseStart += (BASS.length * 6 + REST) * e;
        this.nextNote = 0;
        this.nextBar = 0;
        continue;
      }
      if (at > horizon) break;
      if (melodyAt <= barAt) {
        const [note, length] = MELODY[this.nextNote]!;
        this.tine(freq(note), melodyAt, Math.max(1.2, length * e * 1.6), 0.22);
        this.nextNote++;
      } else {
        this.tine(freq(BASS[this.nextBar]!, -1), barAt, 2.4, 0.1);
        this.tine(freq(BASS[this.nextBar]! + 7, -1), barAt + 3 * e, 1.6, 0.05);
        this.nextBar++;
      }
    }
  }

  /** One struck tine: a bright strike settling into a pure ringing tone. */
  private tine(f: number, at: number, ring: number, level: number): void {
    const ctx = this.ctx!;
    const partials: readonly (readonly [number, number, number])[] = [
      // [frequency ratio, level, decay share]
      [1, 1, 1],
      [2, 0.28, 0.45],
      [4.2, 0.08, 0.15],
    ];
    for (const [ratio, l, decay] of partials) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = f * ratio;
      const g = ctx.createGain();
      const peak = level * l;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.006);
      g.gain.exponentialRampToValueAtTime(Math.max(1e-4, peak * 0.001), at + ring * decay);
      osc.connect(g).connect(this.master!);
      osc.start(at);
      osc.stop(at + ring * decay + 0.05);
    }
  }
}
