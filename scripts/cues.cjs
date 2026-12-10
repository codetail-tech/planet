// 由 analyze.cjs 的逐帧特征生成应用使用的录音数据：乐章边界、响度包络、起音事件。
// 用法：node scripts/cues.cjs   → 写入 src/audio/recording.json
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'release', 'analysis');
const meta = JSON.parse(fs.readFileSync(path.join(DIR, 'meta.json'), 'utf8'));
const raw = fs.readFileSync(path.join(DIR, 'features.bin'));
const F = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
const K = meta.feat, N = meta.frames, FPS = meta.sampleRate / meta.hop;
const ORDER = ['mars', 'venus', 'mercury', 'jupiter', 'saturn', 'uranus', 'neptune'];
const ENV_RATE = 20; // 包络采样率（Hz）

const db = new Float32Array(N);
for (let i = 0; i < N; i++) db[i] = 20 * Math.log10(F[i * K] + 1e-9);

// ---------- 1. 乐章边界：转录中乐章之间是数字静音 ----------
const SIL = -90, MIN_SIL = 3 * FPS;
const gaps = [];
for (let i = 0, run = -1; i <= N; i++) {
  const quiet = i < N && db[i] < SIL;
  if (quiet && run < 0) run = i;
  if (!quiet && run >= 0) { if (i - run >= MIN_SIL || run === 0 || i === N) gaps.push([run, i]); run = -1; }
}
const spans = [];
let cursor = 0;
for (const [a, b] of [...gaps, [N, N]]) {
  if (a > cursor) spans.push([cursor, a]);
  cursor = b;
}
const movements = spans.filter(([a, b]) => b - a > 60 * FPS);
if (movements.length !== ORDER.length) throw new Error(`期望 7 个乐章，找到 ${movements.length}`);

// ---------- 2. 每个乐章：包络与起音 ----------
const pct = (arr, p) => { const s = Float32Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const out = {};
movements.forEach(([a, b], mi) => {
  // 收紧到有声音的部分
  while (a < b && db[a] < -60) a++;
  while (b > a && db[b - 1] < -60) b--;
  const start = Math.max(0, a / FPS - 0.25);
  const end = Math.min(meta.duration, b / FPS + 1.5);

  // 响度包络：约 120 ms 平滑，按乐章内 10%–99.5% 分位归一化
  const sm = new Float32Array(b - a);
  let e = db[a];
  for (let i = a; i < b; i++) { e += (db[i] - e) * 0.18; sm[i - a] = e; }
  const lo = pct(sm, 0.1), hi = pct(sm, 0.995);
  const envN = Math.ceil((end - start) * ENV_RATE);
  const env = new Uint8Array(envN);
  for (let j = 0; j < envN; j++) {
    const f = Math.round((start + j / ENV_RATE) * FPS) - a;
    const v = f < 0 || f >= sm.length ? 0 : (sm[f] - lo) / (hi - lo);
    env[j] = Math.round(255 * Math.min(1, Math.max(0, v)));
  }

  // 起音：低+中频谱通量（高频多为唱片噪声，权重低），自适应阈值 + 局部极大
  const nov = new Float32Array(b - a);
  for (let i = a; i < b; i++) nov[i - a] = F[i * K + 4] + F[i * K + 5] + 0.35 * F[i * K + 6];
  const W = Math.round(1.5 * FPS), half = W >> 1;
  let sum = 0, sum2 = 0;
  const mean = new Float32Array(nov.length), sd = new Float32Array(nov.length);
  for (let i = -half; i < nov.length; i++) {
    const add = i + half, rem = i - half - 1;
    if (add < nov.length) { sum += nov[add]; sum2 += nov[add] ** 2; }
    if (rem >= 0) { sum -= nov[rem]; sum2 -= nov[rem] ** 2; }
    if (i >= 0) {
      const n = Math.min(nov.length, i + half + 1) - Math.max(0, i - half);
      mean[i] = sum / n;
      sd[i] = Math.sqrt(Math.max(1e-12, sum2 / n - (sum / n) ** 2));
    }
  }
  const raw = [];
  let lastT = -1;
  for (let i = 3; i < nov.length - 3; i++) {
    const v = nov[i];
    let peak = true;
    for (let d = -3; d <= 3; d++) if (d && nov[i + d] > v) { peak = false; break; }
    if (!peak) continue;
    const z = (v - mean[i]) / sd[i];
    if (z < 1.1) continue;
    const t = (a + i) / FPS - start;
    if (t - lastT < 0.09) continue;
    lastT = t;
    const f = a + i;
    const bandFlux = [F[f * K + 4], F[f * K + 5], F[f * K + 6]];
    raw.push({ t, z, v, band: bandFlux.indexOf(Math.max(...bandFlux)), loud: env[Math.min(envN - 1, Math.round(t * ENV_RATE))] / 255 });
  }
  // 强度：通量的绝对大小（乐章内分位）与相对突出程度各占一半
  const v95 = pct(raw.map((r) => r.v), 0.97);
  const events = raw.map((r) => {
    const s = Math.min(1, 0.5 * Math.min(1, (r.z - 1.1) / 3) + 0.5 * Math.min(1, r.v / v95));
    return [Math.round(r.t * 100) / 100, Math.round(s * 100) / 100, Math.round(r.loud * 100) / 100, r.band];
  });

  out[ORDER[mi]] = {
    start: Math.round(start * 100) / 100,
    end: Math.round(end * 100) / 100,
    env: Buffer.from(env).toString('base64'),
    events,
  };
  console.log(`${ORDER[mi].padEnd(8)} ${start.toFixed(1).padStart(7)} → ${end.toFixed(1).padStart(7)}  (${((end - start) / 60).toFixed(2)} min)  events ${events.length}`);
});

const file = path.join(__dirname, '..', 'src', 'audio', 'recording.json');
fs.writeFileSync(file, JSON.stringify({ source: meta.source, envRate: ENV_RATE, movements: out }));
console.log(`→ ${path.relative(process.cwd(), file)}  ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
