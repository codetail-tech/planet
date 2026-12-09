import './style.css';
import { AU_KM, BODIES, BODY_MAP, EARTH_NOTE, MOVEMENT_ORDER, SUITE_FACTS, type BodyData, type BodyId } from './data/planets';
import { SolarSystem } from './scene/SolarSystem';
import { MusicFX } from './scene/MusicFX';
import { MusicEngine } from './audio/engine';
import { getScore } from './audio/movements';
import type { SectionInfo } from './audio/score';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

const sys = new SolarSystem($('#stage'));
const fx = new MusicFX(sys);
const music = new MusicEngine();
let playingId: BodyId | null = null;
let selected: BodyId | null = null;

// ---------- 格式化 ----------
const fmt = (n: number, d = 0) => {
  // 避免四舍五入后出现 “-0.00”
  if (Math.abs(n) < 0.5 * Math.pow(10, -d)) n = 0;
  return n.toLocaleString('zh-CN', { maximumFractionDigits: d, minimumFractionDigits: d });
};
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtPeriod = (days: number) => (days > 730 ? `${fmt(days / 365.25, 2)} 年` : `${fmt(days, 2)} 天`);
const fmtRotation = (h: number) => {
  const a = Math.abs(h);
  const s = a > 72 ? `${fmt(a / 24, 1)} 天` : `${fmt(a, 2)} 小时`;
  return h < 0 ? `${s}（逆行）` : s;
};
const fmtDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

let toastTimer = 0;
function toast(msg: string, ms = 4200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove('show'), ms);
}

// ---------- 开场 ----------
$('#intro-facts').innerHTML = SUITE_FACTS.map((f) => `<li>${f}</li>`).join('');
$('#enter').addEventListener('click', () => {
  music.ctx.resume();
  $('#intro').classList.add('leaving');
  setTimeout(() => $('#intro').remove(), 1000);
});

// ---------- 顶栏 ----------
const SPEEDS: [number, string][] = [[0, '暂停'], [1, '1 天/秒'], [7, '1 周/秒'], [30, '1 月/秒'], [365, '1 年/秒']];
$('#speeds').innerHTML = SPEEDS.map(([v, l]) => `<button data-v="${v}" class="${v === 1 ? 'on' : ''}">${l}</button>`).join('');
sys.daysPerSecond = 1;
$('#speeds').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  sys.daysPerSecond = Number(b.dataset.v);
  $('#speeds').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
});
$('#today').addEventListener('click', () => { sys.date = new Date(); });

$('#scale').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  const real = b.dataset.scale === 'real';
  sys.setRealScale(real);
  $('#scale').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  toast(real
    ? '真实比例：距离与大小使用同一比例（1 AU = 60 单位）。行星小到几乎看不见，只能靠标签找到它们。'
    : '可视比例：距离和半径经过压缩，方便同屏观察。行星的方位仍按真实轨道计算。');
});
$('#overview').addEventListener('click', () => select(null));

// ---------- 乐章列表 ----------
function renderSuite() {
  $('#movements').innerHTML = MOVEMENT_ORDER.map((id) => {
    const b = BODY_MAP[id], m = b.movement!;
    const badge = playingId === id && music.isPlaying ? '<span class="badge playing">播放中</span>'
      : m.ready ? '<span class="badge ready">可聆听</span>' : '<span class="badge">待创作</span>';
    return `<li class="mv ${selected === id ? 'active' : ''}" data-id="${id}">
      <span class="num">${m.number}</span>
      <span class="t">${b.nameZh}<small>${m.titleEn.split(',')[1].trim()}</small></span>${badge}</li>`;
  }).join('');
  $('#others').innerHTML = (['sun', 'earth'] as BodyId[]).map((id) => {
    const b = BODY_MAP[id];
    return `<li class="mv ${selected === id ? 'active' : ''}" data-id="${id}">
      <span class="swatch" style="background:${b.color}"></span>
      <span class="t">${b.nameZh}<small>${id === 'earth' ? '聆听者的位置' : 'Sun'}</small></span><span></span></li>`;
  }).join('');
}
for (const sel of ['#movements', '#others']) {
  $(sel).addEventListener('click', (e) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('.mv');
    if (li) select(li.dataset.id as BodyId);
  });
}

// ---------- 信息面板 ----------
function renderPanel() {
  const p = $('#panel');
  if (!selected) { p.classList.add('hidden'); return; }
  const b: BodyData = BODY_MAP[selected];
  const v = sys.bodies.get(selected)!;
  const rows: [string, string][] = [
    ['平均半径', `${fmt(b.radiusKm, 1)} km`],
    ['质量', `${fmt(b.massE24kg, 3)} × 10²⁴ kg`],
    ['表面重力', `${fmt(b.gravity, 1)} m/s²`],
    ['自转周期', fmtRotation(b.rotationHours)],
    ['自转轴倾角', `${fmt(b.axialTilt, 2)}°`],
    ['平均温度', `${fmt(b.meanTempC)} °C`],
  ];
  if (b.elements && b.periodDays) {
    rows.unshift(
      ['半长轴', `${fmt(b.elements[0], 3)} AU`],
      ['当前距日', `<span id="live-dist">${fmt(v.distAU, 3)} AU</span>`],
      ['光行时', `<span id="live-light">${fmt((v.distAU * AU_KM) / 299_792.458 / 60, 1)} 分钟</span>`],
      ['轨道偏心率', fmt(b.elements[1], 4)],
      ['轨道倾角', `${fmt(b.elements[2], 2)}°`],
      ['公转周期', fmtPeriod(b.periodDays)],
    );
    rows.push(['已知卫星', `${b.moons}`]);
  }
  const m = b.movement;
  const mvHtml = m ? `
    <div class="mv-card">
      <div class="mv-num">第 ${m.number} 乐章 · ${m.year}</div>
      <div class="mv-en">${m.titleEn}</div>
      <div class="mv-zh">${m.titleZh}</div>
      <div class="tags"><span>${m.tempo}</span><span>${m.meter} 拍</span></div>
      <p>${m.summary}</p>
      <ul class="facts">${m.facts.map((f) => `<li>${f}</li>`).join('')}</ul>
      <div style="margin-top:12px">
        ${m.ready
          ? `<button class="primary" id="listen">${playingId === b.id && music.isPlaying ? '❚❚ 暂停' : '▶ 聆听合成版'}</button>
             <div class="note">根据原作的结构和特征改编的合成浓缩版，并非逐音转录。</div>`
          : `<button class="primary" disabled>后续版本加入</button>`}
      </div>
    </div>` : '';
  const earthHtml = b.id === 'earth' ? `<div class="mv-card"><div class="mv-num">你在这里</div><p>${EARTH_NOTE}</p></div>` : '';

  p.innerHTML = `
    <h2>${b.nameZh}<small>${b.nameEn}</small></h2>
    ${mvHtml}${earthHtml}
    <h3>物理与轨道数据</h3>
    <dl class="data">${rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('')}</dl>
    <h3>你知道吗</h3>
    <ul class="facts">${b.facts.map((f) => `<li>${f}</li>`).join('')}</ul>
    <div class="note">数据来源：NASA Planetary Fact Sheet；位置由 JPL 近似轨道根数计算。${b.moons > 10 ? '卫星数量随新发现持续增加。' : ''}</div>`;
  p.classList.remove('hidden');
  p.querySelector('#listen')?.addEventListener('click', () => listen(b.id));
}

function select(id: BodyId | null) {
  selected = id;
  sys.focusOn(id);
  renderSuite();
  renderPanel();
}
sys.setPickHandler((id) => select(id));

// ---------- 播放 ----------
function listen(id: BodyId) {
  if (playingId === id) {
    music.toggle();
  } else {
    const score = getScore(id);
    if (!score) return;
    music.load(score);
    playingId = id;
    fx.attach(id);
    setupPlayer(id);
    music.play(0);
  }
  if (selected !== id) select(id);
  setTimeout(refreshPlayState, 30);
}

function refreshPlayState() {
  $('#p-play').textContent = music.isPlaying ? '❚❚' : '▶';
  renderSuite();
  const btn = document.querySelector<HTMLButtonElement>('#listen');
  if (btn) btn.textContent = playingId === selected && music.isPlaying ? '❚❚ 暂停' : '▶ 聆听合成版';
}

let rhythm: number[] = [];
let barStart = 0;
let barBpm = 120;

function setupPlayer(id: BodyId) {
  const score = music.current!;
  const b = BODY_MAP[id];
  $('#player').classList.remove('hidden');
  $('#p-name').textContent = `${b.movement!.number}. ${b.movement!.titleEn}`;
  $('#p-dur').textContent = fmtTime(score.duration);
  $('#p-sections').innerHTML = score.sections.map((s, i) =>
    `<div data-i="${i}" title="${s.name}" style="left:${(s.time / score.duration) * 100}%;width:${((s.end - s.time) / score.duration) * 100}%"></div>`).join('');
  rhythm = score.rhythmHint ?? [];
  $('#p-rhythm').innerHTML = rhythm.map((d) => `<span style="width:${d * 18}px"></span>`).join('');
  $('#p-rhythm').title = rhythm.length ? '固定节奏型：三连音 + 四分 + 四分 + 两个八分 + 四分' : '';
  onSection(null);
}

function onSection(s: SectionInfo | null) {
  const score = music.current;
  $('#p-section').textContent = s ? s.name : '';
  $('#p-caption').textContent = s ? s.caption : (score ? '点击播放，或在进度条上选择段落。' : '');
  if (s) {
    $('#p-beats').innerHTML = Array.from({ length: s.meter }, (_, i) => `<span class="${i === 0 ? 'down' : ''}">${i + 1}</span>`).join('');
    barBpm = s.bpm;
  }
  $('#p-sections').querySelectorAll('div').forEach((d, i) => d.classList.toggle('cur', !!s && score?.sections[i] === s));
}

music.onSection(onSection);
music.onNote((n) => fx.onNote(n));
music.onBeat((b) => {
  $('#p-bar').textContent = `第 ${b.bar} 小节`;
  $('#p-beats').querySelectorAll('span').forEach((el, i) => el.classList.toggle('on', i === b.beat - 1));
  if (b.beat === 1) barStart = b.time;
});
music.onEnd(() => refreshPlayState());

$('#p-play').addEventListener('click', () => { music.toggle(); setTimeout(refreshPlayState, 30); });
$('#p-close').addEventListener('click', () => {
  music.stop();
  fx.detach();
  playingId = null;
  $('#player').classList.add('hidden');
  refreshPlayState();
});
$<HTMLInputElement>('#p-volume').addEventListener('input', (e) => music.setVolume(Number((e.target as HTMLInputElement).value)));
$('#p-progress').addEventListener('click', (e) => {
  const r = $('#p-progress').getBoundingClientRect();
  const sec = ((e.clientX - r.left) / r.width) * music.duration;
  const s = music.current?.sections.find((x) => sec >= x.time && sec < x.end);
  // 点击段落时从段首开始，便于按段落聆听
  music.seek(s && sec - s.time < 4 ? s.time : sec);
});

// ---------- 键盘 ----------
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (music.current) { music.toggle(); setTimeout(refreshPlayState, 30); }
  } else if (e.key === 'Escape') select(null);
  else if (/^[1-7]$/.test(e.key)) select(MOVEMENT_ORDER[Number(e.key) - 1]);
});

// ---------- 主循环 ----------
let last = performance.now();
let uiTick = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  music.update();
  fx.update(dt, music.isPlaying ? music.level(0, 0.35) : 0, music.isPlaying);
  sys.update(dt);

  // 播放器
  if (music.current) {
    const pos = music.position;
    $('#p-time').textContent = fmtTime(pos);
    $('#p-head').style.left = `${(pos / music.duration) * 100}%`;
    if (rhythm.length && music.isPlaying) {
      const beatPos = (pos - barStart) / (60 / barBpm);
      let acc = 0, idx = -1;
      for (let i = 0; i < rhythm.length; i++) {
        if (beatPos >= acc && beatPos < acc + rhythm[i]) { idx = i; break; }
        acc += rhythm[i];
      }
      $('#p-rhythm').querySelectorAll('span').forEach((el, i) => el.classList.toggle('on', i === idx));
    }
  }

  // 日期与实时数据（每 0.1 秒刷新一次）
  uiTick += dt;
  if (uiTick > 0.1) {
    uiTick = 0;
    const d = $('#date');
    d.textContent = fmtDate(sys.date);
    const y = sys.date.getFullYear();
    const out = y < 1800 || y > 2050;
    d.classList.toggle('warn', out);
    d.title = out ? '超出 JPL 近似轨道根数的有效范围（1800–2050 年），位置精度下降' : '';
    if (selected) {
      const v = sys.bodies.get(selected)!;
      const ld = document.getElementById('live-dist');
      const ll = document.getElementById('live-light');
      if (ld) ld.textContent = `${fmt(v.distAU, 3)} AU`;
      if (ll) ll.textContent = `${fmt((v.distAU * AU_KM) / 299_792.458 / 60, 1)} 分钟`;
    }
  }

  requestAnimationFrame(frame);
}

renderSuite();
requestAnimationFrame(frame);

// 调试用：在开发者工具中访问
Object.assign(window, { sys, music, BODIES });
