/**
 * 代码面板录屏：为「左右分屏」版准备右侧素材
 *
 * 给每个栏目录一支 720×1280 的代码视频，代码按目标时长平滑往下滚，
 * 再用 ffmpeg hstack 和左侧网站视频拼成 1440×1280。
 *
 * 用法：node record-code.js <栏目key> <目标秒数>
 * 栏目key: route | map | tl | profile
 */
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const ROOT = 'C:/Users/韩贝台木公/Desktop/changzheng'
const PANEL = path.join(ROOT, 'video-src', 'code-panel.html')
const OUT = path.join(ROOT, 'video-platform', 'output', 'code')
fs.mkdirSync(OUT, { recursive: true })

const KEY = process.argv[2] || 'route'
const DUR = Number(process.argv[3] || 32)

// 每个栏目用哪几段代码（对应画面里的环节）
const PLAN = {
  route: [
    { key: 'p1a', file: 'server/game.js', tag: '服务端判分 · 答案永不下发', ratio: 0.55 },
    { key: 'p1b', file: 'js/views/home.js', tag: '首页 · 11 节点与进度', ratio: 0.45 },
  ],
  map: [
    { key: 'p2b', file: 'js/views/map.js', tag: '2D 路线图 · SVG 绘制', ratio: 0.5 },
    { key: 'p2a', file: 'js/map3d.js', tag: '3D 沙盘 · three.js 地形', ratio: 0.5 },
  ],
  tl: [
    { key: 'p3a', file: 'competition-timeline/server/server.js', tag: '专题站留言服务', ratio: 0.5 },
    { key: 'p3b', file: 'competition-timeline/js/comments.js', tag: '留言 · 按篇隔离', ratio: 0.5 },
  ],
  profile: [
    { key: 'p4a', file: 'js/views/profile.js', tag: '我的 · 打卡与成绩', ratio: 0.4 },
    { key: 'p4b', file: 'js/api.js', tag: '取数统一入口', ratio: 0.35 },
    { key: 'p4c', file: 'scripts/test-web.js', tag: '63 项行为契约', ratio: 0.25 },
  ],
}

const SECTIONS = (() => {
  const parts = PLAN[KEY] || PLAN.route
  let t = 0
  return parts.map(p => {
    const from = t
    const to = t + DUR * p.ratio
    t = to
    return { key: p.key, file: p.file, tag: p.tag, from, to }
  })
})()

;(async () => {
  const b = await chromium.launch({ headless: true })
  const ctx = await b.newContext({
    viewport: { width: 720, height: 1280 },
    deviceScaleFactor: 1,
    recordVideo: { dir: OUT, size: { width: 720, height: 1280 } },
  })
  const page = await ctx.newPage()
  await page.goto('file:///' + PANEL.replace(/\\/g, '/'), { waitUntil: 'load' })
  await page.waitForTimeout(1800)

  const ok = await page.evaluate(s => {
    window.__SECTIONS__ = s
    return typeof window.__RENDER_OVERRIDE__ === 'function'
  }, SECTIONS)
  if (!ok) throw new Error('代码面板没有 __RENDER_OVERRIDE__')

  console.log('  段落: ' + SECTIONS.map(s => s.key + '(' + s.from.toFixed(1) + '-' + s.to.toFixed(1) + 's)').join(' '))

  // 按 30fps 逐帧推进，比真实时间更可控
  const FPS = 30
  const total = Math.round(DUR * FPS)
  const t0 = Date.now()
  for (let f = 0; f < total; f++) {
    await page.evaluate(t => window.__RENDER_OVERRIDE__(t), f / FPS)
    await page.waitForTimeout(1000 / FPS)   // 按真实时间推进，录出来的视频才和目标时长一致
    if (f % 150 === 0) console.log('   帧 ' + f + '/' + total + '  ' + ((Date.now() - t0) / 1000).toFixed(0) + 's')
  }

  const video = page.video()
  await ctx.close()
  const webm = await video.path()
  await b.close()

  const dst = path.join(ROOT, '视频', '代码-' + KEY + '.webm')
  fs.copyFileSync(webm, dst)
  console.log('  ✓ ' + dst + '  ' + (fs.statSync(dst).size / 1024 / 1024).toFixed(1) + ' MB')
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
