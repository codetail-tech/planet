// 合成乐器：每个函数在给定时间安排一个音，并返回可被提前停止的 Voice

export type InstName =
  | 'colLegno' | 'strings' | 'violin' | 'brass' | 'trumpet' | 'horn' | 'tuba' | 'bassoon'
  | 'flute' | 'oboe' | 'celesta' | 'harp' | 'organ'
  | 'timpani' | 'snare' | 'bassDrum' | 'gong';

export interface Voice {
  out: GainNode;
  sources: AudioScheduledSourceNode[];
  end: number;
}

export interface Bus {
  ctx: AudioContext;
  dry: AudioNode;
  reverb: AudioNode;
  noise: AudioBuffer;
}

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 每件乐器的音量与混响送出量 */
const MIX: Record<InstName, { level: number; wet: number }> = {
  colLegno: { level: 0.55, wet: 0.15 },
  strings: { level: 0.16, wet: 0.45 },
  violin: { level: 0.2, wet: 0.45 },
  brass: { level: 0.14, wet: 0.3 },
  trumpet: { level: 0.12, wet: 0.3 },
  horn: { level: 0.2, wet: 0.4 },
  tuba: { level: 0.24, wet: 0.3 },
  bassoon: { level: 0.16, wet: 0.3 },
  flute: { level: 0.2, wet: 0.5 },
  oboe: { level: 0.1, wet: 0.45 },
  celesta: { level: 0.16, wet: 0.6 },
  harp: { level: 0.28, wet: 0.5 },
  organ: { level: 0.07, wet: 0.5 },
  timpani: { level: 0.9, wet: 0.35 },
  snare: { level: 0.35, wet: 0.25 },
  bassDrum: { level: 1.0, wet: 0.4 },
  gong: { level: 0.5, wet: 0.6 },
};

function makeOut(bus: Bus, inst: InstName, vel: number): GainNode {
  const { ctx } = bus;
  const out = ctx.createGain();
  out.gain.value = 0;
  const lvl = ctx.createGain();
  lvl.gain.value = MIX[inst].level * vel;
  const wet = ctx.createGain();
  wet.gain.value = MIX[inst].wet;
  out.connect(lvl);
  lvl.connect(bus.dry);
  lvl.connect(wet);
  wet.connect(bus.reverb);
  return out;
}

/** 起音—保持—释音包络 */
function adsr(g: AudioParam, t: number, dur: number, a: number, r: number, peak = 1, sustain = 1) {
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(peak, t + a);
  if (sustain !== peak) g.linearRampToValueAtTime(sustain * peak, t + Math.min(dur, a + 0.25));
  const holdEnd = Math.max(t + a, t + dur);
  g.setValueAtTime(sustain * peak, holdEnd);
  g.linearRampToValueAtTime(0, holdEnd + r);
  return holdEnd + r;
}

/** 打击型衰减包络 */
function perc(g: AudioParam, t: number, a: number, decay: number, peak = 1) {
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(peak, t + a);
  g.exponentialRampToValueAtTime(0.0001, t + a + decay);
  return t + a + decay;
}

function osc(ctx: AudioContext, type: OscillatorType, freq: number, t: number, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.value = detune;
  return o;
}

function vibrato(ctx: AudioContext, target: AudioParam, t: number, rate: number, cents: number, delay = 0.25) {
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rate;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(cents, t + delay + 0.3);
  lfo.connect(depth);
  depth.connect(target);
  return lfo;
}

function noiseSrc(bus: Bus) {
  const src = bus.ctx.createBufferSource();
  src.buffer = bus.noise;
  src.loop = true;
  return src;
}

function startAll(nodes: AudioScheduledSourceNode[], t: number, end: number) {
  for (const n of nodes) {
    if (n instanceof AudioBufferSourceNode) n.start(t, Math.random() * 1.5);
    else n.start(t);
    n.stop(end + 0.05);
  }
}

export function playNote(bus: Bus, inst: InstName, midi: number, t: number, dur: number, vel: number): Voice {
  const { ctx } = bus;
  const f = mtof(midi);
  const out = makeOut(bus, inst, vel);
  const src: AudioScheduledSourceNode[] = [];
  let end = t + dur;

  switch (inst) {
    case 'colLegno': {
      // 弓杆击弦：短促的噪声“咔”声 + 带音高的短音
      const n = noiseSrc(bus);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f * 5; bp.Q.value = 2.5;
      const ng = ctx.createGain();
      perc(ng.gain, t, 0.002, 0.05, 0.9);
      n.connect(bp).connect(ng).connect(out);
      const o = osc(ctx, 'triangle', f, t);
      const og = ctx.createGain();
      perc(og.gain, t, 0.003, 0.16, 0.8);
      o.connect(og).connect(out);
      out.gain.setValueAtTime(1, t);
      end = t + 0.25;
      src.push(n, o);
      break;
    }
    case 'strings': {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1400 + vel * 2600; lp.Q.value = 0.5;
      for (const d of [-8, 0, 7]) {
        const o = osc(ctx, 'sawtooth', f, t, d);
        src.push(vibrato(ctx, o.detune, t, 5.2 + Math.random(), 6));
        o.connect(lp);
        src.push(o);
      }
      lp.connect(out);
      end = adsr(out.gain, t, dur, 0.18, 0.5, 0.6);
      break;
    }
    case 'violin': {
      const o = osc(ctx, 'sawtooth', f, t);
      src.push(vibrato(ctx, o.detune, t, 5.8, 14, 0.15));
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3200;
      const pk = ctx.createBiquadFilter();
      pk.type = 'peaking'; pk.frequency.value = 2800; pk.gain.value = 5;
      o.connect(lp).connect(pk).connect(out);
      src.push(o);
      end = adsr(out.gain, t, dur, 0.14, 0.4, 0.7);
      break;
    }
    case 'brass':
    case 'trumpet':
    case 'horn':
    case 'tuba':
    case 'bassoon': {
      const bright = inst === 'trumpet' ? 4500 : inst === 'brass' ? 3200 : inst === 'bassoon' ? 900 : 1100;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.Q.value = 1.2;
      const base = Math.min(f * 1.5, 600);
      lp.frequency.setValueAtTime(base, t);
      lp.frequency.linearRampToValueAtTime(base + bright * (0.35 + vel * 0.65), t + 0.07);
      lp.frequency.linearRampToValueAtTime(base + bright * (0.25 + vel * 0.5), t + 0.4);
      const type: OscillatorType = inst === 'bassoon' ? 'square' : 'sawtooth';
      for (const d of inst === 'horn' || inst === 'bassoon' ? [0] : [-5, 5]) {
        const o = osc(ctx, type, f, t, d);
        src.push(vibrato(ctx, o.detune, t, 5, inst === 'horn' ? 4 : 6, 0.35));
        o.connect(lp);
        src.push(o);
      }
      lp.connect(out);
      const atk = inst === 'horn' ? 0.09 : inst === 'tuba' ? 0.06 : 0.035;
      end = adsr(out.gain, t, dur, atk, 0.22, 0.7);
      break;
    }
    case 'flute': {
      const o = osc(ctx, 'sine', f, t);
      src.push(vibrato(ctx, o.detune, t, 5, 10, 0.2));
      const o2 = osc(ctx, 'triangle', f * 2, t);
      const g2 = ctx.createGain(); g2.gain.value = 0.08;
      o.connect(out); o2.connect(g2).connect(out);
      const n = noiseSrc(bus);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 8;
      const ng = ctx.createGain(); ng.gain.value = 0.05;
      n.connect(bp).connect(ng).connect(out);
      src.push(o, o2, n);
      end = adsr(out.gain, t, dur, 0.09, 0.35, 0.8);
      break;
    }
    case 'oboe': {
      const o = osc(ctx, 'square', f, t);
      src.push(vibrato(ctx, o.detune, t, 5.5, 8, 0.2));
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = Math.max(1200, f * 3); bp.Q.value = 1.3;
      o.connect(bp).connect(out);
      src.push(o);
      end = adsr(out.gain, t, dur, 0.06, 0.25, 0.8);
      break;
    }
    case 'celesta': {
      const o = osc(ctx, 'sine', f, t);
      const o2 = osc(ctx, 'sine', f * 4, t);
      const g2 = ctx.createGain();
      perc(g2.gain, t, 0.001, 0.25, 0.35);
      o.connect(out); o2.connect(g2).connect(out);
      src.push(o, o2);
      end = perc(out.gain, t, 0.002, 1.6, 1);
      break;
    }
    case 'harp': {
      const o = osc(ctx, 'triangle', f, t);
      const o2 = osc(ctx, 'sine', f * 2, t);
      const g2 = ctx.createGain(); g2.gain.value = 0.25;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3500;
      o.connect(lp); o2.connect(g2).connect(lp); lp.connect(out);
      src.push(o, o2);
      end = perc(out.gain, t, 0.003, 1.8 + (72 - Math.min(72, midi)) * 0.03, 1);
      break;
    }
    case 'organ': {
      [1, 2, 3, 4].forEach((h, i) => {
        const o = osc(ctx, 'sine', f * h, t);
        const g = ctx.createGain(); g.gain.value = [1, 0.6, 0.3, 0.2][i];
        o.connect(g).connect(out);
        src.push(o);
      });
      end = adsr(out.gain, t, dur, 0.06, 0.6, 0.9);
      break;
    }
    case 'timpani': {
      const o = osc(ctx, 'sine', f * 1.03, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
      const o2 = osc(ctx, 'sine', f * 1.5, t);
      const g2 = ctx.createGain(); perc(g2.gain, t, 0.002, 0.5, 0.3);
      o.connect(out); o2.connect(g2).connect(out);
      const n = noiseSrc(bus);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 400;
      const ng = ctx.createGain(); perc(ng.gain, t, 0.001, 0.08, 0.8);
      n.connect(lp).connect(ng).connect(out);
      src.push(o, o2, n);
      end = perc(out.gain, t, 0.003, Math.max(0.6, Math.min(dur, 1.6)), 1);
      break;
    }
    case 'snare': {
      const n = noiseSrc(bus);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 1400;
      n.connect(hp).connect(out);
      const o = osc(ctx, 'triangle', 190, t);
      const og = ctx.createGain(); perc(og.gain, t, 0.001, 0.06, 0.6);
      o.connect(og).connect(out);
      src.push(n, o);
      end = perc(out.gain, t, 0.001, 0.16, 1);
      break;
    }
    case 'bassDrum': {
      const o = osc(ctx, 'sine', 70, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
      o.connect(out);
      const n = noiseSrc(bus);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 200;
      const ng = ctx.createGain(); perc(ng.gain, t, 0.002, 0.15, 0.5);
      n.connect(lp).connect(ng).connect(out);
      src.push(o, n);
      end = perc(out.gain, t, 0.005, 1.4, 1);
      break;
    }
    case 'gong': {
      const n = noiseSrc(bus);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
      bp.frequency.exponentialRampToValueAtTime(220, t + 4);
      n.connect(bp).connect(out);
      for (const r of [1, 1.47, 2.09, 2.76, 3.41]) {
        const o = osc(ctx, 'sine', 82 * r, t);
        const g = ctx.createGain(); g.gain.value = 0.18 / r;
        o.connect(g).connect(out);
        src.push(o);
      }
      src.push(n);
      out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(0.5, t + 0.04);
      out.gain.linearRampToValueAtTime(1, t + 0.4);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 6);
      end = t + 6;
      break;
    }
  }

  startAll(src, t, end);
  return { out, sources: src, end };
}

export function makeNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** 生成音乐厅式混响的脉冲响应 */
export function makeImpulse(ctx: AudioContext, seconds = 3.2): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 2.6) * (i < 400 ? i / 400 : 1);
    }
  }
  return buf;
}
