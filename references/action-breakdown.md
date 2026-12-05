# 动作拆解规范：伸手、抓、按、拧、递、开门

分镜里只要有「手碰到东西」的动作，写分镜和写动画之前都先读完本页。参考实现：[examples/reach-lock](../examples/reach-lock/)（[script.yaml](../examples/reach-lock/script.yaml) · [film.js](../examples/reach-lock/film.js)）。

## 先看反例

![反例：伸手 → 碰到把手 → 落锁](anti-examples/reach-rubber-arm.png)

这是 v1 技能下 Codex 画出来的。七个问题来自同一个根因：**每个关键帧另画一张 SVG，靠目测决定手臂长度、关节位置和人站多远。** 你没法靠目测把这些做对，所以本页把它们全部变成计算和检查。

## 铁律

1. **永远不为动作另画姿势图。** 角色只能用原画，动作只能用 `pose()` 转动原图层。手臂是整条绕肩转的刚体，长度不会变，所以不可能出现「橡皮手臂」。
2. **人走过去，手不拉长。** 够不着时移动人，或移动道具；不要转更大的角度，也不要画更长的手臂。
3. **全身镜头只做「伸到并碰到」。** 抓、握、拧、按、捏、递交这些手指动作，切到手部特写用 `handInsert()` 完成。全身角色不能弯肘、不能动手指。
4. **每一次接触都登记 `touch()`。** `check.mjs` 会逐帧量手和目标的距离，没登记就等于没检查。

## 固定顺序（照抄 examples/reach-lock/film.js）

| 步 | 做什么 | 代码 | 时间 |
| --- | --- | --- | --- |
| 1 | **定接触点**：手要碰的那个点的世界坐标，写成常量。是把手的**握点**，不是转轴；是按钮中心，不是面板中心 | `const HANDLE = [900, 690]` | — |
| 2 | **算站位**：手臂外转约 22° 时手正好落在接触点的位置 | `this.stand = standFor(c, 'left', HANDLE, { angle: 22 })`（setup 里） | — |
| 3 | 检查高度：`stand.heightGap > 12` 说明接触点太高或太低。挪道具，或者这一下直接切特写 | `if (this.stand.heightGap > 12) throw …` | — |
| 4 | **走过去**，停在 `stand.x` | `c.x = K(t, [[a, 起点], [b, this.stand.x]], lin)` + `walk()` | 走完先停 0.1–0.2 s |
| 5 | **先看**目标 | `const { ex, hr } = lookAt(c, HANDLE, look)` | 伸手前 0.2–0.35 s |
| 6 | **伸**：先往回收一点（预备），再伸出去；身体跟着微倾 | `al: reach * this.stand.deg`，`reach = K(t, [[a, 0], [a + .2, -.12], [b, 1]], out)`，`rot: -1.2 * reach` | 0.6–0.9 s |
| 7 | **登记接触**：从手到达那一刻到手离开 | `touch('场景', 到达, 离开, c, 'left', HANDLE)` | — |
| 8 | **物件响应**：比接触晚 0.1–0.2 s，配一个音效 | 灯亮、门动、屏幕变 | +0.1–0.2 s |
| 9 | **特写里做手指动作**：抓、拧、按 | `handInsert(fx, { of: 'char.zhonglao', side: 'left' })` | 2.5–3.5 s 一个特写 |
| 10 | **回到广角给结果 + 反应**：收手、点头、看向别人 | `al` 回 0，`nod` | 2–4 s |

左右手：角色正面站立，`left` 是画面左侧那只手（`hand_left`），目标在角色左边就用 `left`。角色 `flip: -1` 时左右随之镜像，函数会自己处理。

## 数字

| 项目 | 数值 |
| --- | --- |
| 手臂外转角度 | 15–30°，**上限 40°**（超过会像木偶、露出肩部接缝，`check.mjs` 报错） |
| 接触误差 | ≤ 18 世界 px（`touch` 的 tol） |
| 伸手时长 | 0.6–0.9 s；预备回收 0.15–0.2 s，幅度 12% |
| 看向目标 | 伸手前 0.2–0.35 s；`lookAt` 的 amount 0→1 |
| 物件响应 | 接触后 0.1–0.2 s |
| 身体跟随 | `rot` 向目标倾 1–2°；只动手臂、身体不动是错的 |
| 特写里手的大小 | `scale` 1.2–1.8，手掌宽约占画面 1/8 |

## 手部特写 `handInsert`

```js
const fx = fxLayer(cam);
this.hand = handInsert(fx, { of: 'char.zhonglao', side: 'left', scale: 1.5 });  // 袖子、轮廓光、肤色自动取自原画
this.bar = sv('g', {}, fx);                                                      // 被握住的东西夹在中间
this.hand.front(fx);                                                             // 弯曲的手指盖在最上面
// render：
this.hand.set({ x, y, angle, flip: true, form: t < .7 ? 'open' : 'grip' });
```

- `form`：`open` 摊开、`grip` 握住、`point` 指、`press` 按。只有这四种，不要自己画手。
- `of` 必须填广角镜头里的同一个角色。**不要手填袖子颜色**：手填最容易和广角对不上（白大褂 vs 深蓝外套）。
- 拧、拉、推：让道具绕自己的转轴转，手的位置每帧由道具上的握点算出来（见 reach-lock 的 `r2_insert`），手跟着道具走，不是道具跟着手。
- 手从哪边进画面，跟广角里人站在哪边一致：人在目标右边，手就从右边进（`flip: true`）。

## 递东西（交接）

1. 两个人分别用 `standFor` 站到交接点两侧，交接点在两人之间、略低于胸口。
2. 物件在手里时，每帧放在持有人的 `anchorWorld(c, 'hand_right')`。
3. 交接时刻两只手都 `touch` 同一点；这一帧起物件改跟接收人的锚点。
4. 放到桌上：接触帧把当前坐标交给桌面，之后物件不再跟手。

## 分镜怎么写

每个有接触的 beat 加 `contact`，写清锚点、目标和时间段：

```yaml
- {t: [3.4, 4.25], who: char.zhonglao, action: reach, params: {side: left, target: 握点}, acting: 先回收再伸出，身体微倾,
   contact: {anchor: hand_left, target: 握点, t: [4.25, 6]}}
```

手指动作写成特写场景，`who` 写 `char.xxx.hand`，动作用 `hand_insert` / `grip` / `turn` / `press`。

## 检查

```sh
node scripts/check.mjs --html film.html --script script.yaml --out qa
```

会报错的情况：手没碰到目标（差多少 px）；手臂整条转超过 40°；分镜里写了 contact 但 film.js 没有登记 `touch()`。构建时如果 `--assets` 里有 400×800 的角色 SVG，会提醒你：动作不能靠另画姿势图。
