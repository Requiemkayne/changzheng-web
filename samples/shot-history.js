/**
 * 从历史 worktree 逐个截网站首页（只要页面效果，不要代码）
 *
 * 用法：node samples/shot-history.js
 * 输入：C:\temp\cz-hist\v1 ... v9（git worktree 取出的历史版本）
 * 输出：video-src/hist/v1.png ... v9.png + now.png
 *
 * 为什么用 file:// 而不是起服务：
 *   这些版本都是纯静态页面，file:// 能加载同目录的 css/js；
 *   缺图会在页面上留空，但骨架、配色、排版都在 —— 这正是"演变"要看的。
 */
const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')

const ROOT = 'C:/Users/韩贝台木公/Desktop/changzheng'
const HIST = 'C:/temp/cz-hist'
const OUT = path.join(ROOT, 'video-src', 'hist')
fs.mkdirSync(OUT, { recursive: true })

const W = 1280, H = 800

const VER = ['v1', 'v2', 'v4', 'v6', 'v7', 'v9']

;(async () => {
  const browser = await chromium.launch({ headless: true })
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 2,
  })

  // ---------- 历史版本 ----------
  for (const v of VER) {
    const dir = path.join(HIST, v)
    const idx = path.join(dir, 'index.html')
    if (!fs.existsSync(idx)) {
      console.log('  跳过 ' + v + '（worktree 不存在）')
      continue
    }
    const page = await ctx.newPage()
    const url = 'file:///' + idx.replace(/\\/g, '/')
    await page.goto(url, { waitUntil: 'load' }).catch(() => {})
    await page.waitForTimeout(3200)          // 等 JS 渲染完（mock 模式读本地数据）
    // 隐藏可能存在的欢迎页/开场，直接看首页
    await page.evaluate(() => {
      try {
        const skip = document.querySelector('.welcome, .intro, #welcome')
        if (skip) skip.remove()
        window.scrollTo(0, 0)
      } catch (e) {}
    }).catch(() => {})
    await page.waitForTimeout(600)
    const out = path.join(OUT, v + '.png')
    await page.screenshot({ path: out })
    const size = (fs.statSync(out).size / 1024).toFixed(0)
    console.log('  ' + v + ' → ' + path.basename(out) + '  ' + size + ' KB')
    await page.close()
  }

  // ---------- 现在 ----------
  {
    const page = await ctx.newPage()
    await page.goto('http://192.168.199.251:8088/?v=histnow#/', { waitUntil: 'load' }).catch(() => {})
    await page.waitForTimeout(4200)
    await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {})
    await page.waitForTimeout(500)
    const out = path.join(OUT, 'now.png')
    await page.screenshot({ path: out })
    console.log('  now → now.png  ' + (fs.statSync(out).size / 1024).toFixed(0) + ' KB')
    await page.close()
  }

  await browser.close()
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
