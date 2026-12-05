# 赤疫动画套件

写分镜前完整阅读[《01-分镜脚本书写规范》原文](01-分镜脚本书写规范.md)。实现动画前完整阅读[《02-动画实现规范》原文](02-动画实现规范.md)，按其中的动作、运镜、节奏参数和抽帧清单执行。

引擎在 `assets/animation-kit.js`，参考样片在 `examples/ep00/`（script.yaml、film.js、final.mp4、reference-sheet.png）。**所有视频都用这套引擎**：竖屏 1080×1920 为默认，横屏在构建时加 `--aspect 16x9` 改为 1920×1080，站位按《01》4.2 的横屏表重排。

## 分镜交接

`script.yaml` 是分镜交接稿。实现时用同一场景 ID 和时长写 `film.js`，每个 `addScene()` 对应一场。用 `purpose` 写本场推进了什么。`layout` 记录景别、脚底站位、比例、遮挡和所需素材。`beats` 记录角色、动作区间、动作意图和接触点。`camera`、`fx`、`dialogue`、`sound` 需要时填写。已确认的分镜表能传递这些信息时，可沿用原表。

```yaml
meta: {episode_title: 门禁扫描, format: {width: 1080, height: 1920, fps: 30}, duration: 4.2}
cast: [{id: char.azhe, as: 阿哲, note: 示例使用原画}]
scenes:
  - id: s1_scan
    title: 门前
    duration: 4.2
    purpose: 确认门禁在响应扫描器
    palette: blue
    background: 蓝灰暗廊和圆角门框
    transition_in: cut
    layout: [{id: char.azhe, shot: medium, x: 372, feet_y: 1465, scale: 1.3}]
    camera: [{move: push_in, from: 1, to: 1.08, focus: [535, 945]}]
    beats:
      - {t: [0.6, 1.7], who: char.azhe, action: arm_raise, acting: 抬扫描器对准门锁}
      - {t: [1.55, 2.95], who: char.azhe, action: glow, params: {anchor: scanner_screen}, acting: 扫描器先亮，门锁随后响应}
    fx: [{t: [2.0, 2.5], type: ring, at: char.azhe.scanner_screen}]
    sound: [{t: 2.0, sfx: beep}]
```

- 行进镜头先交代空间、人物与道具，再给动作和反应。静止可以用于悬念。套件样片每隔几秒推进一拍，具体时长、场数和运镜服从剧情和实测音轨。
- 原创剧情沿用画法，`cast` 按本次人物设定填写。需新增角色、视角、手型或道具时记 `requests`，先把同尺站姿和关键动作定好。需要解释事实时按确认稿记 `facts` 和来源。
- `duration` 合计等于全片时长。每个 `t` 用镜内秒数，字幕和音效在 `[0, duration]` 内。混音或全片回执用全片秒数，由前序各镜时长加上该点的镜内秒数。
- 声音点围绕动作响应。门锁变灯、警报出现或角色开口才需要相应的提示音或配音，悬念段可以保留安静。用实际配音编排字幕和画面，再按动作时间混入音效。

## 镜头和分组表演

| 用途 | 接口 |
| --- | --- |
| 场景与时间 | `addScene(id, duration, setup, render)`。在 `setup` 调一次 `scene(id, color)` 并建道具、角色和特效。`render(t, T)` 每帧读镜内秒数 `t` 与全片秒数 `T`。`K(t, [[t0, v0], [t1, v1]], ease)` 按递增时间插值，支持 `io`、`out`、`inn`、`back`、`lin`。 |
| 镜头 | `setCam(cam, scale, focusX, focusY, dx, dy)` 将画面中心对准一个世界点。`shake()` 给衰减偏移。推近前先检查背景边界，镜头转向后检查人物视线和画面焦点。 |
| 角色 | `mkChar('char.chenmo', cam, {x, y, s})` 用原画 `civ-04`，`x, y` 是脚底在世界中的位置，原 SVG 锚点 `(200, 760)`，`s` 等比，`flip:-1` 可镜像。`pose(c, {...idle(t, seed), hr, al, ar, ex})` 支持头部转动、左右臂、视线、眨眼和透明度，`walk()` / `march()` 提供起伏。 |
| 道具与图层 | `img('prop.monitor.blue', cam, css)` 放道具。`assetAnchor(c, 'hand_right')` 得到 `[x, y, group]`，`attachGlow(c, group, x, y, options)` 让光随组运动。`pose()` 后用 `anchorWorld(c, name)` 得到当前动作中的世界坐标。自定义点可用 `toWorld(c, x, y, group)`。 |
| 特效 | `pool()` + `burst()` / `trail()` 管粒子、`ring()` 管扩散环、`flashAt()` 管短闪、`alarmBorder()` 管警戒边框，`wipe()`、`tapeBanner()`、`virionZoom()` 用于切场，`scanBeam()`、`alarmBeam()` 管光束。脉动 `pulse()` 与有种子的 `rnd()` 按时间求值。 |
| 招牌组件 | `ecgLine()` 心电线、`networkSpread()` 传播网络、`counter()` 计数、`hudText()` / `hudCorners()` HUD、`dossier()` 人物档案卡、`alertTitle()` 警告 / 希望标题卡、`titleCard()` 片名卡。用法见《02》4.4 和 `examples/ep00/film.js` |
| 背景 | `bgLab()` + `bench()`、`bgOffice()`、`bgStreet()`、`bgData()`、`bgBlueRoom()`、`bgSplit()`，见《02》4.5 |
| 声音 | `bed(场景, 名字, {from, to})` 氛围底、`sfx(场景, 秒, 名字, {gain, …})` 音效，见《02》第 6 节 |
| 字幕 | `sub(id, t0, t1, speaker, line, color, {typewriter:false})`，`\n` 可换行。默认逐字显示，可为按实测语音同步的普通字幕关闭。套件默认字幕位置为竖屏预留右侧及底部界面区。 |

套件 ID 和锚点见[素材表](../assets/library/animation.json)。灯、腕带和检测器的光效要挂在承载它的原组上。道具离手或放到桌上时，在接触帧把当前锚点交给独立道具，后续由桌面或空间坐标驱动。袖口对齐、抓握和移交需抽动作前、中、后三帧。

原创角色按[人物定稿](art-direction.md#原创人物定稿)制作分层 SVG，套件角色用 `viewBox="0 0 400 800"`、脚底 `(200,760)`。`--assets` 指向自定义 SVG 目录，例如 `mkChar('night-clerk', cam, options)` 调用 `night-clerk.svg`。`options.pivots` 可指定 `head`、`eyes`、`armLeft`、`armRight` 的原稿转轴，`options.anchors` 按锚点名给出 `[x,y,group]`。

正面原画的手臂是整臂绕肩的层，呼吸由轻微位移表现。小幅点头和摆臂先过肩颈、袖口和握点检查。侧脸、屈肘、手指、坐姿、口型和明显前后转身用定稿的分层衍生姿势或局部特写。整体始终等比，套件原版的 `sx`、`sy` 在这里会被忽略。小满头部控制在约 ±2°，阿哲的面罩随头，诺克斯的义眼保持常亮，渡鸦和 MERCY 可用视窗或扫描线表现状态。

## 构建和抽帧

从技能目录运行。`film.js` 用普通浏览器脚本写，可设 `window.crimsonTitle`。播放、拖时间轴、跳镜和 30 fps 采集使用同一时间源。

```sh
node scripts/build.mjs --kit --story examples/ep00/film.js --out ep00.html --overwrite
node scripts/check.mjs --html ep00.html --out qa
node scripts/render.mjs --html ep00.html --out frames --times 0.5,6.4,15,24.5
node scripts/render.mjs --html ep00.html --out ep00.mp4 --overwrite
```

[门禁扫描样例](../examples/animation/film.js)用同一个扫描器屏幕锚点驱动随臂发光和场景中的扩散环。`setup` 建完图层后，`render` 每次根据输入时间设置它用到的属性，临时效果同时给进入前与结束后的状态。用 `window.__seek(seconds)` 来回跳转核对，`window.__dur` 给总时长，`window.__size` 给采集像素尺寸。

查人物体态、接点、字幕遮挡、推拉露边和切点。按发布平台的界面覆盖范围检查关键画面。交付可双击的离线 HTML，视频按当前项目的定稿流程采集。
