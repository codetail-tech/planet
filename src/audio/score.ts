import type { InstName } from './instruments';

export interface NoteEvent {
  time: number;      // 秒
  dur: number;       // 秒
  inst: InstName;
  midi: number;
  vel: number;       // 0–1
  tag?: string;
}

export interface BeatEvent {
  time: number;
  bar: number;       // 全曲小节号（从 1 开始）
  beat: number;      // 小节内拍号（从 1 开始）
  meter: number;
}

export interface SectionInfo {
  time: number;
  end: number;
  name: string;
  caption: string;   // 演奏时浮现的诗句
  note: string;      // 乐曲结构说明（注记中显示）
  bar: number;
  meter: number;
  bpm: number;
}

export interface Score {
  title: string;
  duration: number;
  notes: NoteEvent[];
  beats: BeatEvent[];
  sections: SectionInfo[];
  /** 每小节的节奏型说明（用于节拍显示），按拍长给出 */
  rhythmHint?: number[];
}

const NOTE_BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'G3' → 55，'Eb4' → 63，'F#5' → 78 */
export function N(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE_BASE[m[1]] + acc;
}

export type Pitch = string | number;
const toMidi = (p: Pitch) => (typeof p === 'number' ? p : N(p));

export interface SectionOpts {
  name: string;
  caption: string;
  note: string;
  bars: number;
  meter: number;
  bpm: number;
  bpmEnd?: number;   // 段内线性变速（渐快/渐慢）
}

export class SectionWriter {
  constructor(
    private b: ScoreBuilder,
    private t0: number,
    private opts: SectionOpts,
  ) {}

  get meter() { return this.opts.meter; }
  get bars() { return this.opts.bars; }

  /** 段内拍位置（从段首起算的拍数）→ 绝对秒数 */
  timeAt(beats: number): number {
    const { bpm, bpmEnd, bars, meter } = this.opts;
    const B = bars * meter;
    if (!bpmEnd || bpmEnd === bpm) return this.t0 + (60 * beats) / bpm;
    const k = (bpmEnd - bpm) / B;
    return this.t0 + (60 / k) * Math.log((bpm + k * beats) / bpm);
  }

  /** 在第 bar 小节（0 起）第 beat 拍（0 起，可为小数）写一个或多个音 */
  note(bar: number, beat: number, durBeats: number, inst: InstName, pitch: Pitch | Pitch[], vel: number, tag?: string) {
    const pos = bar * this.opts.meter + beat;
    const time = this.timeAt(pos);
    const dur = this.timeAt(pos + durBeats) - time;
    for (const p of Array.isArray(pitch) ? pitch : [pitch]) {
      this.b.notes.push({ time, dur, inst, midi: toMidi(p), vel: Math.min(1, Math.max(0, vel)), tag });
    }
  }

  /** 按 [音, 拍数] 序列连续写旋律；音为 null 表示休止 */
  line(bar: number, beat: number, inst: InstName, seq: [Pitch | Pitch[] | null, number][], vel: number | ((i: number) => number), tag?: string) {
    let pos = bar * this.opts.meter + beat;
    seq.forEach(([p, d], i) => {
      if (p !== null) {
        const v = typeof vel === 'function' ? vel(i) : vel;
        this.note(0, pos, d * 0.98, inst, p, v, tag);
      }
      pos += d;
    });
  }

  /** 段内线性渐变的力度 */
  ramp(bar: number, from: number, to: number) {
    return from + ((to - from) * bar) / Math.max(1, this.opts.bars - 1);
  }
}

export class ScoreBuilder {
  notes: NoteEvent[] = [];
  beats: BeatEvent[] = [];
  sections: SectionInfo[] = [];
  private t = 0;
  private bar = 1;

  constructor(private title: string, private rhythmHint?: number[]) {}

  section(opts: SectionOpts, body: (s: SectionWriter) => void): this {
    const w = new SectionWriter(this, this.t, opts);
    body(w);
    for (let b = 0; b < opts.bars; b++) {
      for (let k = 0; k < opts.meter; k++) {
        this.beats.push({ time: w.timeAt(b * opts.meter + k), bar: this.bar + b, beat: k + 1, meter: opts.meter });
      }
    }
    const end = w.timeAt(opts.bars * opts.meter);
    this.sections.push({ time: this.t, end, name: opts.name, caption: opts.caption, note: opts.note, bar: this.bar, meter: opts.meter, bpm: opts.bpm });
    this.t = end;
    this.bar += opts.bars;
    return this;
  }

  /** 追加尾声留白（混响自然消散） */
  build(tail = 3): Score {
    this.notes.sort((a, b) => a.time - b.time);
    const lastNote = this.notes.reduce((m, n) => Math.max(m, n.time + n.dur), 0);
    return {
      title: this.title,
      duration: Math.max(this.t, lastNote) + tail,
      notes: this.notes,
      beats: this.beats,
      sections: this.sections,
      rhythmHint: this.rhythmHint,
    };
  }
}
