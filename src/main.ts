import './style.css';
import { AU_KM, BODY_MAP, HOLST_QUOTE, MOVEMENT_ORDER, SUITE_FACTS, type BodyId } from './data/planets';
import { SolarSystem } from './scene/SolarSystem';
import { MusicFX } from './scene/MusicFX';
import { moodFor, OVERVIEW_SHOT, SHOTS } from './scene/mood';
import { getTrack, RECORDING_CREDIT, RecordingPlayer, type Section } from './audio/player';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

const sys = new SolarSystem($('#stage'));
const fx = new MusicFX(sys);
const music = new RecordingPlayer();
let playingId: BodyId | null = null;
let selected: BodyId | null = null;
let notesOpen = false;

// ---------- 格式化 ----------
const fmt = (n: number, d = 0) => {
  if (Math.abs(n) < 0.5 * Math.pow(10, -d)) n = 0; // 避免 “-0.00”
  return n.toLocaleString('zh-CN', { maximumFractionDigits: d, minimumFractionDigits: d });
};
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtPeriod = (days: number) => (days > 730 ? `${fmt(days / 365.25, 2)} 年` : `${fmt(days, 1)} 天`);
const fmtRotation = (h: number) => {
  const a = Math.abs(h);
  const s = a > 72 ? `${fmt(a / 24, 1)} 天` : `${fmt(a, 1)} 小时`;
  return h < 0 ? `${s}（逆行）` : s;
};
const fmtDate = (d: Date) => `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;

// ---------- 开场 ----------
$('#quote').innerHTML = `
  <div class="en">“${HOLST_QUOTE.en}”</div>
  <div class="zh">${HOLST_QUOTE.zh}</div>
  <div class="by">— GUSTAV HOLST</div>`;
// 开场镜头降入太阳系的这段时间里不显示任何文字（body.arriving），镜头快落定时再淡入。
// 期间有操作（明显地移动鼠标、按键、选中星球）就提前结束
let arriving = false, arriveAt = 0, arriveMove = 0;
function endArrival() {
  if (!arriving) return;
  arriving = false;
  document.body.classList.remove('arriving');
}
$('#enter').addEventListener('click', () => {
  document.body.classList.remove('intro');
  document.body.classList.add('arriving');
  arriving = true;
  arriveAt = performance.now();
  arriveMove = 0;
  $('#intro').classList.add('leaving');
  setTimeout(() => $('#intro').remove(), 2500);
  // 开场镜头：从远处缓缓降入太阳系
  sys.camera.position.set(600, 2600, 4200);
  sys.setShot(OVERVIEW_SHOT, 120, 9);
});

// ---------- 节目单 ----------
function renderProgramme() {
  $('#programme').innerHTML = MOVEMENT_ORDER.map((id) => {
    const b = BODY_MAP[id], m = b.movement!;
    const cls = [selected === id ? 'active' : '', m.ready ? '' : 'unwritten'].join(' ');
    return `<button class="pg ${cls}" data-id="${id}" title="${m.titleEn}">
      <div class="n">${m.number}</div><div class="e">${b.nameEn}</div><div class="z">${m.titleZh.split('，')[1]}</div></button>`;
  }).join('');
}
$('#programme').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('.pg');
  if (b) select(b.dataset.id as BodyId);
});

// ---------- 题卡 ----------
/** 题记：英文在上为主，中文在下 */
const epigraph = (en?: string, zh?: string) =>
  `<div class="c-epi">${en ? `<div class="en">${en}</div>` : ''}${zh ? `<div class="zh">${zh}</div>` : ''}</div>`;
function renderCard() {
  const card = $('#card');
  sys.frameShift = selected && !music.isPlaying ? 0.14 : 0;
  if (!selected || music.isPlaying) { card.classList.add('hidden'); return; }
  const b = BODY_MAP[selected], m = b.movement;
  if (m) {
    const track = m.ready ? getTrack(b.id) : null;
    card.innerHTML = `
      <div class="c-num">${m.number}</div>
      <div class="c-title">${m.titleEn}</div>
      <div class="c-zh">${m.titleZh}</div>
      <div class="c-rule"></div>
      ${epigraph(m.epigraphEn, m.epigraph)}
      <div class="c-meta">${m.tempo} · ${m.meter} · ${m.year}</div>
      ${track
        ? `<button class="c-listen" id="listen"><span class="ring"></span>${playingId === b.id ? '继 续' : '聆 听'}</button>
           <div class="c-foot">${RECORDING_CREDIT.short} · 约 ${Math.round(track.duration / 60)} 分钟</div>`
        : `<div class="c-pending">此 乐 章 的 画 面 尚 在 绘 制</div>`}`;
  } else {
    card.innerHTML = `
      <div class="c-title">${b.nameEn}</div>
      <div class="c-zh">${b.nameZh}</div>
      <div class="c-rule"></div>
      ${epigraph(b.lineEn, b.line)}`;
  }
  // 重新触发入场动画
  card.classList.add('hidden');
  void card.offsetWidth;
  card.classList.remove('hidden');
  card.querySelector('#listen')?.addEventListener('click', () => listen(b.id));
}

// ---------- 注记 ----------
const SPEEDS: [number, string][] = [[0, '静止'], [0.6, '缓'], [7, '一周/秒'], [60, '两月/秒'], [365, '一年/秒']];

function renderNotes() {
  const n = $('#notes');
  $('#notes-btn').classList.toggle('on', notesOpen);
  document.body.classList.toggle('notes-open', notesOpen);
  if (!notesOpen) { n.classList.add('hidden'); return; }
  const ephemeris = `
    <h3>星 历</h3>
    <div class="ctl"><span>日期</span><span id="n-date">${fmtDate(sys.date)}</span></div>
    <div class="ctl"><span>时间</span><span class="opts" data-ctl="speed">${SPEEDS.map(([v, l]) =>
      `<button data-v="${v}" class="${sys.daysPerSecond === v ? 'on' : ''}">${l}</button>`).join('')}</span></div>
    <div class="ctl"><span>比例</span><span class="opts" data-ctl="scale">
      <button data-v="vis" class="${sys.isRealScale ? '' : 'on'}">写意</button>
      <button data-v="real" class="${sys.isRealScale ? 'on' : ''}">真实</button></span></div>
    <div class="ctl"><span></span><span class="opts" data-ctl="today"><button>回到今天</button></span></div>`;

  if (!selected) {
    n.innerHTML = `<h2>The Planets<small>行星组曲</small></h2>
      <h3>关 于</h3><ul>${SUITE_FACTS.map((f) => `<li>${f}</li>`).join('')}</ul>${ephemeris}
      <div class="src">行星方位按 JPL 近似轨道根数计算，“写意”比例压缩了距离与大小。</div>
      <div class="src">${RECORDING_CREDIT.full}</div>`;
  } else {
    const b = BODY_MAP[selected], v = sys.bodies.get(selected)!;
    const rows: [string, string][] = [];
    if (b.elements && b.periodDays) {
      rows.push(['距日', `<span id="n-dist">${fmt(v.distAU, 3)} AU</span>`]);
      rows.push(['光行时', `<span id="n-light">${fmt((v.distAU * AU_KM) / 299_792.458 / 60, 1)} 分钟</span>`]);
      rows.push(['一年', fmtPeriod(b.periodDays)]);
    }
    rows.push(['一日', fmtRotation(b.rotationHours)], ['半径', `${fmt(b.radiusKm)} km`], ['平均温度', `${fmt(b.meanTempC)} °C`]);
    if (b.id !== 'sun') rows.push(['卫星', `${b.moons}`]);
    const track = b.movement?.ready ? getTrack(b.id) : null;
    const structure = track ? `<h3>乐 章 结 构</h3><ul>${track.sections.map((s) =>
      `<li class="sec"><b>${s.nameEn}</b><span class="t">${fmtTime(s.time)}</span>${s.note}</li>`).join('')}</ul>
      <div class="src">${RECORDING_CREDIT.full}${RECORDING_CREDIT.sections}</div>` : '';
    const mvFacts = b.movement ? `<h3>乐 曲</h3><ul><li>${b.movement.summary}</li>${b.movement.facts.map((f) => `<li>${f}</li>`).join('')}</ul>` : '';
    n.innerHTML = `<h2>${b.nameEn}<small>${b.nameZh}</small></h2>
      ${mvFacts}${structure}
      <h3>星 体</h3><dl>${rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('')}</dl>
      <ul style="margin-top:16px">${b.facts.map((f) => `<li>${f}</li>`).join('')}</ul>
      ${ephemeris}
      <div class="src">数据：NASA Planetary Fact Sheet；方位：JPL 近似轨道根数（1800–2050 年有效）。</div>`;
  }
  n.classList.remove('hidden');
}

$('#notes').addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button');
  const ctl = btn?.closest<HTMLElement>('[data-ctl]')?.dataset.ctl;
  if (!btn || !ctl) return;
  if (ctl === 'speed') sys.daysPerSecond = Number(btn.dataset.v);
  if (ctl === 'scale') sys.setRealScale(btn.dataset.v === 'real');
  if (ctl === 'today') sys.date = new Date();
  renderNotes();
});
function toggleNotes(open = !notesOpen) { notesOpen = open; renderNotes(); }
$('#notes-btn').addEventListener('click', () => toggleNotes());

// ---------- 选择 ----------
function select(id: BodyId | null) {
  endArrival();
  if (playingId && id !== playingId) closePerformance();
  selected = id;
  sys.focusOn(id);
  sys.setMood(moodFor(playingId ?? id));
  if (!playingId) fx.attach(id && BODY_MAP[id].movement?.ready ? id : null);
  renderProgramme();
  renderCard();
  renderNotes();
}
sys.setPickHandler((id) => select(id));

// ---------- 演奏 ----------
function listen(id: BodyId) {
  if (playingId === id) { music.play(); return; }
  const track = getTrack(id);
  if (!track) return;
  music.load(track);
  playingId = id;
  fx.attach(id);
  sys.setMood(moodFor(id));
  setupPlayer(id);
  music.play(0);
  wake();
}

function closePerformance() {
  music.stop();
  fx.detach();
  playingId = null;
  document.body.classList.remove('has-player');
  $('#player').classList.add('hidden');
  hideIntertitle();
}

function setupPlayer(id: BodyId) {
  const track = music.current!;
  document.body.classList.add('has-player');
  $('#player').classList.remove('hidden');
  $('#p-name').textContent = BODY_MAP[id].movement!.titleEn;
  $('#p-ticks').innerHTML = track.sections.map((s) =>
    `<span class="tick" style="left:${(s.time / track.duration) * 100}%"><i>${s.nameEn}</i></span>`).join('');
  fitTicks();
}

/** 进度条上的段落名：离下一个刻度太近、放不下的先隐藏，鼠标指到刻度时再显示 */
function fitTicks() {
  const ticks = [...document.querySelectorAll<HTMLElement>('#p-ticks .tick')];
  const end = $('#p-progress').getBoundingClientRect().right + 16;
  ticks.forEach((t, i) => {
    const right = t.querySelector('i')!.getBoundingClientRect().right;
    const next = ticks[i + 1]?.getBoundingClientRect().left ?? end;
    t.classList.toggle('tight', right > next - 8);
  });
}
// 窗口缩放、注记抽屉开合都会改变进度条宽度
new ResizeObserver(fitTicks).observe($('#p-progress'));

/** 段落名只用英文；诗句英文为主，中文在下 */
type Line = { en: string; zh: string };
let itTimer = 0;
function showIntertitle(name: string, line: Line, hold = 7000) {
  const it = $('#intertitle');
  it.classList.remove('show');
  clearTimeout(itTimer);
  itTimer = window.setTimeout(() => {
    it.querySelector('.it-name')!.textContent = name;
    it.querySelector('.it-line .en')!.textContent = line.en;
    it.querySelector('.it-line .zh')!.textContent = line.zh;
    it.classList.add('show');
    itTimer = window.setTimeout(() => it.classList.remove('show'), hold);
  }, 700);
}
function hideIntertitle() { clearTimeout(itTimer); $('#intertitle').classList.remove('show'); }

music.onSection((s: Section | null) => {
  $('#p-section').textContent = s ? s.nameEn : '';
  if (!s || !playingId) return;
  const idx = music.current!.sections.indexOf(s);
  if (music.isPlaying) {
    // 第一段镜头从远处推近，只留画面和音乐；从第二段开始出字幕
    if (idx > 0) showIntertitle(s.nameEn, { en: s.captionEn, zh: s.caption });
    const shot = SHOTS[playingId]?.[idx];
    if (shot && selected === playingId) sys.setShot(shot, s.end - s.time, idx === 0 ? 5 : 3.5);
  }
});
music.onCue((c) => fx.onCue(c, music.current!.sections[c.section]));
music.onEnd(() => {
  // 曲终：留一段寂静，再回到题卡
  setTimeout(() => {
    if (music.isPlaying) return;
    showIntertitle('', { en: 'Fine', zh: '' }, 4000);
    sys.focusOn(selected);
    renderCard();
  }, 1500);
});

$('#p-play').addEventListener('click', () => { music.toggle(); });
$('#p-close').addEventListener('click', () => { closePerformance(); sys.focusOn(selected); fx.attach(selected); renderCard(); });
$('#p-progress').addEventListener('click', (e) => {
  const r = $('#p-progress').getBoundingClientRect();
  const sec = ((e.clientX - r.left) / r.width) * music.duration;
  const s = music.current?.sections.find((x) => sec >= x.time && sec < x.end);
  music.seek(s && sec - s.time < 4 ? s.time : sec);
});

// ---------- 演奏中鼠标静止则隐去界面 ----------
let wakeTimer = 0;
function wake() {
  document.body.classList.add('awake');
  clearTimeout(wakeTimer);
  wakeTimer = window.setTimeout(() => document.body.classList.remove('awake'), 2600);
}
window.addEventListener('pointermove', (e) => {
  // 开场：点完“开始”手还会带动鼠标，所以先等 1.5 秒，再累计移动距离
  if (arriving && performance.now() - arriveAt > 1500) {
    arriveMove += Math.hypot(e.movementX, e.movementY);
    if (arriveMove > 80) endArrival();
  }
  wake();
});

let wasPlaying = false;
function syncPlayState() {
  const p = music.isPlaying;
  if (p === wasPlaying) return;
  wasPlaying = p;
  document.body.classList.toggle('performing', p);
  sys.performing = p;
  $('#p-play').classList.toggle('playing', p);
  if (p) toggleNotes(false);
  // 只在停下时收起字幕。开始播放的同一帧里，第一段的字幕刚刚排上，不能被清掉
  else hideIntertitle();
  renderCard();
}

// ---------- 键盘 ----------
window.addEventListener('keydown', (e) => {
  endArrival();
  if (e.code === 'Space') {
    e.preventDefault();
    if (music.current) music.toggle();
    else if (selected && BODY_MAP[selected].movement?.ready) listen(selected);
  } else if (e.key === 'Escape') {
    if (notesOpen) toggleNotes(false);
    else select(null);
  } else if (e.key === 'n' || e.key === 'N') toggleNotes();
  else if (/^[1-7]$/.test(e.key)) select(MOVEMENT_ORDER[Number(e.key) - 1]);
});

// ---------- 主循环 ----------
let last = performance.now();
let uiTick = 0;
function frame(now: number) {
  // 首帧的时间戳可能早于 last，负的 dt 会让各处的渐变反向
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;

  music.update(dt);
  syncPlayState();
  // 开场镜头快落定时，界面文字淡入
  if (arriving && sys.flyProgress > 0.85) endArrival();
  fx.update(dt, music.isPlaying ? music.level() * 0.6 : 0, music.isPlaying);
  // 标为 fade 的段落：画面随音乐一起沉入黑暗；结束后再慢慢亮回来
  const sec = music.isPlaying ? music.section : null;
  const fadeK = sec?.fx === 'fade' ? Math.min(1, (music.position - sec.time) / (sec.end - sec.time)) : 0;
  const dimTo = Math.pow(fadeK, 1.3) * 0.92;
  sys.dim += (dimTo - sys.dim) * Math.min(1, dt * (dimTo > sys.dim ? 2 : 0.4));
  sys.update(dt);

  if (music.current) {
    const pos = music.position;
    $('#p-time').textContent = fmtTime(pos);
    $('#p-fill').style.width = `${(pos / music.duration) * 100}%`;
  }

  uiTick += dt;
  if (uiTick > 0.25 && notesOpen) {
    uiTick = 0;
    const d = document.getElementById('n-date');
    if (d) d.textContent = fmtDate(sys.date);
    if (selected) {
      const v = sys.bodies.get(selected)!;
      const nd = document.getElementById('n-dist'), nl = document.getElementById('n-light');
      if (nd) nd.textContent = `${fmt(v.distAU, 3)} AU`;
      if (nl) nl.textContent = `${fmt((v.distAU * AU_KM) / 299_792.458 / 60, 1)} 分钟`;
    }
  }
  requestAnimationFrame(frame);
}

renderProgramme();
requestAnimationFrame(frame);

// 调试用
Object.assign(window, { sys, music });
