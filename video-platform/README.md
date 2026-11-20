# 长征网站演示视频生产平台

把"手工做视频"变成"写一份场景脚本，一条命令出片"。

参考片形态：手机竖屏 9:16、真实滚动、真实点击、12 秒左右 —— 这个平台就是为批量产出这类视频做的。

---

## 一、平台能做什么

| 能力 | 说明 |
|---|---|
| **真录屏** | Playwright 直接录浏览器的真实渲染，不是逐帧截图拼接 |
| **真交互** | 滚动分步缓动（像手指上滑）、点击有按下停留（`:active` 有帧）、点击位置弹金色脉冲环 |
| **声明式场景** | 一份 JSON 描述"打开哪、滚到哪、点哪个、等多久"，不用写代码 |
| **一次配多规格** | 同一场景可输出竖屏 720×1280 / 横屏 1920×1080 |
| **预登录不露密码** | 场景里写 `pre.login`，引擎用 API 拿 token 写 localStorage，密码不进画面 |
| **批量出片** | `node platform/build.js scenes/*.json` |
| **出片前自检** | `--dry` 真实走一遍操作但不录屏，用来验选择器 |
| **后期内置** | ffmpeg 缩放、转码、可混音轨 |

---

## 二、快速开始

```powershell
cd C:\Users\韩贝台木公\Desktop\changzheng\video-platform

# 1. 环境自检（node / playwright / ffmpeg / chromium）
node platform\build.js --doctor

# 2. 看有哪些场景
node platform\build.js --list

# 3. 先空跑一遍，确认所有选择器都能命中（不录屏，约 25 秒）
node platform\build.js scenes\route.scene.json --dry

# 4. 正式录
node platform\build.js scenes\route.scene.json
# → output\栏目一-路线-竖屏.mp4
```

**一次出四支**：

```powershell
node platform\build.js scenes\route.scene.json scenes\map.scene.json scenes\tl.scene.json scenes\profile.scene.json
```

---

## 三、场景脚本格式

文件放在 `scenes/`，命名 `*.scene.json`。

```json
{
  "name": "栏目一-路线-竖屏",
  "outputName": "栏目一-路线-竖屏",

  "viewport": {
    "width": 540, "height": 960,
    "deviceScaleFactor": 2, "isMobile": true, "hasTouch": true
  },

  "output": { "width": 720, "height": 1280, "fps": 30, "crf": 20 },

  "start": "http://192.168.199.251:8088/?v=vp1#/",
  "settle": 3600,
  "tail": 900,

  "pre": { "clearStorage": true },

  "steps": [
    { "wait": 1400 },
    { "scrollTo": 520, "duration": 760 },
    { "tap": "[data-code=\"ruijin\"]", "after": 2100 },
    { "tap": ".unlock-skip", "after": 1000 },
    { "scrollIntoView": "#read-check" },
    { "tap": "#read-check", "after": 700 },
    { "tap": "#btn-checkin", "after": 1600 },
    { "tap": "#go-quiz", "after": 1900 },
    { "tap": ".option", "after": 1300 }
  ]
}
```

### 顶层字段

| 字段 | 作用 |
|---|---|
| `name` | 场景名（日志里显示） |
| `outputName` | 成片文件名（不含扩展名）|
| `viewport` | 视口。**竖屏用 540×960**（正好 9:16），横屏用 1280×720 或 1920×1080 |
| `output` | 成片规格。`width/height/fps/crf` |
| `start` | 起始 URL |
| `settle` | 打开后等多久再开始操作（等页面渲染完，默认 3600ms）|
| `tail` | 最后一步后多录多久（默认 900ms）|
| `pre` | 开录前准备，见下 |
| `audio` | 可选，配乐文件路径（会混进 mp4）|
| `steps` | 操作序列 |

### `pre` 字段

```json
"pre": { "clearStorage": true }
"pre": { "login": { "username": "2402240101", "password": "111111" } }
"pre": { "clearStorage": true, "login": { ... } }
```

- `clearStorage`：先清 localStorage（保证从 0/11 开始）
- `login`：**用 API 预登录，token 写进 localStorage** —— 密码不出现在任何一帧

### `steps` 支持的动作

| 动作 | 写法 | 说明 |
|---|---|---|
| 等待 | `{ "wait": 1200 }` | 毫秒 |
| 平滑滚动 | `{ "scrollTo": 520, "duration": 760 }` | 分步缓动，像手指上滑 |
| 滚到元素 | `{ "scrollIntoView": "#read-check" }` | 元素居中 |
| 点击 | `{ "tap": "选择器", "after": 800 }` | 鼠标移动 + 按下 + 停留 130ms + 抬起 |
| 点击（不弹环） | `{ "tap": "...", "ring": false }` | 关掉脉冲环 |
| 点击（找不到就跳过） | `{ "tap": "...", "optional": true }` | 不抛错 |
| 高亮引导 | `{ "highlight": ".route-tab", "ms": 900 }` | 金色描边发光 0.9 秒 |
| 执行脚本 | `{ "eval": "window.scrollTo(0,0)" }` | 逃生口 |
| 跳转 | `{ "navigate": "http://...", "after": 2600 }` | 换页面 |

`tap` 的附加选项：`holdMs`（按下停留，默认 130）、`hoverMs`（悬停，默认 80）、`after`（点完等多久）。

---

## 四、目录结构

```
video-platform/
├── package.json
├── platform/
│   └── build.js            ← 引擎（唯一需要维护的代码）
├── scenes/
│   └── route.scene.json    ← 栏目一（路线）
├── assets/                 ← 配乐、水印等静态资源
└── output/
    ├── 栏目一-路线-竖屏.mp4
    └── .tmp/               ← 中间 webm（可删）
```

---

## 五、踩过的坑（写在这里免得再踩）

### ① `recordVideo.size` 必须等于视口的 CSS 尺寸

```js
// ✗ 错：乘了 deviceScaleFactor，画面只占左上角一小块，其余全灰
recordVideo: { size: { width: vw * 2, height: vh * 2 } }

// ✓ 对：用 CSS 尺寸，清晰度靠 ffmpeg 缩放补
recordVideo: { size: { width: vw, height: vh } }
```

**现象**：视频里网站只占顶部 1/6，下面一大片灰。

### ② `--dry` 必须真实点击

只做 `count()` 检查的话，点第一个节点后弹窗不会出现，后面 `#read-check` 之类全都"命中 0"，看起来像选择器全错。

**现在 `--dry` 是"真实走一遍操作、只是不录屏"**。

### ③ 手机竖屏要看得到顶部状态栏和底部 tabBar

`isMobile: true` + `hasTouch: true` 会让网站按移动端渲染，和参考片一致。

### ④ 网站里有些交互必须**先有前置状态**

比如 `#go-quiz` 只有在"已打卡"之后才出现。所以步骤顺序不能乱：先打卡，再进答题。

---

## 六、给新场景的检查清单

1. 先手动在浏览器里走一遍，记下每一步的选择器
2. 用 `--dry` 跑，确认**没有一个「未命中」**
3. 再正式录
4. 抽 3–4 帧看：**画面是否铺满、关键操作是否拍到**
5. 成片时长 = `settle + Σ(步骤耗时) + tail`

---

### ⑤ pre.clearStorage 会和「登录成功后的 reload」打架

`pre.clearStorage` 是用 `addInitScript` 实现的——**每次文档加载都清一次**。
但主站登录成功后前端会 `location.reload()`，于是 token 刚写进 localStorage
就被下一次加载清掉，页面又变回游客态。

**症状**：视频里明明输了账号密码点了登录，回到「我的」还是游客。

**改法**：场景里不要用 `pre.clearStorage`，改成开头一次性清：

```json
{ "steps": [
    { "eval": "(function(){try{localStorage.clear()}catch(e){};return 1})()", "after": 300 },
    { "eval": "location.reload()", "after": 3200 },
    ...
  ] }
```

### ⑥ 登录成功后 hash 停在 #/login

主站登录成功后写入 token 并 reload，但 hash 仍是 `#/login`，
而该页在已登录状态下渲染成了首页内容。要进「我的」得显式切回去：

```json
{ "eval": "location.hash = '#/profile'", "after": 2600 }
```

### ⑦ 单屏页面上 scrollPercent 全是 0

「我的」「设置」在展开折叠项之前只有 960px（正好一屏），
`document.scrollHeight - innerHeight = 0`，所以 `scrollPercent` 滚不动。
**先点开折叠项让页面变长，再滚。**

## 七、常见追问

**Q：为什么 `playwright` 装在 `video-platform/` 而不是仓库根？**
A：主站刻意保持"零依赖、无构建"，视频平台是独立工具目录，有自己的 `node_modules`（已 gitignore）。

**Q：能加配音/字幕吗？**
A：`audio` 字段能混一条音轨。字幕要用 ffmpeg `drawtext` 或后续剪辑软件加，不在平台范围内。

**Q：能录别人的网站吗？**
A：能，改 `start` 即可。但选择器和等待时间要按那个站调整。

**Q：一支片多久？**
A：录制耗时 ≈ 成片时长 + 8 秒。31.8 秒的片子实测 **35 秒**出片。
