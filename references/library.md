# 赤疫资源目录

[主美术设定册](../assets/library/crimson-strain-style-guide.html) · [市民设定册](../assets/library/crimson-strain-civilians.html) · [蔚蓝联盟设定册](../assets/library/crimson-strain-azure-faction.html) · [医学科普物设册](../assets/library/crimson-strain-science-props.html) · [颜色与字号](../assets/library/tokens.json) · [角色与动作原稿](../assets/library/01-characters.md) · [动效原稿](../assets/library/02-animation.md)

角色表可用于原创人物的同尺造型对照，也可在用户要求复用时按编号取原画。编号可直接交给镜头工具的 `actor()` / `art()`。同一人已有定稿时，以原 SVG 造型为依据。主角色与母题是原文件副本。市民、蔚蓝素材和医学物设从设定卡中提取内嵌 SVG，保留原矢量路径、颜色、比例和分组。设定册与组件预览随包提供。

[动画套件素材表](../assets/library/animation.json)把 `char.chenmo`、`prop.monitor.blue` 等 77 个编号映射到这一套原画，含角色参考身高和手部、面罩、持物等图层锚点。按[动画套件](animation-kit.md)读锚点并定位当前帧的接触位置。

## 角色

| 素材名 | 角色 | 识别点 |
| --- | --- | --- |
| `boss` | 维克多·诺克斯 | 宽肩黑大衣、银背头、红领带、常亮义眼 |
| `scientist` | 林澈 | 白大褂、圆框眼镜、红色样本管与平板 |
| `doctor` | 周野 | 刷手服、面屏、心电徽章、青色注射器 |
| `kid` | 小满 | 红兜帽、缺耳兔子、青色腕带 |
| `hazmat` | 渡鸦 RAVEN-07 | 方块防化服、鸟嘴面具、红视窗 |
| `infected` | 零号病人 | 弓背卫衣、红眼、脉络与孢子 |
| `ai` | MERCY 慈悲 | 红色全息半身像、骨白眼和扫描线 |
| `civ-01` | 朵朵 | 双丸子头、红书包 |
| `civ-02` | 豆豆 | 红棒球帽、掌机 |
| `civ-03` | 林小雨 | 高马尾、骨白卫衣、红耳机与手机 |
| `civ-04` | 陈默 | 碎发、黑口罩、红臂章 |
| `civ-05` | 苏晴 | 黑长直、西装、红工牌与咖啡杯 |
| `civ-06` | 王磊 | 寸头、红骑手外套与头盔 |
| `civ-07` | 刘芳 | 短卷发、红围巾与购物袋 |
| `civ-08` | 张建国 | 地中海、方眼镜、红保温杯 |
| `civ-09` | 周桂兰 | 银发髻、暗红马甲、拐杖 |
| `civ-10` | 李守成 | 红鸭舌帽、白眉白胡、左手拐杖 |

角色原画在 `assets/library/Characters/` 和 `assets/library/Civilians/`，标准画布 400×800，脚底约 y=760。建议先查看实际组名。小满是 `arms` 和 `plush`，MERCY 没有四肢组并有 `scanlines`，零号病人有 `spores`，部分市民的 `hair`、`face`、`eyes` 与 `head` 同级。点头时同级颈脸组按实际遮挡联动。老板原画的义眼和左眼在同组，做眨眼时另拆左眼，保留义眼亮度。

## 蔚蓝联盟

`az-01`–`az-09` 是蔚蓝角色，`az-prop-01`–`az-prop-08` 是蔚蓝道具。姓名、识别点、配色和同框规则见[蔚蓝联盟素材索引](azure-faction.md)。

## 医学科普物设

`sci-01`–`sci-19` 对应 19 件物设。调用时加 `-red` 或 `-blue`，例如 `Crimson.art('sci-07-blue', {x:500, y:260, scale:1})`。完整编号与换版规则见[医学科普物设](science-props.md)。

## 母题与版式

| 素材名或组件 | 用法 |
| --- | --- |
| `strain-sigil` | 赤疫六边徽记，世界观内标识 |
| `virion` | 12 刺突粒子，虚构生物题材的符号、慢转或放大 |
| `hazard-tape` | 45° 红黑斜纹，用作画内警戒、窄条或 0.4 秒转场 |
| `hex-tile` | 低对比循环底纹，网格留在次要平面 |
| `ecg-line` | 点亮一段线来表现体征或联系状态 |
| [档案卡](../assets/library/components/DossierCard/preview.html) | 准备头像、名字、资料和状态。画内身份难从动作说明时使用 |
| [警告标题](../assets/library/components/AlertTitle/preview.html) | 深红危机或青色希望。只保留当前故事需要显示的标题与读数 |
| [人物阵容](../assets/library/components/CharacterLineup/preview.html) | 同地平线检查身高、剪影和肤色 |
| [动效样张](../assets/library/components/MotionKit/preview.html) | 眨眼、呼吸、脉动、扫描、故障与心电 |
| [封面构图](../assets/library/components/Cover/preview.html) | 大标题、一位人物、角落警戒带，重排适配目标画幅 |

片中的组件可以复用预览版式，替换文字、取用轮廓和对应母题，把样张的实时动画换成绝对时间。片源工程将素材复用关系写进分镜或资产表。
