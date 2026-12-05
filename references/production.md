# 镜头工具与输出

实现动画前完整阅读[《02-动画实现规范》原文](02-动画实现规范.md)。通用镜头工具沿用原文的动作缓动、镜头节奏与抽帧检查，构图和坐标按当前画幅重排。

9:16 镜头可用[动画套件](animation-kit.md)的 `addScene()` 制作分组表演和镜头运动。套件的 `film.js` 用 `scripts/build.mjs --kit` 构建。以下通用镜头工具处理自定义 SVG 镜头及横竖屏重排。

[可改的故事示例](../examples/last-train/story.js)在浏览器定义 `window.crimsonFilm = {title, shots}`，每镜写 `{name, duration, draw(frame)}`。`draw` 返回该时刻的内联 SVG 片段，可以任意放图形、文字和遮挡。通过 `frame.t`（镜内秒）、`p`（镜内比例）、`duration`、`w`、`h` 和 `portrait` 求画面。16:9 用 1280×720 布局单位，9:16 用 720×1280，输出分别为 1920×1080 和 1080×1920。

- `Crimson.actor('scientist', {x:390, feet:620, scale:0.7, pose:{head:{transform:'rotate(-2 200 155)'}}})`。落脚坐标默认原画的 (200,760)，需要别的原点时给 `anchor:[x,y]`。每个 `pose` 以真实 SVG 组 ID 选择部件，内容是要写入的 SVG 属性。已有 transform 保留并拼接新变换。
- `Crimson.art('hazard-tape', {x:0, y:100, scale:1, opacity:0.6})`。普通素材按 viewBox 左上落点，支持 `angle` 与 `anchor`。同一素材多个实例自动区分 ID，SVG 用属性形式的本地 `url(#id)` 或 `href="#id"` 定义裁切、图案或符号。避免按全局 ID 写 CSS。
- `Crimson.text()` 处理文字转义，`color('alarm')` 取原色板。 `ramp(t, start, end)`、`smooth(t, start, end)` 与 `mix(a, b, phase)` 控制绝对时间插值。循环从镜内时间和演员固定偏移计算，配音驱动按实测秒数输入。
- 蔚蓝联盟同样使用现有接口，例如 `Crimson.actor('az-01', {x:390, feet:620, scale:0.7})` 和 `Crimson.art('az-prop-04', {x:600, y:320, scale:0.6})`。可用 `Crimson.color('sky')` 或 CSS `var(--sky)` 取蓝光，`serum` 是共用色。查看[角色和道具编号](azure-faction.md)。
- 新素材用小写英文短文件名和 `viewBox`，放单独目录，用 `--assets` 声明；可多次指定，文件名就是素材 ID。使用纯 SVG 和本地引用。复杂表演可以在同一剧情脚本自由画分层场景。现成字体按系统回退，若要跨机器字形一致，按交付工程选用已获许可的本地字体。
- 成片可见文字只用于剧情或需要读的信号。按目标画幅和发布平台的界面覆盖范围检查重要文字与动作。

## 构建

从技能目录运行。构建依赖 Node.js，离线 HTML 双击即播，可以选镜头、拖时间轴、切换画幅。采集接口接受 `?cap=1&play=0&aspect=16x9`，并提供 `window.__dur`、`window.__size` 与 `window.__seek(seconds)`。

```powershell
node scripts/build.mjs --story examples/last-train/story.js --assets examples/last-train/art --check-only
node scripts/build.mjs --story examples/last-train/story.js --assets examples/last-train/art --out LastTrain.html
```

同一文件只在显式传 `--overwrite` 时改写。`--check-only` 检查输入和语法，打开 HTML 并从首帧拖到尾帧才验证完整脚本与画面。素材原稿维护时，用 `python scripts/import_source.py "<赤疫原始素材包>"` 导入；源包变更时加 `--update` 刷新本地技能副本。

## 采集

`scripts/render.mjs` 用 Playwright + Chrome/Chromium 逐帧截图。用 `--times` 把 `--out` 指到静帧目录，抽检人物接触、切点和尾帧。按实际使用的 Chrome 和 Playwright 指定 `--chrome`、`--playwright`。

有配音时先用实测音轨排镜，在离线 HTML 中核对台词、字幕与动作。按当前项目的定稿流程用 FFmpeg 采集 MP4。可用 `--ffmpeg` 和 `--ffprobe` 指定已有工具，输出示例为 30 fps。

```powershell
node scripts/render.mjs --html LastTrain.html --out LastTrain.mp4 --aspect 16x9 --fps 30
```

