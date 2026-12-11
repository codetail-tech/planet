# The Planets · 行星组曲

以古斯塔夫·霍尔斯特（Gustav Holst）的《行星组曲》（*The Planets*, Op. 32）为灵感的 macOS 桌面应用。主画面是一个 3D 太阳系，配乐是 Holst 本人 1922–23 年指挥伦敦交响乐团的录音。七个乐章各有自己的色调、镜头和随音乐变化的画面。

A macOS desktop app inspired by Gustav Holst's *The Planets*. It renders a 3D solar system and plays Holst's own 1922–23 recording with the London Symphony Orchestra. Each of the seven movements has its own colour grading, camera work and music-driven effects.

![火星题卡](docs/screenshots/mars-card.jpg)

<p>
  <img src="docs/screenshots/venus-caption.jpg" width="49%" alt="金星 · Ripples">
  <img src="docs/screenshots/uranus-climax.jpg" width="49%" alt="天王星 · Havoc">
  <img src="docs/screenshots/neptune-voices.jpg" width="49%" alt="海王星 · Voices">
  <img src="docs/screenshots/overview.jpg" width="49%" alt="太阳系总览">
</p>

## 功能 / Features

- **七个乐章**：全部使用原版录音，没有合成音乐。
- **段落与字幕**：每个乐章分成 5 到 7 段，每段换一个镜头。从第二段起，每段开头浮现一句诗句，英文在上，中文在下。
- **随音乐变化的画面**：录音事先分析出响度和起音，画面据此触发冲击波、焰火、钟声波纹、色散等效果。
- **注记**：每颗星球的物理数据、乐曲背景，以及带时间点的乐章结构。
- **真实的行星方位**：行星按当天日期排布。在注记里可以调整时间流速、回到今天，并在“写意”和“真实”比例之间切换。

| 乐章 | 色调 | 音乐触发的效果 |
|---|---|---|
| I. Mars | 血红、焦黑 | 冲击波，飞散的余烬 |
| II. Venus | 玫瑰金的柔光 | 闪烁的光点，浮尘 |
| III. Mercury | 水银般的银白与冷青 | 银、金两色交替的流光 |
| IV. Jupiter | 琥珀与金 | 金色焰火，环绕的光带 |
| V. Saturn | 褪色的骨白与灰蓝 | 青铜色的钟声波纹，缓落的沙尘 |
| VI. Uranus | 青绿与紫 | 青紫爆闪，高潮时的色散抖动，绕倾斜自转轴的漩涡 |
| VII. Neptune | 深海般的群青 | 极淡的冰晶，飘雪；结尾随合唱一起暗下去 |

## 操作 / Controls

| 操作 | 作用 |
|---|---|
| 拖动、滚轮 | 旋转视角、缩放 |
| 点击星球或底部节目单 | 选中星球，显示题卡 |
| `1`–`7` | 选中对应乐章 |
| `Space` | 播放 / 暂停；选中乐章后按下即开始聆听 |
| `N` | 打开 / 关闭注记 |
| `Esc` | 关闭注记；注记未打开时回到总览，正在演奏的乐章会停止 |

## 运行 / Getting Started

需要 Node.js 22.12 或更高版本。目前只在 macOS（Apple Silicon）上构建和测试过，界面字体用的是 macOS 自带的 Baskerville、Didot 和宋体。

```bash
npm install
npm run dev      # 开发模式：Vite 热更新 + Electron 窗口
npm start        # 构建后以正式版本运行
```

打包 DMG，输出到 `release/`：

```bash
npm run dist
```

打包时会给 App 做完整的本地签名（ad-hoc），但没有用 Apple 开发者证书，也没有经过公证。自己构建的可以直接打开。从网上下载的副本，第一次打开时会被 macOS 拦截：

1. 把 App 拖进“应用程序”，双击打开，在提示框里点“完成”。
2. 打开“系统设置 → 隐私与安全性”，在页面下方点“仍要打开”，再确认一次。

也可以在终端里去掉下载标记，之后就能直接打开：

```bash
xattr -dr com.apple.quarantine "/Applications/The Planets.app"
```

## 工作原理 / How It Works

- **录音**：整套组曲是一个 Ogg 文件（44:41），每个乐章是其中的一段，用 `HTMLAudioElement` 播放。
- **离线分析**：`npm run analyze` 解码录音，按乐章之间的静音定出乐章边界，计算 20 Hz 的响度包络，并用频谱通量（spectral flux）找出起音，结果写入 `src/audio/recording.json`。运行时直接读取这份数据，不做实时音频分析，从而避开 Web Audio 在 `file://` 下的跨域限制。
- **段落**：`src/audio/sections.ts` 定义每段的起始时间、英文段落名、中英文诗句和乐曲说明。起始时间是根据响度曲线估计的，可能有几秒误差。
- **渲染**：使用 Three.js，后期处理包括辉光和逐乐章的调色。星球名字是 CSS2D 标签，只在鼠标指向时出现。
- **行星方位**：使用 JPL 的近似轨道根数（E. M. Standish，适用于 1800–2050 年），解开普勒方程求出位置。

## 项目结构 / Project Structure

```
electron/main.cjs     Electron 主进程（窗口、菜单）
src/main.ts           界面、播放器与演奏流程
src/scene/            3D 场景：太阳系、调色与镜头（mood.ts）、音乐效果（MusicFX.ts）、着色器与纹理
src/audio/            播放器、段落与字幕（sections.ts）、分析数据（recording.json）
src/data/planets.ts   星球数据、乐章信息与题记
src/astro/kepler.ts   轨道计算
scripts/              录音分析与冒烟测试
public/audio/         录音文件及其来源说明
```

## 测试 / Testing

冒烟测试会打开一个静音窗口，自动走完播放流程，检查播放状态并截图，截图保存在 `release/` 下：

```bash
npm run build
npx electron scripts/smoke.cjs          # 开场、火星、金星、注记
npx electron scripts/smoke-suite.cjs    # 开场与星球名字；水星到海王星的每一段、高潮和结尾
npx electron scripts/smoke-suite.cjs mars venus   # 只测指定的乐章
```

要测试打包后的 App，把 `SMOKE_INDEX` 设为其中 `index.html` 的绝对路径：

```bash
SMOKE_INDEX="$PWD/release/mac-arm64/The Planets.app/Contents/Resources/app.asar/dist/index.html" \
  npx electron scripts/smoke-suite.cjs
```

## 录音与数据来源 / Recording & Sources

- **录音**：Gustav Holst 指挥伦敦交响乐团，Columbia 唱片，1922–23 年声学录音，来自 [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Holst_-_The_Planets_%28Columbia_1922-23%29.flac)。该录音在美国属公有领域，其他国家和地区的情况请自行确认。详见 [`public/audio/SOURCE.md`](public/audio/SOURCE.md)。
- **作品**：Holst 于 1934 年去世，作品已进入公有领域。
- **星球数据**：[NASA Planetary Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/)。
- **轨道根数**：[JPL Approximate Positions of the Planets](https://ssd.jpl.nasa.gov/planets/approx_pos.html)。

## 许可 / License

代码以 [MIT 许可证](LICENSE) 发布。`public/audio/` 里的录音不在此许可范围内，它本身属公有领域，见上一节。

Code is released under the [MIT License](LICENSE). The recording in `public/audio/` is not covered by it; it is in the public domain (see above).
