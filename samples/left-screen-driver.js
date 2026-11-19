/**
 * 左半屏驱动：真实浏览器操作网站 + 逐帧截图（960×1080）
 *
 * 为什么要真实点击：用户要「动态点击页面的效果」，静态截图做不到。
 * 做法：
 *   · 用 Input.dispatchMouseEvent 发真实鼠标事件（会触发 :hover / :active）
 *   · 点击前先在点击位置注入一个脉冲圆环，让观众看清"点了哪里"
 *   · 需要滚动时先 scrollIntoView，再按元素当前坐标点（避免写死 y）
 *
 * 用法：node samples/left-screen-driver.js [fps] [duration] [from] [to]
 * 输出：video-src/left/L%05d.jpg
 */
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const { spawn } = require('child_process')
const { writeFileSync, mkdirSync, existsSync } = require('fs')
const path = require('path')

const FPS = Number(process.argv[2] || 12)
const DURATION = Number(process.argv[3] || 90)
const FROM = Number(process.argv[4] || 0)
const TO = Number(process.argv[5] || Math.round(DURATION * FPS))

const ROOT = path.join(__dirname, '..')
const OUT = path.join(ROOT, 'video-src', 'left')
if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true })

const PORT = 9333 + Math.floor(Math.random() * 400)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const BASE = 'http://192.168.199.251:8088'

// ---------- 动作表（秒） ----------
// type: nav / clickSel / clickAt / scrollIntoView / scrollTo / focusRingOnly
const ACTIONS = [
  // === 第一部分：路线 0–22（首页 → 节点 → 打卡 → 答题） ===
  { t: 0.2,  type: 'nav', url: BASE + '/?v=L1#/' },
  { t: 7.0,  type: 'clickSel', sel: '[data-code="ruijin"]', hint: '点开「瑞金出发」' },
  { t: 9.6,  type: 'clickSel', sel: '.unlock-skip', hint: '跳过解锁提示' },
  { t: 11.0, type: 'scrollIntoView', sel: '#read-check' },
  { t: 13.0, type: 'clickSel', sel: '#read-check', hint: '勾选「我已读完」' },
  { t: 14.6, type: 'clickSel', sel: '#btn-checkin', hint: '打卡' },
  { t: 17.2, type: 'scrollIntoView', sel: '#go-quiz' },
  { t: 18.6, type: 'clickSel', sel: '#go-quiz', hint: '挑战答题' },
  { t: 21.0, type: 'clickSel', sel: '.option', hint: '选择答案' },

  // === 第二部分：地图 22–45（2D → 3D → 回 2D） ===
  { t: 22.3, type: 'clickAt', x: 420, y: 1048, hint: '切到「地图」' },
  { t: 28.5, type: 'clickSel', sel: '.map-mode-btn:nth-child(2)', hint: '切到 3D 沙盘' },
  { t: 38.0, type: 'clickSel', sel: '.map-mode-btn:nth-child(1)', hint: '切回 2D' },

  // === 第三部分：青春经管 45–68（总览 → 文章 → 滚动阅读） ===
  { t: 45.3, type: 'clickAt', x: 540, y: 1048, hint: '切到「青春经管」' },
  { t: 50.0, type: 'scrollTo', y: 1300 },
  { t: 51.8, type: 'clickSel', sel: 'a[href*="series-1"]', hint: '打开第一篇报道' },
  { t: 56.0, type: 'scrollTo', y: 500 },
  { t: 60.5, type: 'scrollTo', y: 1500 },
  { t: 65.0, type: 'scrollTo', y: 2500 },

  // === 第四部分：我的 68–90 ===
  { t: 68.3, type: 'clickAt', x: 659, y: 1048, hint: '切到「我的」' },
  { t: 74.0, type: 'scrollTo', y: 300 },
  { t: 80.0, type: 'scrollTo', y: 800 },
  { t: 86.0, type: 'scrollTo', y: 0 },
]

const RING_CSS = `
  .__click-ring {
    position: fixed; z-index: 99999; pointer-events: none;
    width: 64px; height: 64px; margin: -32px 0 0 -32px;
    border-radius: 50%;
    border: 3px solid rgba(232,200,106,.95);
    background: radial-gradient(circle, rgba(232,200,106,.35), transparent 62%);
    box-shadow: 0 0 24px rgba(232,200,106,.7);
    animation: __ping .55s ease-out forwards;
  }
  @keyframes __ping {
    0%   { transform: scale(.35); opacity: 1; }
    100% { transform: scale(1.25); opacity: 0; }
  }
`

;(async () => {
  const edge = spawn(EDGE, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + require('os').tmpdir() + '/ls-' + process.pid,
    'about:blank',
  ], { stdio: 'ignore' })

  try {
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

    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', {
      width: 960, height: 1080, deviceScaleFactor: 2, mobile: false,
    })

    const evalJs = expr => send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false })

    // 注入点击指示器样式与工具
    const inject = async () => {
      await evalJs(`
        (function(){
          if (document.getElementById('__ring_css')) return 'ok';
          const st = document.createElement('style');
          st.id = '__ring_css';
          st.textContent = ${JSON.stringify(RING_CSS)};
          document.head.appendChild(st);
          window.__ring = function(x, y) {
            const d = document.createElement('div');
            d.className = '__click-ring';
            d.style.left = x + 'px'; d.style.top = y + 'px';
            document.body.appendChild(d);
            setTimeout(() => d.remove(), 700);
          };
          return 'injected';
        })()
      `)
    }

    const mouseClick = async (x, y) => {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' })
      await sleep(60)
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
      await sleep(90)
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
    }

    // 找元素中心坐标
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
      if (!v) return null
      try { return JSON.parse(v) } catch { return null }
    }

    const runAction = async a => {
      if (a.type === 'nav') {
        await send('Page.navigate', { url: a.url })
        await sleep(3200)
        await inject()
        return
      }
      if (a.type === 'scrollIntoView') {
        await evalJs(`
          (function(){
            const e = document.querySelector(${JSON.stringify(a.sel)});
            if (e) e.scrollIntoView({ block: 'center', behavior: 'instant' });
            return 'ok';
          })()
        `)
        await sleep(280)
        return
      }
      if (a.type === 'scrollTo') {
        await evalJs(`window.scrollTo({ top: ${a.y}, behavior: 'instant' })`)
        await sleep(220)
        return
      }
      if (a.type === 'clickAt') {
        await evalJs(`window.__ring && window.__ring(${a.x}, ${a.y})`)
        await sleep(120)
        await mouseClick(a.x, a.y)
        await sleep(900)
        return
      }
      if (a.type === 'clickSel') {
        const c = await centerOf(a.sel)
        if (!c) {
          console.log('    ! 找不到 ' + a.sel)
          return
        }
        await evalJs(`window.__ring && window.__ring(${c.x}, ${c.y})`)
        await sleep(120)
        await mouseClick(c.x, c.y)
        await sleep(900)
        return
      }
    }

    // 先跑一遍到 FROM 时刻（保持状态连续）
    for (const a of ACTIONS) {
      if (a.t > FROM / FPS) break
      await runAction(a)
    }
    await inject()

    const t0 = Date.now()
    let ai = 0
    // 跳过已执行的动作
    while (ai < ACTIONS.length && ACTIONS[ai].t <= FROM / FPS) ai++

    for (let f = FROM; f < TO; f++) {
      const t = f / FPS
      // 执行到本帧为止该做的动作
      while (ai < ACTIONS.length && ACTIONS[ai].t <= t) {
        await runAction(ACTIONS[ai])
        ai++
      }
      // 滚动位置按动作平滑过渡（对 scrollTo 做插值，避免跳变）
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })
      const file = path.join(OUT, 'L' + String(f).padStart(5, '0') + '.jpg')
      writeFileSync(file, Buffer.from(shot.data, 'base64'))
      if (f % 60 === 0 || f === TO - 1) {
        console.log(`   帧 ${f}/${TO}  t=${t.toFixed(1)}s  已用 ${((Date.now() - t0) / 1000).toFixed(1)}s`)
      }
    }
    console.log('  左屏完成 ' + (TO - FROM) + ' 帧')
  } finally {
    try { edge.kill() } catch { }
  }
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
