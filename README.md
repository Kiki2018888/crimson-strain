# CRIMSON STRAIN 赤疫

用于角色设计、分镜与离线动画的 Codex 技能。赤疫采用红黑冷切面与硬边阴影，蔚蓝联盟采用蓝白圆角与蓝色轮廓光。可调用分层 SVG，也可以按角色定稿绘制新人物、布景和道具。

技能包提供两套制作规范、角色与道具目录、医学科普物设，以及支持分层表演、道具锚点和确定性逐帧定位的动画工具。

## 安装

在 Codex 中发送「安装 `https://github.com/Kiki2018888/crimson-strain` 中的 `crimson-strain` 技能」，安装后用 `$crimson-strain` 调用。[技能入口](SKILL.md)

## 构建离线示例

使用 Node.js，在仓库根目录运行以下命令。双击生成的 HTML 可以播放、拖动时间轴或跳转到指定镜头。

```sh
node scripts/build.mjs --kit --story examples/animation/film.js --out out/scanner.html
node scripts/build.mjs --story examples/last-train/story.js --assets examples/last-train/art --out out/last-train.html
```

《门禁扫描》是竖屏样例，演示扫描光和扩散环如何跟随道具锚点。《末班车的灯》的源码示例支持横屏和竖屏，演示原画与新绘角色如何同场。

逐帧截图使用 Playwright 与 Chrome 或 Chromium。导出定稿 MP4 时还需 FFmpeg 和 ffprobe。[动画套件](references/animation-kit.md) · [构建与导出](references/production.md)

## 美术参考

[素材目录](references/library.md) · [绘制规范](references/art-direction.md) · [蔚蓝联盟](references/azure-faction.md) · [医学科普物设](references/science-props.md)

角色原画、世界观和视觉标识来自随包的赤疫美术资料，相关权利归各自权利人。
