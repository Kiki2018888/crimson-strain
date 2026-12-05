# 更新记录

## 2.1.0 · 动作拆解

- 新增[动作拆解规范](references/action-breakdown.md)与带标注的[反例图](references/anti-examples/reach-rubber-arm.png)（v1 下 Codex 画的「伸手 → 碰到把手 → 落锁」）。
- 套件新增 `standFor`（算站位）、`reachArm`（算手臂角度）、`lookAt`（看向目标）、`touch`（登记接触）、`handInsert`（手部特写，四种手型，`of` 自动从原画取袖子、轮廓光、肤色）、`sleeveOf`。
- `check.mjs`：逐帧量接触距离；手臂整条转超过 40° 报错；`--script` 对照分镜里的 `contact` 与 film.js 的 `touch()` 登记数。
- `build.mjs`：`--assets` 里出现 400×800 角色 SVG 时提醒「不要为动作另画姿势图」。
- 分镜词表新增 `walk_to`、`reach`、`hand_insert` / `grip` / `turn` / `press` 和 `contact` 字段。新增示例 `examples/reach-lock/`。

## 2.0.0 · 为 Codex 优化

- **补上标准答案**：新增参考样片 `examples/ep00/`（script.yaml、film.js、final.mp4、reference-sheet.png）。两份规范原先指向的 `examples/ep01`、`engine/`、`manifest.json`、`build.py`、`frames.py`、`render.py`、`sound.py` 都不存在，现在全部改为指向真实文件和命令。
- **统一引擎**：视频一律用动画套件。套件新增横屏 1920×1080（`build.mjs --aspect 16x9`）、横屏站位表与安全区、横屏示例 `examples/landscape/`。通用镜头工具降为静帧 / 设定图专用。
- **招牌组件做成函数**：心电线 `ecgLine`、传播网络 `networkSpread`、计数 `counter`、HUD `hudText` / `hudCorners`、人物档案卡 `dossier`、警告 / 希望标题卡 `alertTitle`、片名卡 `titleCard`、扫描光 `scanBeam`、警示灯 `alarmBeam`、病毒放大转场 `virionZoom`、跟随角色的拖尾粒子 `trail`。
- **背景配方做成函数**：`bgLab` + `bench`、`bgOffice`、`bgStreet`（带视差层）、`bgData`、`bgBlueRoom`、`bgSplit`。
- **声音**：film.js 里用 `bed()` / `sfx()` 登记，`render.mjs` 用零依赖合成器（`scripts/lib/audio.mjs`，22 种音效）生成并混入 MP4。
- **自动质检** `scripts/check.mjs`：场景时长、字幕行数 / 字数 / 时长 / 间隔、每场有无声音、镜头是否推动、角色是否静止、4 秒无变化、脸落在字幕区 / 平台遮挡区、字幕或卡片挡脸、青色过多、红蓝阵营混用；输出 report.md 与每场三帧联系表。
- **SKILL.md 重写**：缺省决定表、五步关卡、选角规则（默认原画选角，新角色只能从原画衍生）、绝对不要清单。新增[跑偏清单](references/anti-drift.md)。
- 修正：组件预览页未加载色板样式导致无样式；`render.mjs` 自动寻找 Playwright 并按页面画幅设置窗口；`squeeze` / `sx` / `sy` 在套件中不可用的说明。

## 1.0.0

- 首个版本。
