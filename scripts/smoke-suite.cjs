// 逐乐章冒烟测试：每个乐章截题卡、每个段落、全曲最强处，并检查播放状态。
// 用法：npm run build && npx electron scripts/smoke-suite.cjs [mercury jupiter ...]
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
  const probe = () => js(`({ playing: music.isPlaying, paused: music.el.paused, pos: +music.position.toFixed(1),
    section: music.section && music.section.name, dim: +sys.dim.toFixed(2), error: music.el.error && music.el.error.message,
    it: document.querySelector('#intertitle').classList.contains('show')
      ? [...document.querySelectorAll('#intertitle span')].map((e) => e.textContent).filter(Boolean).join(' | ') : null })`);
  await wait(2000);
  await js(`document.querySelector('#enter').click()`);
  await wait(4000);
  const report = [];
  for (const [mi, id] of MOVEMENTS.entries()) {
    await js(`document.querySelector('.pg[data-id="${id}"]').click()`);
    await wait(3500);
    await shot(`${id}-0-card`);
    await js(`document.querySelector('#listen').click()`);
    await wait(1500);
    const info = await js(`({ n: music.current.sections.length, names: music.current.sections.map((s) => s.name),
      times: music.current.sections.map((s) => [s.time, s.end]), peak: music.current.cues.find((c) => c.peak)?.time })`);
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
      const [a, b] = info.times[info.n - 1];
      await js(`music.seek(${b - 8})`);
      await wait(6000);
      states.push(await probe());
      await shot(`${id}-fade-end`);
    }
    // 跳到结尾，确认自动停下，并出现“终 / Fine”
    await js(`music.seek(music.duration - 2)`);
    await wait(5500);
    states.push(await probe());
    await shot(`${id}-fine`);
    report.push({ id, sections: info.names.join(' / '), peak: info.peak, states });
    void mi;
  }
  console.log(JSON.stringify({ report, errors }, null, 2));
  app.quit();
});
