// 冒烟测试：加载构建产物，模拟操作并截图，输出控制台报错。
// 用法：npm run build && npx electron scripts/smoke.cjs
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

app.commandLine.appendSwitch('mute-audio');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const OUT = path.join(__dirname, '..', 'release', 'smoke');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1440, height: 900, show: true, titleBarStyle: 'hiddenInset' });
  const errors = [];
  win.webContents.on('console-message', (e) => {
    const { level, message } = e;
    if (level === 'error' || level === 'warning' || level === 3 || level === 2) errors.push(`[${level}] ${message}`);
  });
  win.webContents.on('render-process-gone', (_e, d) => errors.push(`renderer gone: ${d.reason}`));
  await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const shot = async (name) => fs.writeFileSync(path.join(OUT, `${name}.png`), (await win.webContents.capturePage()).toPNG());

  await wait(1500);
  await shot('01-intro');
  await js(`document.querySelector('#enter').click()`);
  await wait(1500);
  await shot('02-overview');

  await js(`document.querySelector('.mv[data-id="mars"]').click()`);
  await wait(2500);
  await js(`document.querySelector('#listen').click()`);
  await wait(6000);
  await shot('03-mars-opening');
  await js(`music.seek(music.current.sections[2].time + 1)`);
  await wait(2500);
  await shot('04-mars-climax');
  await js(`music.seek(music.current.sections[5].time + 14.5)`);
  await wait(3500);
  await shot('05-mars-finale');
  const marsInfo = await js(`({ dur: music.duration, notes: music.current.notes.length, pos: music.position, playing: music.isPlaying })`);

  await js(`document.querySelector('.mv[data-id="venus"]').click()`);
  await wait(2500);
  await js(`document.querySelector('#listen').click()`);
  await wait(3000);
  await js(`music.seek(music.current.sections[1].time + 2)`);
  await wait(5000);
  await shot('06-venus');
  const venusInfo = await js(`({ dur: music.duration, notes: music.current.notes.length, level: music.level(0, 0.35) })`);

  await js(`document.querySelector('.mv[data-id="saturn"]').click()`);
  await wait(2500);
  await shot('07-saturn');

  await js(`document.querySelector('#overview').click(); document.querySelector('[data-scale="real"]').click()`);
  await wait(4000);
  await shot('08-real-scale');
  await js(`document.querySelector('.mv[data-id="earth"]').click()`);
  await wait(3000);
  await shot('09-earth-real');

  console.log(JSON.stringify({ marsInfo, venusInfo, errors }, null, 2));
  app.quit();
});
