/**
 * 为开发演示视频截取网站画面（1280×720，深色留白更适合视频）
 *
 * 用法：node samples/video-capture.js
 * 输出：宣传板/../video-frames/shot-<name>.png
 */
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
const { spawn } = require('child_process')
const { writeFileSync, mkdirSync, existsSync } = require('fs')
const path = require('path')

const OUT = path.join(__dirname, '..', 'video-src')
if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true })

const PORT = 9333 + Math.floor(Math.random() * 400)
const BASE = 'http://192.168.199.251:8088'
const W = 1280
const H = 720

const SHOTS = [
  { name: 'home', url: BASE + '/?v=v1', wait: 6000 },
  { name: 'map2d', url: BASE + '/?v=v2#/map', wait: 8000, hideTab: true },
  { name: 'login', url: BASE + '/?v=v3#/login', wait: 6000 },
  { name: 'quiz', url: BASE + '/?v=v4#/quiz/final', wait: 7000 },
  { name: 'leaderboard', url: BASE + '/?v=v5#/leaderboard', wait: 6000 },
  { name: 'contest', url: BASE + '/?v=v6#/contest', wait: 6000 },
  { name: 'profile', url: BASE + '/?v=v7#/profile', wait: 6000 },
  { name: 'tl', url: BASE + '/competition-timeline/', wait: 6000 },
]

const sleep = ms => new Promise(r => setTimeout(r, ms))

;(async () => {
  const edge = spawn(EDGE, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + require('os').tmpdir() + '/vc-' + process.pid,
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
      width: W, height: H, deviceScaleFactor: 2, mobile: false,
    })

    for (const s of SHOTS) {
      await send('Page.navigate', { url: s.url })
      await sleep(s.wait)
      // 统一隐藏底部 tabBar，让画面更干净（视频里不需要导航条）
      await send('Runtime.evaluate', {
        expression: `
          (function(){
            const css = document.createElement('style');
            css.textContent = '.tabbar{display:none!important}';
            document.head.appendChild(css);
            window.scrollTo(0, 0);
            return 'ok';
          })()
        `,
        returnByValue: true,
      })
      await sleep(1200)
      const shot = await send('Page.captureScreenshot', { format: 'png' })
      const file = path.join(OUT, 'shot-' + s.name + '.png')
      writeFileSync(file, Buffer.from(shot.data, 'base64'))
      console.log('  SHOT ' + s.name + ' → ' + file)
    }
  } finally {
    try { edge.kill() } catch { }
  }
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
