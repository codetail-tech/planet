import { makeImpulse, makeNoiseBuffer, playNote, type Bus, type Voice } from './instruments';
import type { BeatEvent, NoteEvent, Score, SectionInfo } from './score';

const LOOKAHEAD = 0.2;   // 提前安排的秒数
const TICK_MS = 25;

type Listener<T> = (e: T) => void;

/**
 * 合成音乐播放引擎。
 * 音频按 Web Audio 时钟精确预排；画面事件在每帧 update() 中按当前播放位置分发。
 */
export class MusicEngine {
  readonly ctx: AudioContext;
  readonly analyser: AnalyserNode;
  private bus: Bus;
  private master: GainNode;
  private score: Score | null = null;
  private voices: Voice[] = [];
  private timer: number | null = null;

  private origin = 0;           // 乐谱第 0 秒对应的 ctx 时间
  private pausedAt = 0;
  private playing = false;
  private schedIdx = 0;
  private noteIdx = 0;
  private beatIdx = 0;
  private sectionIdx = -1;

  private noteL: Listener<NoteEvent>[] = [];
  private beatL: Listener<BeatEvent>[] = [];
  private sectionL: Listener<SectionInfo | null>[] = [];
  private endL: Listener<void>[] = [];

  private freq: Uint8Array<ArrayBuffer>;
  private wave: Uint8Array<ArrayBuffer>;

  constructor() {
    this.ctx = new AudioContext({ latencyHint: 'playback' });
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.75;
    const dry = ctx.createGain();
    const conv = ctx.createConvolver();
    conv.buffer = makeImpulse(ctx);
    const wet = ctx.createGain(); wet.gain.value = 0.55;
    dry.connect(this.master);
    conv.connect(wet).connect(this.master);
    this.master.connect(comp).connect(this.analyser).connect(ctx.destination);
    this.bus = { ctx, dry, reverb: conv, noise: makeNoiseBuffer(ctx) };
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.wave = new Uint8Array(this.analyser.fftSize);
  }

  onNote(f: Listener<NoteEvent>) { this.noteL.push(f); }
  onBeat(f: Listener<BeatEvent>) { this.beatL.push(f); }
  onSection(f: Listener<SectionInfo | null>) { this.sectionL.push(f); }
  onEnd(f: Listener<void>) { this.endL.push(f); }

  get isPlaying() { return this.playing; }
  get current(): Score | null { return this.score; }
  get duration() { return this.score?.duration ?? 0; }
  get position(): number {
    if (!this.score) return 0;
    return this.playing ? Math.max(0, this.ctx.currentTime - this.origin) : this.pausedAt;
  }

  setVolume(v: number) { this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  load(score: Score) {
    this.stop();
    this.score = score;
    this.pausedAt = 0;
  }

  async play(from = this.pausedAt) {
    if (!this.score) return;
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.silence();
    this.origin = this.ctx.currentTime + 0.08 - from;
    this.seekIndices(from);
    this.playing = true;
    this.tick();
    if (this.timer === null) this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  pause() {
    if (!this.playing) return;
    this.pausedAt = this.position;
    this.playing = false;
    this.silence(0.08);
  }

  toggle() { return this.playing ? this.pause() : this.play(); }

  seek(sec: number) {
    if (!this.score) return;
    sec = Math.max(0, Math.min(this.score.duration - 0.1, sec));
    if (this.playing) this.play(sec);
    else { this.pausedAt = sec; this.seekIndices(sec); this.emitSection(true); }
  }

  stop() {
    this.playing = false;
    this.pausedAt = 0;
    this.silence(0.15);
    this.sectionIdx = -1;
    this.sectionL.forEach((f) => f(null));
  }

  /** 频谱能量（0–1），可指定频段比例 */
  level(lo = 0, hi = 1): number {
    this.analyser.getByteFrequencyData(this.freq);
    const a = Math.floor(lo * this.freq.length), b = Math.max(a + 1, Math.floor(hi * this.freq.length));
    let s = 0;
    for (let i = a; i < b; i++) s += this.freq[i];
    return s / ((b - a) * 255);
  }

  waveform(): Uint8Array {
    this.analyser.getByteTimeDomainData(this.wave);
    return this.wave;
  }

  /** 每帧调用：分发到达当前播放位置的画面事件 */
  update() {
    if (!this.score || !this.playing) return;
    const pos = this.position;
    const { notes, beats } = this.score;
    while (this.noteIdx < notes.length && notes[this.noteIdx].time <= pos) {
      const n = notes[this.noteIdx++];
      this.noteL.forEach((f) => f(n));
    }
    while (this.beatIdx < beats.length && beats[this.beatIdx].time <= pos) {
      const b = beats[this.beatIdx++];
      this.beatL.forEach((f) => f(b));
    }
    this.emitSection();
    if (pos >= this.score.duration) {
      this.playing = false;
      this.pausedAt = 0;
      this.seekIndices(0);
      this.endL.forEach((f) => f());
    }
  }

  private emitSection(force = false) {
    if (!this.score) return;
    const pos = this.position;
    const idx = this.score.sections.findIndex((s) => pos >= s.time && pos < s.end);
    if (idx !== this.sectionIdx || force) {
      this.sectionIdx = idx;
      const s = idx >= 0 ? this.score.sections[idx] : null;
      this.sectionL.forEach((f) => f(s));
    }
  }

  private seekIndices(pos: number) {
    if (!this.score) return;
    const first = (arr: { time: number }[]) => {
      let i = 0;
      while (i < arr.length && arr[i].time < pos) i++;
      return i;
    };
    this.schedIdx = first(this.score.notes);
    this.noteIdx = this.schedIdx;
    this.beatIdx = first(this.score.beats);
  }

  private tick() {
    if (!this.playing || !this.score) return;
    const horizon = this.ctx.currentTime + LOOKAHEAD;
    const notes = this.score.notes;
    while (this.schedIdx < notes.length && notes[this.schedIdx].time + this.origin < horizon) {
      const n = notes[this.schedIdx++];
      const t = n.time + this.origin;
      if (t < this.ctx.currentTime - 0.02) continue;
      this.voices.push(playNote(this.bus, n.inst, n.midi, t, n.dur, n.vel));
    }
    const now = this.ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
  }

  /** 迅速淡出并停止所有已安排的声音 */
  private silence(fade = 0.03) {
    const now = this.ctx.currentTime;
    for (const v of this.voices) {
      v.out.gain.cancelScheduledValues(now);
      v.out.gain.setValueAtTime(v.out.gain.value, now);
      v.out.gain.linearRampToValueAtTime(0, now + fade);
      for (const s of v.sources) {
        try { s.stop(now + fade + 0.02); } catch { /* 尚未开始的节点 */ }
      }
    }
    this.voices = [];
  }
}
