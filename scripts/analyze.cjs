// 离线分析录音：解码整份音频，逐帧提取响度与分频段起音强度，写入 release/analysis/。
// 用法：npx electron scripts/analyze.cjs [音频路径]
// 输出 features.bin（Float32，每帧 FEAT 个值）与 meta.json，供 scripts/cues.cjs 进一步处理。
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const SRC = path.resolve(process.argv.find((a) => a.endsWith('.ogg')) ?? path.join(__dirname, '..', 'public', 'audio', 'holst-planets-1923.ogg'));
const OUT = path.join(__dirname, '..', 'release', 'analysis');
fs.mkdirSync(OUT, { recursive: true });

// 在渲染进程中运行（需要 Web Audio 解码器）
async function analyze(bytes) {
  const SR = 11025, WIN = 1024, HOP = 256;
  const ctx = new OfflineAudioContext(1, 1, SR);
  const buf = await ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  const n = buf.length;
  const frames = Math.floor((n - WIN) / HOP);

  // 基 2 FFT
  const re = new Float32Array(WIN), im = new Float32Array(WIN);
  const rev = new Uint32Array(WIN);
  const bits = Math.log2(WIN);
  for (let i = 0; i < WIN; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const hann = new Float32Array(WIN).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN));
  function fft() {
    for (let i = 0; i < WIN; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= WIN; size <<= 1) {
      const half = size >> 1, step = (-2 * Math.PI) / size;
      for (let s = 0; s < WIN; s += size) {
        for (let k = 0; k < half; k++) {
          const a = step * k, wr = Math.cos(a), wi = Math.sin(a);
          const p = s + k, q = p + half;
          const tr = wr * re[q] - wi * im[q], ti = wr * im[q] + wi * re[q];
          re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
        }
      }
    }
  }
  const binHz = SR / WIN;
  const bands = [[60, 300], [300, 1500], [1500, 5000]].map(([a, b]) => [Math.round(a / binHz), Math.round(b / binHz)]);
  const NB = WIN / 2;
  const prev = new Float32Array(NB);
  const FEAT = 7; // rms, eLow, eMid, eHigh, fluxLow, fluxMid, fluxHigh
  const out = new Float32Array(frames * FEAT);
  for (let f = 0; f < frames; f++) {
    const o = f * HOP;
    let ss = 0;
    for (let i = 0; i < WIN; i++) {
      const x = (L[o + i] + R[o + i]) * 0.5;
      if (i >= (WIN - HOP) / 2 && i < (WIN + HOP) / 2) ss += x * x;
      re[i] = x * hann[i]; im[i] = 0;
    }
    fft();
    out[f * FEAT] = Math.sqrt(ss / HOP);
    bands.forEach(([a, b], k) => {
      let e = 0, fl = 0;
      for (let i = a; i < b; i++) {
        const m = Math.hypot(re[i], im[i]);
        e += m * m;
        const lm = Math.log1p(100 * m);
        fl += Math.max(0, lm - prev[i]);
        prev[i] = lm;
      }
      out[f * FEAT + 1 + k] = e / (b - a);
      out[f * FEAT + 4 + k] = fl / (b - a);
    });
  }
  return { meta: { sampleRate: SR, win: WIN, hop: HOP, frames, feat: FEAT, duration: buf.duration, srcRate: buf.sampleRate }, data: Array.from(new Uint8Array(out.buffer)) };
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true } });
  await win.loadURL('about:blank');
  const bytes = fs.readFileSync(SRC);
  const t0 = Date.now();
  // 以 base64 传入渲染进程
  const res = await win.webContents.executeJavaScript(`(async () => {
    const b64 = ${JSON.stringify(bytes.toString('base64'))};
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return (${analyze.toString()})(bin);
  })()`, true);
  fs.writeFileSync(path.join(OUT, 'features.bin'), Buffer.from(res.data));
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ ...res.meta, source: path.basename(SRC) }, null, 2));
  console.log(JSON.stringify({ ...res.meta, seconds: (Date.now() - t0) / 1000 }));
  app.quit();
});
