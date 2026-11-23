const { chromium } = require('playwright')
const BASE = 'http://192.168.199.251:8899'

;(async () => {
  const b = await chromium.launch({ headless: true })
  const page = await b.newPage()

  page.on('pageerror', e => {
    console.log('\n[PAGEERROR] ' + e.message)
    if (e.stack) console.log(String(e.stack).split('\n').slice(0, 8).join('\n'))
  })
  page.on('response', async r => {
    const u = r.url()
    if (u.includes('admin.js') || u.includes('/api/admin/me')) {
      console.log('[HTTP ' + r.status() + '] ' + u.replace(BASE, '') + '  len=' + (r.headers()['content-length'] || '?'))
      if (u.includes('admin.js')) {
        try {
          const body = await r.text()
          console.log('  admin.js 前 120 字符: ' + JSON.stringify(body.slice(0, 120)))
        } catch (e) { }
      }
    }
  })

  console.log('=== 打开 /admin ===')
  await page.goto(BASE + '/admin', { waitUntil: 'load' })
  await page.waitForTimeout(2000)

  const st = await page.evaluate(() => ({
    scriptCount: document.querySelectorAll('script[src]').length,
    adminJsLoaded: typeof window.__adminLoaded,
    loginVisible: (() => { const e = document.getElementById('view-login'); return e ? (e.hidden ? 'hidden' : 'shown') : 'missing' })(),
    panelVisible: (() => { const e = document.getElementById('view-panel'); return e ? (e.hidden ? 'hidden' : 'shown') : 'missing' })(),
  }))
  console.log('  view-login: ' + st.loginVisible + '  view-panel: ' + st.panelVisible)

  await b.close()
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
