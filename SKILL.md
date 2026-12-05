---
name: crimson-strain
description: 用「CRIMSON STRAIN 赤疫」红黑冷切面或「蔚蓝联盟 AZURE」蓝白圆角美术，把剧情或科普选题做成带音效的竖屏 / 横屏动画短片（离线 HTML + MP4），也做分镜脚本、角色设定图和静帧。用户点名赤疫、蔚蓝联盟、生物危机红黑风格，或要求按这套设定做动画、短视频、分镜时使用。
metadata:
  version: "2.1.0"
---

# 赤疫动画短片

这套风格的成片长什么样，看 [examples/ep00/reference-sheet.png](examples/ep00/reference-sheet.png)，有条件就播放 [examples/ep00/final.mp4](examples/ep00/final.mp4)。**你的成片要和它是同一种东西**：黑底、红色轮廓光的分层角色在每一帧都在呼吸眨眼；每场都有推镜；心电线、档案卡、警告标题卡、粒子、闪光、警报框、字幕和音效一起推进剧情。做出来像幻灯片、像海报、像静态插画，就是跑偏了。

## 没说清楚时一律这样定

用户没提的事不要自己发挥，按这张表：

| 事项 | 默认 |
| --- | --- |
| 交付 | `film.html`（可双击播放）+ `final.mp4`（带音效）+ `script.yaml` + `film.js` |
| 画幅 | 竖屏 1080×1920。用户说横屏、B 站、YouTube、16:9 时才用横屏：构建加 `--aspect 16x9`，站位查《01》4.2 横屏表，照 [examples/landscape/film.js](examples/landscape/film.js) 排人物和卡片 |
| 时长 | 用户没给就做 45 秒；科普 60–90 秒 |
| 结构 | 《01》2.1 剧情模板或 2.2 科普模板，5–8 场，每场 5–11 秒；最后一场是片名卡或章节卡 |
| 引擎 | **永远用动画套件**（`--kit`，`addScene`）。不要用 `crimsonFilm` / `Crimson.actor` 通用镜头工具做视频 |
| 角色 | **从 26 个原画角色里选角**，按剧情改名字和身份，造型不改（见下文「选角」） |
| 色调 | 红黑为主（palette red / neutral），只在剧情转折时切一次蓝（sky_wipe） |
| 字幕 | 中文，台词就是字幕，全片 5–8 句 |
| 声音 | 必须有。每场一个氛围底 `bed()`，每个可见动作一个 `sfx()` |
| 帧率 | 30 fps，H.264 + AAC |

## 五步，每步交出文件

在技能根目录运行命令。新片子放 `episodes/<英文短名>/`。

**1 · 写分镜 → `script.yaml`**
完整读[《01-分镜脚本书写规范》](references/01-分镜脚本书写规范.md)和范例 [examples/ep00/script.yaml](examples/ep00/script.yaml)，照同样的字段写。每场必须有 `purpose`、`camera`、至少 3 个 `beats`（含一个反应）、`sound`。只能用 01 第 3、5 节词表里的动作、特效、音效和 `animation.json` 里的 id；需要词表外的东西写进 `requests`，不要硬做。**有伸手、抓、按、拧、递交时，先读[动作拆解规范](references/action-breakdown.md)**：每个接触 beat 写 `contact`，手指动作放进手部特写场景。

**2 · 写动画 → `film.js`**
完整读[《02-动画实现规范》](references/02-动画实现规范.md)，**复制 [examples/ep00/film.js](examples/ep00/film.js) 的结构改写**：一个 `addScene` 对应一场，setup 只建元素，render 只按 `t` 改属性；每帧对每个可见角色调用 `pose(c, { ...idle(t, seed), ... })`；每场 `setCam` 至少慢推 1.0→1.04；背景用 `bgLab` / `bgOffice` / `bgStreet` / `bgData` / `bgBlueRoom` / `bgSplit`；特效、档案卡、标题卡、心电线、计数器用套件函数（02 第 4.4 节），不要自己重画；声音用 `bed()` / `sfx()` 登记；接触用 `standFor` 算站位、`lookAt` 先看、`touch()` 登记，手指动作用 `handInsert()` 特写（照 [examples/reach-lock/film.js](examples/reach-lock/film.js)）。

**3 · 构建并质检**

```sh
node scripts/build.mjs --kit --story episodes/<名>/film.js --out episodes/<名>/film.html --overwrite
node scripts/check.mjs --html episodes/<名>/film.html --script episodes/<名>/script.yaml --out episodes/<名>/qa
```

读 `qa/report.md`，**打开 `qa/sheet.png` 和 `examples/ep00/reference-sheet.png` 并排看**：每格能说出谁在做什么吗？红色轮廓光、黑底、焦点红是否和参考一致？「错误」全部改完，「提醒」逐条判断，再构建、再检查，直到没有错误。

**4 · 对照反例清单**
逐条过一遍[跑偏清单](references/anti-drift.md)。这是审美差的 agent 最常犯的错。

**5 · 渲染**

```sh
node scripts/render.mjs --html episodes/<名>/film.html --out episodes/<名>/final.mp4 --overwrite
```

自动合成音效、校验 H.264 / yuv420p / 帧数。终端出现「已混入 N 个音效」才算完成；出现「输出为静音视频」说明忘了登记声音，回第 2 步。环境要 Node.js、Chrome 或 Edge、Playwright（`npm i -g playwright`，或用 `--playwright` 指路径）、FFmpeg。

## 选角

- 原创剧情**默认把原画角色当演员**：按年龄、体型、职业挑最接近的一位，在字幕说话人、档案卡里换成剧情里的名字和身份。造型、配色、比例一律不改。名单和表演要点见《01》3.1 和 [素材目录](references/library.md)；蔚蓝阵营见 [蔚蓝联盟](references/azure-faction.md)。
- 用户点名原角色、或要续写 NOX / 蔚蓝联盟世界观时，按原设定用。
- **只有**用户明确要求新角色，或 26 人里确实没有年龄和体型相近的人时，才新画人物。新画必须从最接近的原画 SVG 复制后改（发型、配色、配件、衣长），保留 `head / eyes / torso / arm-left / arm-right / legs` 分组和 400×800 画布、脚底 (200,760)，不从零画；按 [人物定稿](references/art-direction.md#原创人物定稿) 与原画同尺并排核对通过后才进镜头，并在交付时说明。
- 角色都是正面站姿的分层矢量：不能转身、侧脸、弯肘、动手指、张嘴、坐下、真正接触。需要这些就用切镜、遮挡、道具绕过去（《01》第 3 节）。

## 其它任务

- **只要分镜**：交第 1 步的 `script.yaml` + 3–5 行剧情简介。
- **角色设定图、海报、静帧、分镜板**（不是视频）：可以用[通用镜头工具](references/production.md)和[绘制规范](references/art-direction.md)；美术规则见[绘制规范](references/art-direction.md)和[主美术设定册](assets/library/crimson-strain-style-guide.html)。
- **医学科普**：《01》2.2 模板 + [医学科普物设](references/science-props.md)；事实写进 `facts` 并注明来源，交给人核对。

## 绝对不要

- 不要用通用镜头工具（`window.crimsonFilm`）做视频；它没有待机、推镜、特效和声音。
- 不要从零手画角色；不要画侧面、背面、弯肘。
- **不要为动作另画姿势图**（伸手、抓握、转头各画一张 SVG）：手臂会变长、从腰里长出来、留下旧袖子线。看 [反例图](references/anti-examples/reach-rubber-arm.png)。
- 不要让人站在原地把手臂转很大角度去够东西：走过去，手臂外转不超过 40°。
- 不要手画手部特写：用 `handInsert({ of: 角色 })`，袖子颜色自动和广角一致。
- 不要渐变、模糊、纹理噪点、投影阴影、纯白（用 bone `#ece6dc`）；只用 `C` 里的颜色。
- 不要画血、伤口、尸体、真实红十字和生物危害标志；感染用发光脉络、孢子、红色节点。
- 不要让青色 serum 到处出现：只给解药、免疫、希望，每场最多一处。
- 检查报告还有「错误」时不要渲染交付。
