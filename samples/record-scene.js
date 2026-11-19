/**
 * 用 Playwright 真录屏（不是逐帧截图）
 *
 * 依赖说明：
 *   playwright 装在项目外（C:\temp\pw），因为本仓库刻意保持「零依赖、无构建」，
 *   不能为了让脚本跑起来就往 package.json 里塞东西。运行方式：
 *     copy samples\record-scene.js C:\temp\pw\ && cd C:\temp\pw
 *     node record-scene.js <场景> [秒]
 *   脚本内部的 ROOT 已写成绝对路径，复制到别处也能用。
 *
 * 用法：node samples/record-scene.js <场景html文件名> [时长秒]
 * 输出：video-src/rec/<场景名>.webm → 转 mp4
 *
 * 与之前逐帧方案的区别：
 *   · 真视频：浏览器边跑边录，滚动/动画的中间帧都是连续的
 *   · 时长短：录 18 秒就等 18 秒，不用渲染 432 帧
 */
const { chromium } = require('playwright')
const { execFileSync } = require('child_process')
const path = require('path')
const fs = require('fs')

const SCENE = process.argv[2] || 'scene-01-structure'
const DUR = Number(process.argv[3] || 18.5)

const ROOT = path.join(__dirname, '..')
const SRC = path.join(ROOT, 'video-src', SCENE + '.html')
const REC = path.join(ROOT, 'video-src', 'rec')
const VIDEO_DIR = path.join(ROOT, '视频')
const FF = 'C:/Program Files/EVCapture/ffmpeg.exe'

for (const d of [REC, VIDEO_DIR]) if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true })
// 清掉上一轮录的
for (const f of fs.readdirSync(REC)) {
  if (f.endsWith('.webm')) fs.unlinkSync(path.join(REC, f))
}

;(async () => {
  if (!fs.existsSync(SRC)) throw new Error('场景文件不存在: ' + SRC)
  const fileUrl = 'file:///' + SRC.replace(/\\/g, '/')

  const browser = await chromium.launch({ headless: true })
  const ctx = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: { dir: REC, size: { width: 1920, height: 1080 } },
  })
  const page = await ctx.newPage()
  console.log('  打开场景:', fileUrl)
  await page.goto(fileUrl, { waitUntil: 'load' })
  // 等动画完整走完（场景里最后一段是 17.6s 的数字滚动）
  await page.waitForTimeout(DUR * 1000)

  const video = page.video()
  await ctx.close()          // close 时才会把视频 flush 到磁盘
  const webm = await video.path()
  await browser.close()

  if (!webm || !fs.existsSync(webm)) throw new Error('录制失败，没有产出 webm')
  const size = (fs.statSync(webm).size / 1024 / 1024).toFixed(1)
  console.log('  录制完成: ' + webm + '  ' + size + ' MB')

  // 转 mp4（Playwright 录的是 webm，部分播放器 / 微信不认）
  const mp4 = path.join(VIDEO_DIR, '第一阶段-网站结构搭建.mp4')
  if (fs.existsSync(mp4)) fs.unlinkSync(mp4)
  execFileSync(FF, [
    '-y', '-i', webm,
    '-vf', 'fps=30,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
    '-movflags', '+faststart',
    mp4,
  ], { stdio: 'ignore' })
  console.log('  已转 mp4: ' + mp4 + '  ' + (fs.statSync(mp4).size / 1024 / 1024).toFixed(1) + ' MB')
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
