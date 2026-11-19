const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch({ headless: true })
  const ctx = await b.newContext({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  await page.goto('http://192.168.199.251:8088/competition-timeline/series-3.html?v=cp2', { waitUntil: 'load' })
  await page.waitForTimeout(3000)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight * 0.95))
  await page.waitForTimeout(900)
  await page.locator('#cmt-open').click()
  await page.waitForTimeout(900)
  const info = await page.evaluate(() => {
    const out = []
    // 表单内所有可点元素
    const form = document.querySelector('#cmt-form')
    if (form) {
      form.querySelectorAll('*').forEach(e => {
        const t = (e.innerText || e.value || '').trim()
        const r = e.getBoundingClientRect()
        if (t && (e.tagName === 'BUTTON' || e.type === 'submit' || e.classList.length)) {
          out.push('<' + e.tagName.toLowerCase() + '> id=' + (e.id || '-') + ' cls=' + String(e.className || '').slice(0,30) +
                   ' txt=' + t.slice(0,10) + ' w=' + Math.round(r.width) + ' h=' + Math.round(r.height) +
                   ' disp=' + getComputedStyle(e).display)
        }
      })
    }
    return out.slice(0, 12)
  })
  info.forEach(l => console.log('  ' + l))
  await page.screenshot({ path: 'output/cmt-form.png' })
  await b.close(); process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
