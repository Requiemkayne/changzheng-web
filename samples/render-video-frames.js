/**
 * 逐帧渲染开发演示视频
 *
 * 思路：stage.html 支持 ?t=<秒> 按时间轴渲染任意时刻的一帧，
 * 所以不需要真实录屏 —— 直接逐帧调 renderAt(t) 截图，再用 ffmpeg 合成。
 *
 * 用法：node samples/render-video-frames.js [fps] [duration] [from] [to]
 * 输出：video-src/frames/f%05d.jpg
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
const STAGE = path.join(ROOT, 'video-src', 'stage.html')
const FRAMES = path.join(ROOT, 'video-src', 'frames')
if (!existsSync(FRAMES)) mkdirSync(FRAMES, { recursive: true })

const PORT = 9333 + Math.floor(Math.random() * 400)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const url = 'file:///' + STAGE.replace(/\\/g, '/')

;(async () => {
  const edge = spawn(EDGE, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--force-device-scale-factor=1',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=' + require('os').tmpdir() + '/rv-' + process.pid,
    url,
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
      width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false,
    })
    // 触发一次导航，确保 stage.html 与 snippets.js 都已加载
    await send('Page.navigate', { url })
    await sleep(3500)

    // 预检：renderAt 是否就绪
    const ready = await send('Runtime.evaluate', {
      expression: 'typeof window.__RENDER__',
      returnByValue: true,
    })
    const t0 = ready && ready.result ? ready.result.value : 'undefined'
    if (t0 !== 'function') throw new Error('renderAt 未就绪: ' + t0)

    const tStart = Date.now()
    for (let f = FROM; f < TO; f++) {
      const t = f / FPS
      await send('Runtime.evaluate', {
        expression: `window.__RENDER__(${t.toFixed(4)})`,
        returnByValue: true,
      })
      // 等一帧布局
      await sleep(28)
      const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 92 })
      const file = path.join(FRAMES, 'f' + String(f).padStart(5, '0') + '.jpg')
      writeFileSync(file, Buffer.from(shot.data, 'base64'))
      if (f % 60 === 0 || f === TO - 1) {
        const el = ((Date.now() - tStart) / 1000).toFixed(1)
        console.log(`  帧 ${f}/${TO}  t=${t.toFixed(1)}s  已用 ${el}s`)
      }
    }
    console.log('  全部完成，共 ' + (TO - FROM) + ' 帧')
  } finally {
    try { edge.kill() } catch { }
  }
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
