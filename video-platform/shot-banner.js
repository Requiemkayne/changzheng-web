const { chromium } = require('playwright')
const path = require('path')

const URL = process.env.BANNER_URL || 'http://127.0.0.1:8791/宣传板/banner.html'
const OUT = process.argv[2] || '宣传板/宣传板-大展板.png'
const SCALE = Number(process.argv[3] || 2)

;(async () => {
  const b = await chromium.launch({ headless: true })
  const ctx = await b.newContext({ viewport: { width: 1200, height: 3000 }, deviceScaleFactor: SCALE })
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', e => errs.push('pageerror: ' + String(e).slice(0, 140)))
  page.on('requestfailed', r => errs.push('reqfail: ' + r.url().split('/').pop()))

  await page.goto(URL, { waitUntil: 'load' })
  // 等字体真正加载完（否则截图会拿到回退字形）
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(1200)

  const info = await page.evaluate(() => {
    const credits = document.querySelector('.credits')
    const footer = document.querySelector('.footer')
    const roles = Array.from(document.querySelectorAll('.credits .role')).map(e => e.textContent.trim())
    const names = Array.from(document.querySelectorAll('.credits .names')).map(e => e.textContent.trim())
    const cr = credits ? credits.getBoundingClientRect() : null
    const fr = footer ? footer.getBoundingClientRect() : null
    const ct = document.querySelector('.credits .ct')
    return {
      fontLoaded700: document.fonts.check('700 16px "Noto Serif SC"'),
      fontLoaded900: document.fonts.check('900 22px "Noto Serif SC"'),
      ctFont: ct ? getComputedStyle(ct).fontFamily : '',
      creditsTop: cr ? Math.round(cr.top) : -1,
      creditsBottom: cr ? Math.round(cr.bottom) : -1,
      footerTop: fr ? Math.round(fr.top) : -1,
      overlap: cr && fr ? Math.round(cr.bottom - fr.top) : 0,
      bodyScrollH: document.body.scrollHeight,
      roleCount: roles.length,
      roles,
      names,
    }
  })

  console.log('=== 字体 ===')
  console.log('  Noto Serif SC 700 已加载: ' + info.fontLoaded700)
  console.log('  Noto Serif SC 900 已加载: ' + info.fontLoaded900)
  console.log('  鸣谢标题 font-family: ' + info.ctFont.slice(0, 46))
  console.log('\n=== 版面 ===')
  console.log('  body scrollHeight: ' + info.bodyScrollH + '（设计高 3000）')
  console.log('  鸣谢区 top=' + info.creditsTop + ' bottom=' + info.creditsBottom)
  console.log('  页脚 top=' + info.footerTop)
  console.log('  重叠量: ' + info.overlap + 'px' + (info.overlap > 0 ? '  ✗ 压到页脚了' : '  ✓ 不重叠'))
  console.log('\n=== 鸣谢分组（' + info.roleCount + ' 组）===')
  info.roles.forEach((r, i) => console.log('  ' + (i + 1) + '. ' + r + '  →  ' + info.names[i]))

  await page.screenshot({ path: OUT, fullPage: true })
  console.log('\n已截图: ' + path.resolve(OUT))
  console.log('错误: ' + (errs.length ? errs.slice(0, 5).join(' | ') : '无'))
  await b.close()
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
