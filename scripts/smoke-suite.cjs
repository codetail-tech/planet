// 逐乐章冒烟测试：开场、星球名字的悬停显示、每个乐章的题卡、每个段落、全曲最强处与结尾。
// 用法：npm run build && npx electron scripts/smoke-suite.cjs [mars venus ...]
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
app.commandLine.appendSwitch('mute-audio');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// 窗口被遮挡时 Chromium 会暂停渲染，测试需要画面持续运行
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
const OUT = path.join(__dirname, '..', 'release', 'smoke-suite');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = process.argv.slice(2).filter((a) => /^[a-z]+$/.test(a));
const MOVEMENTS = ids.length ? ids : ['mercury', 'jupiter', 'saturn', 'uranus', 'neptune'];

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, titleBarStyle: 'hiddenInset', webPreferences: { backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error' || e.level === 'warning') errors.push(`[${e.level}] ${e.message}`);
  });
  win.webContents.on('render-process-gone', (_e, d) => errors.push(`renderer gone: ${d.reason}`));
  await win.loadFile(process.env.SMOKE_INDEX || path.join(__dirname, '..', 'dist', 'index.html'));
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  const mouse = (x, y) => win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(x), y: Math.round(y) });
  // 当前屏幕上的文字：界面是否显示、可见的星球名字、字幕
  const ui = () => js(`({
    arriving: document.body.classList.contains('arriving'),
    masthead: +getComputedStyle(document.querySelector('#masthead')).opacity,
    programme: +getComputedStyle(document.querySelector('#programme')).opacity,
    labels: [...document.querySelectorAll('.label')].filter((e) => +getComputedStyle(e).opacity > 0.05).map((e) => e.dataset.id) })`);
  const probe = () => js(`({ playing: music.isPlaying, paused: music.el.paused, pos: +music.position.toFixed(1),
    section: music.section && music.section.name, dim: +sys.dim.toFixed(2), error: music.el.error && music.el.error.message,
    it: document.querySelector('#intertitle').classList.contains('show')
      ? [...document.querySelectorAll('#intertitle .it-name, #intertitle .it-line span')].map((e) => e.textContent).filter(Boolean).join(' | ') : null })`);
  const screenOf = (id) => js(`(() => { const p = sys.bodies.get('${id}').group.position.clone().project(sys.camera);
    return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; })()`);

  await wait(2000);
  // ---------- 开场：镜头飞行中没有任何文字，落定后界面淡入 ----------
  const opening = {};
  await js(`document.querySelector('#enter').click()`);
  await wait(3500);
  opening.flight = await ui();
  await shot('00-opening-flight');
  await wait(7500);
  opening.landed = await ui();
  await shot('00-opening-landed');
  // ---------- 总览：星球名字只在鼠标指着时出现 ----------
  const j = await screenOf('jupiter');
  mouse(j.x, j.y);
  await wait(800);
  opening.hoverJupiter = await ui();
  await shot('00-overview-hover');
  mouse(30, 450);
  await wait(1200);
  opening.hoverAway = await ui();
  // ---------- 没有乐章的天体：题卡上的题记 ----------
  for (const id of ['sun', 'earth']) {
    await js(`sys.onPick('${id}')`);
    await wait(3500);
    await shot(`00-${id}-card`);
  }

  const report = [];
  for (const id of MOVEMENTS) {
    await js(`document.querySelector('.pg[data-id="${id}"]').click()`);
    await wait(3500);
    await shot(`${id}-0-card`);
    await js(`document.querySelector('#listen').click()`);
    await wait(1500);
    const info = await js(`({ n: music.current.sections.length, names: music.current.sections.map((s) => s.name),
      times: music.current.sections.map((s) => [s.time, s.end]), peak: music.current.cues.find((c) => c.peak)?.time })`);
    // 进度条：放不下的段落名隐藏，可见的名字互不重叠
    const ticks = await js(`(() => {
      const t = [...document.querySelectorAll('#p-ticks .tick')];
      const vis = t.filter((e) => !e.classList.contains('tight')).map((e) => e.querySelector('i').getBoundingClientRect());
      const tight = t.filter((e) => e.classList.contains('tight'));
      const r = tight[0] && tight[0].getBoundingClientRect();
      return { tight: tight.map((e) => e.textContent), overlap: vis.some((b, i) => i > 0 && b.left < vis[i - 1].right),
        firstTight: r ? { x: r.left + 0.5, y: r.top + r.height / 2 } : null };
    })()`);
    mouse(720, 450);
    await wait(1500);
    await shot(`${id}-player`);
    if (ticks.firstTight) {
      mouse(ticks.firstTight.x, ticks.firstTight.y);
      await wait(500);
      ticks.hoverShows = await js(`+getComputedStyle(document.querySelector('#p-ticks .tick.tight i')).opacity`);
      await shot(`${id}-tick-hover`);
      mouse(30, 450);
    }
    const states = [];
    for (let i = 0; i < info.n; i++) {
      const [a, b] = info.times[i];
      await js(`music.seek(${a + Math.min(12, (b - a) * 0.35)})`);
      await wait(5200);
      states.push(await probe());
      await shot(`${id}-${i + 1}-${info.names[i]}`);
    }
    if (info.peak != null) {
      await js(`music.seek(${info.peak - 1.0})`);
      await wait(1500);
      await shot(`${id}-peak`);
    }
    if (id === 'neptune') {
      const [, b] = info.times[info.n - 1];
      await js(`music.seek(${b - 8})`);
      await wait(6000);
      states.push(await probe());
      await shot(`${id}-fade-end`);
    }
    // 跳到结尾，确认自动停下，并出现 “Fine”
    await js(`music.seek(music.duration - 2)`);
    await wait(5500);
    states.push(await probe());
    await shot(`${id}-fine`);
    report.push({ id, sections: info.names.join(' / '), peak: info.peak, ticks, states });
  }
  console.log(JSON.stringify({ opening, report, errors }, null, 2));
  app.quit();
});
