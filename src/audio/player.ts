import type { BodyId } from '../data/planets';
import { BODY_MAP } from '../data/planets';
import recording from './recording.json';
import { SECTIONS, type SectionDef } from './sections';

/** 1922–23 年 Holst 指挥伦敦交响乐团的全曲录音（Wikimedia Commons，公有领域） */
export const AUDIO_URL = './audio/holst-planets-1923.ogg';

export const RECORDING_CREDIT = {
  short: 'Holst 指挥伦敦交响乐团 · 1923',
  full: '录音：Gustav Holst 指挥伦敦交响乐团，Columbia 唱片，1922–23 年声学录音。'
    + '该录音于 1926 年前出版，在美国属公有领域；作品本身亦已进入公有领域。来源：Wikimedia Commons。',
  sections: '段落时间点依据这份录音的响度曲线估计。',
};

export interface Section {
  time: number;
  end: number;
  name: string;
  nameEn: string;
  caption: string;
  captionEn: string;
  note: string;
  fx?: SectionDef['fx'];
}

/** 从录音中提取的起音事件 */
export interface Cue {
  time: number;
  strength: number;  // 起音的突出程度 0–1
  loud: number;      // 此刻的响度（乐章内归一化）0–1
  band: number;      // 能量最集中的频段：0 低 / 1 中 / 2 高
  section: number;
  final: boolean;    // 乐章最后一记重音
  peak: boolean;     // 全乐章最强的一记
}

export interface Track {
  id: BodyId;
  title: string;
  start: number;     // 在录音文件中的起止（秒）
  end: number;
  duration: number;
  sections: Section[];
  cues: Cue[];
  env: Uint8Array;
  envRate: number;
}

type RawMovement = { start: number; end: number; env: string; events: [number, number, number, number][] };
const RAW = recording.movements as unknown as Record<string, RawMovement>;

const cache = new Map<BodyId, Track>();

/** 已编排好段落的乐章才返回 Track */
export function getTrack(id: BodyId): Track | null {
  if (cache.has(id)) return cache.get(id)!;
  const raw = RAW[id], defs = SECTIONS[id];
  if (!raw || !defs) return null;
  const duration = raw.end - raw.start;
  const sections: Section[] = defs.map((d, i) => ({
    time: d.at, end: defs[i + 1]?.at ?? duration, name: d.name, nameEn: d.nameEn,
    caption: d.caption, captionEn: d.captionEn, note: d.note, fx: d.fx,
  }));
  const secAt = (t: number) => Math.max(0, sections.findIndex((s) => t >= s.time && t < s.end));
  const cues: Cue[] = raw.events.map(([time, strength, loud, band]) => ({ time, strength, loud, band, section: secAt(time), final: false, peak: false }));
  // 最后一记重音：乐章末尾 20 秒内最强的起音
  let best = -1;
  for (let i = cues.length - 1; i >= 0 && cues[i].time > duration - 20; i--) {
    const c = cues[i];
    if (c.strength * c.loud > (best >= 0 ? cues[best].strength * cues[best].loud : 0.3)) best = i;
  }
  if (best >= 0) cues[best].final = true;
  // 全曲最强的一记：有标为 climax 的段落时只在其中找
  const inClimax = (c: Cue) => sections[c.section].fx === 'climax';
  const pool = cues.some(inClimax) ? cues.filter(inClimax) : cues;
  const peak = pool.reduce<Cue | null>((m, c) => (!m || c.strength * c.loud > m.strength * m.loud ? c : m), null);
  if (peak) peak.peak = true;
  const env = Uint8Array.from(atob(raw.env), (c) => c.charCodeAt(0));
  const track: Track = {
    id, title: BODY_MAP[id].movement?.titleEn ?? id, start: raw.start, end: raw.end, duration,
    sections, cues, env, envRate: recording.envRate,
  };
  cache.set(id, track);
  return track;
}

type Listener<T> = (e: T) => void;

const FADE = 0.35;   // 暂停与停止时的淡出（秒）

/**
 * 录音播放器。整份录音是一个文件，每个乐章按起止时间截取播放。
 * 画面事件来自离线分析好的起音数据，按播放位置分发；不经过 Web Audio，避免 file:// 下的跨源限制。
 */
export class RecordingPlayer {
  readonly el: HTMLAudioElement;
  private track: Track | null = null;
  private playing = false;
  private pausedAt = 0;
  private cueIdx = 0;
  private sectionIdx = -1;
  private lastPos = 0;
  private vol = 0;
  private target = 0;
  private master = 0.9;
  private settleTimer = 0;

  private cueL: Listener<Cue>[] = [];
  private sectionL: Listener<Section | null>[] = [];
  private endL: Listener<void>[] = [];

  constructor() {
    this.el = new Audio();
    this.el.preload = 'auto';
    this.el.src = AUDIO_URL;
    this.el.volume = 0;
    // 窗口在后台时 requestAnimationFrame 停止，靠 timeupdate 保证乐章按时结束
    this.el.addEventListener('timeupdate', () => this.checkEnd());
    this.el.addEventListener('error', () => console.error('录音加载失败', this.el.error?.message));
  }

  onCue(f: Listener<Cue>) { this.cueL.push(f); }
  onSection(f: Listener<Section | null>) { this.sectionL.push(f); }
  onEnd(f: Listener<void>) { this.endL.push(f); }

  get isPlaying() { return this.playing; }
  get current(): Track | null { return this.track; }
  get duration() { return this.track?.duration ?? 0; }
  get section(): Section | null { return this.track?.sections[this.sectionIdx] ?? null; }
  get position(): number {
    if (!this.track) return 0;
    if (!this.playing) return this.pausedAt;
    return Math.min(this.track.duration, Math.max(0, this.el.currentTime - this.track.start));
  }

  setVolume(v: number) { this.master = Math.min(1, Math.max(0, v)); if (this.playing) this.target = this.master; }

  load(track: Track) {
    this.stop();
    this.track = track;
    this.pausedAt = 0;
  }

  async play(from = this.pausedAt) {
    const t = this.track;
    if (!t) return;
    from = Math.max(0, Math.min(t.duration - 0.5, from));
    this.el.currentTime = t.start + from;
    this.seekIndices(from);
    clearTimeout(this.settleTimer);
    this.playing = true;
    this.vol = 0;
    this.el.volume = 0;
    this.target = this.master;
    try {
      await this.el.play();
    } catch (err) {
      this.playing = false;
      console.error('无法播放录音', err);
    }
  }

  pause() {
    if (!this.playing) return;
    this.pausedAt = this.position;
    this.playing = false;
    this.target = 0;
    this.settle();
  }

  /**
   * 淡出由每帧的 update() 驱动；窗口在后台时没有帧，
   * 所以再用一个定时器保证声音一定会停下，不会一路播进下一个乐章。
   */
  private settle() {
    clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => {
      if (this.playing) return;
      this.vol = 0;
      this.el.volume = 0;
      this.el.pause();
    }, FADE * 1000 + 150);
  }

  toggle() { return this.playing ? this.pause() : this.play(); }

  seek(sec: number) {
    const t = this.track;
    if (!t) return;
    sec = Math.max(0, Math.min(t.duration - 0.5, sec));
    if (this.playing) {
      this.el.currentTime = t.start + sec;
      this.seekIndices(sec);
    } else {
      this.pausedAt = sec;
      this.seekIndices(sec);
      this.emitSection(true);
    }
  }

  stop() {
    this.playing = false;
    this.pausedAt = 0;
    this.target = 0;
    this.settle();
    this.sectionIdx = -1;
    this.sectionL.forEach((f) => f(null));
  }

  /** 当前响度（0–1），取自离线包络 */
  level(): number {
    const t = this.track;
    if (!t) return 0;
    const x = this.position * t.envRate;
    const i = Math.floor(x), f = x - i;
    const a = t.env[i] ?? 0, b = t.env[i + 1] ?? a;
    return (a + (b - a) * f) / 255;
  }

  /** 每帧调用：音量渐变，分发到达当前位置的事件 */
  update(dt: number) {
    const step = Math.max(0, dt) / FADE;
    this.vol = this.vol < this.target ? Math.min(this.target, this.vol + step) : Math.max(this.target, this.vol - step);
    this.vol = Math.min(1, Math.max(0, this.vol));
    this.el.volume = this.vol;
    if (!this.playing && this.vol === 0 && !this.el.paused) this.el.pause();

    const t = this.track;
    if (!t || !this.playing) return;
    const pos = this.position;
    if (pos - this.lastPos > 0.5 || pos < this.lastPos - 0.05) {
      // 位置跳变（拖动或后台恢复）：不补发错过的事件
      this.seekIndices(pos);
    } else {
      while (this.cueIdx < t.cues.length && t.cues[this.cueIdx].time <= pos) {
        const c = t.cues[this.cueIdx++];
        this.cueL.forEach((f) => f(c));
      }
    }
    this.lastPos = pos;
    this.emitSection();
    this.checkEnd();
  }

  private checkEnd() {
    const t = this.track;
    if (!t || !this.playing) return;
    if (this.el.currentTime - t.start >= t.duration) {
      this.playing = false;
      this.pausedAt = 0;
      this.target = 0;
      this.settle();
      this.seekIndices(0);
      this.endL.forEach((f) => f());
    }
  }

  private emitSection(force = false) {
    const t = this.track;
    if (!t) return;
    const pos = this.position;
    const idx = t.sections.findIndex((s) => pos >= s.time && pos < s.end);
    if (idx !== this.sectionIdx || force) {
      this.sectionIdx = idx;
      const s = idx >= 0 ? t.sections[idx] : null;
      this.sectionL.forEach((f) => f(s));
    }
  }

  private seekIndices(pos: number) {
    const t = this.track;
    if (!t) return;
    let i = 0;
    while (i < t.cues.length && t.cues[i].time < pos) i++;
    this.cueIdx = i;
    this.lastPos = pos;
  }
}
