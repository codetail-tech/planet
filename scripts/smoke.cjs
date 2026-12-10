// 冒烟测试：加载构建产物，模拟操作并截图，输出控制台报错。
// 用法：npm run build && npx electron scripts/smoke.cjs
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

app.commandLine.appendSwitch('mute-audio');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// 窗口被遮挡时 Chromium 会暂停渲染，测试需要画面持续运行
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

const OUT = path.join(__dirname, '..', 'release', 'smoke');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const audio = [];
const probe = (label) => `({ label: ${JSON.stringify(label)}, playing: music.isPlaying, paused: music.el.paused,
  fileTime: +music.el.currentTime.toFixed(2), pos: +music.position.toFixed(2), ready: music.el.readyState,
  error: music.el.error && music.el.error.message, level: +music.level().toFixed(2) })`;

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, titleBarStyle: 'hiddenInset', webPreferences: { backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', (e) => {
    if (e.level === 'error' || e.level === 'warning') errors.push(`[${e.level}] ${e.message}`);
  });
  win.webContents.on('render-process-gone', (_e, d) => errors.push(`renderer gone: ${d.reason}`));
  // SMOKE_INDEX 可指向打包后 app.asar 内的 index.html
  await win.loadFile(process.env.SMOKE_INDEX || path.join(__dirname, '..', 'dist', 'index.html'));
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  const click = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`);

  await wait(2500);
  await shot('01-intro');
  await click('#enter');
  await wait(10000);
  await shot('02-overview');

  await click('.pg[data-id="mars"]');
  await wait(3500);
  await shot('03-mars-card');
  await click('#listen');
  await wait(7000);
  audio.push(await js(probe('mars-opening')));
  await shot('04-mars-opening');
  await js(`music.seek(music.current.sections[2].time + 0.5)`);
  await wait(4500);
  await shot('05-mars-climax');
  await js(`music.seek(music.current.sections[3].time + 0.5)`);
  await wait(6000);
  await shot('06-mars-trumpets');
  await js(`music.seek(music.current.sections[4].time + 40)`);
  await wait(5000);
  await shot('07a-mars-return');
  await js(`music.seek(music.current.cues.find((c) => c.final).time - 1.2)`);
  await wait(1900);
  await shot('07-mars-finale');
  audio.push(await js(probe('mars-finale')));

  await click('.pg[data-id="venus"]');
  await wait(3500);
  await shot('08-venus-card');
  await click('#listen');
  await wait(8000);
  await shot('09-venus-dawn');
  await js(`music.seek(music.current.sections[1].time + 0.5)`);
  await wait(6000);
  await shot('10-venus-whisper');
  audio.push(await js(probe('venus-whisper')));
  await js(`music.seek(music.current.sections[3].time + 50)`);
  await wait(6000);
  await shot('10a-venus-ripple');
  // 播放到乐章结尾，确认会自动停下而不是继续播放下一乐章
  await js(`music.seek(music.duration - 3)`);
  await wait(5000);
  audio.push(await js(probe('venus-after-end')));
  await js(`music.play(music.current.sections[1].time + 10)`);
  await wait(1500);
  await js(`music.pause()`);
  await wait(800);
  await click('#notes-btn');
  await wait(1200);
  await shot('11-venus-notes');

  await click('#notes-btn');
  await click('.pg[data-id="saturn"]');
  await wait(3500);
  await shot('12-saturn-card');

  const state = await js(`({ playing: music.isPlaying, perf: document.body.className })`);
  console.log(JSON.stringify({ state, audio, errors }, null, 2));
  app.quit();
});
