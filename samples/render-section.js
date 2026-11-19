/**
 * 单栏目渲染器：左屏（真实点击 + 平滑滚动）+ 右屏（代码滚动）→ 拼接成片
 *
 * 与上一版的区别：
 *   · 按「栏目」独立出片（route / map / tl / profile），各自 16–18 秒
 *   · 帧率提到 24fps（不再靠 12fps 后插帧），滚动与点击更顺
 *   · 滚动改成「每帧缓动插值」而不是瞬间跳——这才看得出网页在滚
 *   · 点击保留金色脉冲圆环，并在按下/抬起之间留 3 帧，按钮的 :active 能被看到
 *
 * 用法：node samples/render-section.js <route|map|tl|profile> [fps]
 * 输出：video-src/out/<section>/{left,right,combined}/*.jpg  以及 视频/section-<name>.mp4
 */
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const FF = 'C:/Program Files/EVCapture/ffmpeg.exe'
const { spawn, execFileSync } = require('child_process')
const { writeFileSync, mkdirSync, existsSync, rmSync } = require('fs')
const path = require('path')

const SECTION = process.argv[2] || 'route'
const FPS = Number(process.argv[3] || 24)

const ROOT = path.join(__dirname, '..')
const OUT_ROOT = path.join(ROOT, 'video-src', 'out', SECTION)
const LEFT = path.join(OUT_ROOT, 'left')
const RIGHT = path.join(OUT_ROOT, 'right')
const COMB = path.join(OUT_ROOT, 'combined')
const VIDEO_DIR = path.join(ROOT, '视频')
for (const d of [LEFT, RIGHT, COMB, VIDEO_DIR]) if (!existsSync(d)) mkdirSync(d, { recursive: true })

const BASE = 'http://192.168.199.251:8088'
const sleep = ms => new Promise(r => setTimeout(r, ms))

// ============================================================
// 四个栏目的脚本
// ============================================================
const SECTIONS = {
  // ---------- 1. 路线 ----------
  route: {
    name: '路线',
    dur: 18,
    start: BASE + '/?v=S1#/',
    actions: [
      { t: 1.2, type: 'scrollTo', y: 620 },
      { t: 3.0, type: 'scrollTo', y: 1180 },
      { t: 4.4, type: 'scrollTo', y: 520 },
      { t: 5.6, type: 'clickSel', sel: '[data-code="ruijin"]' },
      { t: 8.2, type: 'clickSel', sel: '.unlock-skip' },
      { t: 9.2, type: 'scrollTo', y: 1500 },
      { t: 10.8, type: 'clickSel', sel: '#read-check' },
      { t: 11.9, type: 'clickSel', sel: '#btn-checkin' },
      { t: 13.4, type: 'scrollTo', y: 2600 },
      { t: 15.2, type: 'clickSel', sel: '#go-quiz' },
    ],
    code: [
      { key: 'p1a', file: 'server/game.js', tag: '服务端判分 · 答案永不下发', from: 0, to: 9.5, speed: 4.6 },
      { key: 'p1b', file: 'js/views/home.js', tag: '首页 · 11 节点与进度', from: 9.5, to: 18, speed: 4.4 },
    ],
  },
  // ---------- 2. 地图 ----------
  map: {
    name: '地图',
    dur: 16,
    start: BASE + '/?v=S2#/map',
    actions: [
      { t: 1.5, type: 'scrollTo', y: 260 },
      { t: 3.2, type: 'scrollTo', y: 0 },
      { t: 4.6, type: 'clickSel', sel: '.map-mode-btn:nth-child(2)' },   // 3D
      { t: 8.0, type: 'scrollTo', y: 300 },
      { t: 10.0, type: 'scrollTo', y: 0 },
      { t: 12.0, type: 'clickSel', sel: '.map-mode-btn:nth-child(1)' },   // 回 2D
    ],
    code: [
      { key: 'p2a', file: 'js/map3d.js', tag: '3D 地形沙盘 · three.js', from: 0, to: 8, speed: 5.2 },
      { key: 'p2b', file: 'js/views/map.js', tag: '地图页 · 2D/3D 双视角', from: 8, to: 16, speed: 5.0 },
    ],
  },
  // ---------- 3. 青春经管 ----------
  tl: {
    name: '青春经管',
    dur: 18,
    start: BASE + '/competition-timeline/?v=S3',
    actions: [
      { t: 1.4, type: 'scrollTo', y: 700 },
      { t: 3.4, type: 'scrollTo', y: 1400 },
      { t: 5.0, type: 'clickSel', sel: 'a[href*="series-1"]' },
      { t: 8.0, type: 'scrollTo', y: 600 },
      { t: 10.5, type: 'scrollTo', y: 1600 },
      { t: 13.0, type: 'scrollTo', y: 2600 },
      { t: 15.5, type: 'scrollTo', y: 3400 },
    ],
    code: [
      { key: 'p3a', file: 'competition-timeline/server/server.js', tag: '专题站留言服务', from: 0, to: 9, speed: 5.0 },
      { key: 'p3b', file: 'competition-timeline/js/comments.js', tag: '留言 · 按篇隔离', from: 9, to: 18, speed: 4.6 },
    ],
  },
  // ---------- 4. 我的 ----------
  profile: {
    name: '我的',
    dur: 16,
    start: BASE + '/?v=S4#/profile',
    actions: [
      { t: 1.4, type: 'scrollTo', y: 340 },
      { t: 3.4, type: 'scrollTo', y: 760 },
      { t: 5.4, type: 'scrollTo', y: 0 },
      { t: 7.0, type: 'scrollTo', y: 420 },
      { t: 9.4, type: 'scrollTo', y: 1000 },
      { t: 11.6, type: 'scrollTo', y: 1600 },
      { t: 13.4, type: 'scrollTo', y: 0 },
    ],
    code: [
      { key: 'p4a', file: 'js/views/profile.js', tag: '我的 · 打卡与成绩', from: 0, to: 7.5, speed: 5.2 },
      { key: 'p4b', file: 'js/api.js', tag: '游客模式判定', from: 7.5, to: 12, speed: 6.2 },
      { key: 'p4c', file: 'scripts/test-web.js', tag: '63 项行为契约', from: 12, to: 16, speed: 6.6 },
    ],
  },
}

const CFG = SECTIONS[SECTION]
if (!CFG) { console.log('未知栏目: ' + SECTION); process.exit(1) }

const TOTAL = Math.round(CFG.dur * FPS)

// ============================================================
// 工具
// ============================================================
const RING_CSS = `
  .__ring{position:fixed;z-index:99999;pointer-events:none;width:72px;height:72px;margin:-36px 0 0 -36px;
    border-radius:50%;border:3px solid rgba(232,200,106,.95);
    background:radial-gradient(circle,rgba(232,200,106,.42),transparent 62%);
    box-shadow:0 0 26px rgba(232,200,106,.75);animation:__ping .6s ease-out forwards}
  @keyframes __ping{0%{transform:scale(.3);opacity:1}70%{opacity:.85}100%{transform:scale(1.35);opacity:0}}
  /* 让按钮按下态更明显 */
  .__pressed{transform:scale(.965)!important;filter:brightness(.92)!important;transition:transform .08s,filter .08s}
`

async function openBrowser() {
  const PORT = 9333 + Math.floor(Math.random() * 400)
  const edge = spawn(EDGE, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + require('os').tmpdir() + '/sec-' + process.pid + '-' + Date.now(),
    'about:blank',
  ], { stdio: 'ignore' })

  let targets = null
  for (let i = 0; i < 60; i++) {
    await sleep(300)
    try {
      targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()
      if (targets.length) break
    } catch { /* 等 */ }
  }
  if (!targets || !targets.length) throw new Error('CDP 连接失败')
  const page = targets.find(t => t.type === 'page') || targets[0]
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  ws.onmessage = e => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result || {}); pending.delete(m.id) }
  }
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
  const send = (method, params) => new Promise(res => {
    const mid = ++id
    pending.set(mid, res)
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }))
  })
  return { edge, send, evalJs: expr => send('Runtime.evaluate', { expression: expr, returnByValue: true }) }
}

// ============================================================
// 左屏：网站
// ============================================================
async function renderLeft() {
  const { edge, send, evalJs } = await openBrowser()
  try {
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', {
      width: 960, height: 1080, deviceScaleFactor: 2, mobile: false,
    })
    await send('Page.navigate', { url: CFG.start })
    await sleep(3600)

    // 注入：脉冲环 + 平滑滚动目标
    const inject = () => evalJs(`
      (function(){
        if (!document.getElementById('__rc')) {
          const st = document.createElement('style'); st.id = '__rc'; st.textContent = ${JSON.stringify(RING_CSS)};
          document.head.appendChild(st);
        }
        window.__ring = function(x, y) {
          const d = document.createElement('div'); d.className = '__ring';
          d.style.left = x + 'px'; d.style.top = y + 'px';
          document.body.appendChild(d); setTimeout(() => d.remove(), 800);
        };
        window.__scrollTarget = window.scrollY;
        return 'ok';
      })()
    `)
    await inject()

    const mouseAt = async (x, y) => {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' })
      await sleep(40)
    }
    const mouseDown = (x, y) => send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
    const mouseUp = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })

    const centerOf = async sel => {
      const r = await evalJs(`
        (function(){
          const e = document.querySelector(${JSON.stringify(sel)});
          if (!e) return '';
          const b = e.getBoundingClientRect();
          return JSON.stringify({ x: Math.round(b.x + b.width/2), y: Math.round(b.y + b.height/2) });
        })()
      `)
      const v = r && r.result ? r.result.value : ''
      return v ? JSON.parse(v) : null
    }

    // 动作执行器（点击分按下/抬起两步，让 :active 有帧可看）
    let pendingUp = null
    const runAction = async a => {
      if (pendingUp) { await pendingUp(); pendingUp = null }
      if (a.type === 'scrollTo') {
        await evalJs(`window.__scrollTarget = ${a.y}`)
        return
      }
      if (a.type === 'clickSel') {
        const c = await centerOf(a.sel)
        if (!c) { console.log('    ! 未找到 ' + a.sel); return }
        await evalJs(`window.__ring && window.__ring(${c.x}, ${c.y})`)
        await mouseAt(c.x, c.y)
        await mouseDown(c.x, c.y)
        pendingUp = async () => { await mouseUp(c.x, c.y) }
        return
      }
      if (a.type === 'clickAt') {
        await evalJs(`window.__ring && window.__ring(${a.x}, ${a.y})`)
        await mouseAt(a.x, a.y)
        await mouseDown(a.x, a.y)
        pendingUp = async () => { await mouseUp(a.x, a.y) }
        return
      }
    }

    const t0 = Date.now()
    let ai = 0
    for (let f = 0; f < TOTAL; f++) {
      const t = f / FPS

      // 到点执行动作
      while (ai < CFG.actions.length && CFG.actions[ai].t <= t) {
        await runAction(CFG.actions[ai])
        ai++
      }
      // 按下后 3 帧再抬起，按钮的按压态能被看到
      if (pendingUp && ai < CFG.actions.length) {
        const nextT = CFG.actions[ai].t
        if (t >= nextT - 3 / FPS) { await pendingUp(); pendingUp = null }
      }

      // 平滑滚动：每帧向目标插值（系数 0.22，约 0.4 秒到位）
      await evalJs(`
        (function(){
          const cur = window.scrollY;
          const tgt = window.__scrollTarget == null ? cur : window.__scrollTarget;
          const d = tgt - cur;
          if (Math.abs(d) > 0.6) window.scrollTo(0, cur + d * 0.22);
          else if (d !== 0) window.scrollTo(0, tgt);
          return 1;
        })()
      `)

      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 93 })
      writeFileSync(path.join(LEFT, 'L' + String(f).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'))
      if (f % 96 === 0) console.log(`   左 ${f}/${TOTAL}  t=${t.toFixed(1)}s  ${((Date.now() - t0) / 1000).toFixed(0)}s`)
    }
    console.log('   左屏完成')
  } finally { try { edge.kill() } catch { } }
}

// ============================================================
// 右屏：代码
// ============================================================
async function renderRight() {
  const { edge, send, evalJs } = await openBrowser()
  try {
    const panel = path.join(ROOT, 'video-src', 'code-panel.html')
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', {
      width: 960, height: 1080, deviceScaleFactor: 2, mobile: false,
    })
    await send('Page.navigate', { url: 'file:///' + panel.replace(/\\/g, '/') })
    await sleep(2600)
    // 覆盖时间轴：把当前栏目的 code 段落塞进去
    await send('Runtime.evaluate', {
      expression: `window.__SECTIONS__ = ${JSON.stringify(CFG.code)}; window.__DUR__ = ${CFG.dur};`,
      returnByValue: true,
    })
    const t0 = Date.now()
    for (let f = 0; f < TOTAL; f++) {
      const t = f / FPS
      await evalJs(`window.__RENDER_OVERRIDE__(${t.toFixed(4)})`)
      await sleep(18)
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 93 })
      writeFileSync(path.join(RIGHT, 'R' + String(f).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'))
      if (f % 192 === 0) console.log(`   右 ${f}/${TOTAL}  ${((Date.now() - t0) / 1000).toFixed(0)}s`)
    }
    console.log('   右屏完成')
  } finally { try { edge.kill() } catch { } }
}

// ============================================================
// 主流程
// ============================================================
;(async () => {
  console.log(`=== 栏目「${CFG.name}」 ${CFG.dur}s @ ${FPS}fps（${TOTAL} 帧） ===`)
  for (const d of [LEFT, RIGHT, COMB]) {
    if (existsSync(d)) rmSync(d, { recursive: true, force: true })
    mkdirSync(d, { recursive: true })
  }

  await renderLeft()
  await renderRight()

  // 拼接（交给 python：PIL 更快且能画分隔线）
  console.log('   拼接中…')
  execFileSync('C:/Users/韩贝台木公/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe',
    [path.join(__dirname, 'combine-section.py'), SECTION], { stdio: 'inherit' })

  // 合成视频
  const mp4 = path.join(VIDEO_DIR, `栏目-${CFG.name}.mp4`)
  if (existsSync(mp4)) rmSync(mp4, { force: true })
  console.log('   合成视频…')
  execFileSync(FF, [
    '-y', '-framerate', String(FPS),
    '-i', path.join(COMB, 'C%05d.jpg'),
    '-vf', 'format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-movflags', '+faststart',
    mp4,
  ], { stdio: 'inherit' })

  console.log('   完成: ' + mp4)
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
