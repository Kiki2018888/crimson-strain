# CRIMSON STRAIN 赤疫

把剧情或科普选题做成红黑冷切面风格的动画短片（带音效的竖屏 / 横屏 MP4）的技能，为 Codex 这类执行力强、审美判断弱的 agent 写成：所有没说清的事都有默认值，所有关键检查都能自动跑。

![参考样片《零号样本》逐场联系表](examples/ep00/reference-sheet.png)

**动作拆解示例**：[《落锁》](examples/reach-lock/)——伸手、碰到把手、特写里拧把手的正确做法，对照[反例图](references/anti-examples/reach-rubber-arm.png)。

**参考样片**：[《零号样本》](examples/ep00/)——[分镜 script.yaml](examples/ep00/script.yaml) · [动画 film.js](examples/ep00/film.js) · [成片 final.mp4](examples/ep00/final.mp4)。新片子要和它是同一种东西。

## 安装

在 Codex 中发送「安装 `https://github.com/Kiki2018888/crimson-strain` 中的 `crimson-strain` 技能」，安装后用 `$crimson-strain` 调用。[技能入口](SKILL.md)

需要 Node.js、Chrome 或 Edge、Playwright（`npm i -g playwright`）、FFmpeg。

## 三条命令

```sh
node scripts/build.mjs --kit --story examples/ep00/film.js --out out/ep00.html --overwrite   # 横屏加 --aspect 16x9
node scripts/check.mjs --html out/ep00.html --out out/qa                                    # 质检报告 + 联系表
node scripts/render.mjs --html out/ep00.html --out out/ep00.mp4 --overwrite                 # 渲染 + 合成音效
```

## 文档

[分镜规范](references/01-分镜脚本书写规范.md) · [动画规范](references/02-动画实现规范.md) · [跑偏清单](references/anti-drift.md) · [动作拆解](references/action-breakdown.md) · [动画套件](references/animation-kit.md) · [素材目录](references/library.md) · [绘制规范](references/art-direction.md) · [蔚蓝联盟](references/azure-faction.md) · [医学科普物设](references/science-props.md) · [更新记录](CHANGELOG.md)

角色原画、世界观和视觉标识来自随包的赤疫美术资料，相关权利归各自权利人。
