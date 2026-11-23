const { chromium } = require('playwright')
const BASE = 'http://192.168.199.251:8899'

;(async () => {
  const b = await chromium.launch({ headless: true })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()

  const errs = []
  page.on('pageerror', e => errs.push('pageerror: ' + String(e).slice(0, 120)))
  page.on('response', r => {
    const u = r.url().replace(BASE, '')
    if (u.indexOf('/api/admin') === 0) console.log('  [' + r.status() + '] ' + u)
  })

  await page.goto(BASE + '/admin', { waitUntil: 'load' })
  await page.waitForTimeout(1500)

  console.log('=== 填表单并提交 ===')
  await page.locator('#login-user').fill('admin')
  await page.locator('#login-pass').fill('CzAdmin2026')
  await page.locator('#login-form button[type=submit]').click()
  await page.waitForTimeout(3000)

  const st = await page.evaluate(() => ({
    loginHidden: document.getElementById('view-login') ? document.getElementById('view-login').hidden : null,
    panelHidden: document.getElementById('view-panel') ? document.getElementById('view-panel').hidden : null,
    whoami: (document.getElementById('whoami') || {}).textContent || '',
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 200),
    adminRows: Array.from(document.querySelectorAll('#admin-list li, [id*=admin-list] li, .admin-row')).map(e => (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40)),
  }))
  console.log('  view-login.hidden: ' + st.loginHidden + '   view-panel.hidden: ' + st.panelHidden)
  console.log('  当前管理员: ' + st.whoami)
  console.log('  页面文本: ' + st.text)
  await page.screenshot({ path: 'output/admin-ok.png', fullPage: true })

  console.log('\n=== 账号管理区里的管理员列表 ===')
  const adminInfo = await page.evaluate(() => {
    // 点到「账号管理」分区
    const tab = Array.from(document.querySelectorAll('[data-panel]')).find(e => (e.innerText || '').indexOf('账号') >= 0)
    if (tab) tab.click()
    return tab ? (tab.innerText || '').trim() : '找不到账号管理标签'
  })
  console.log('  点了: ' + adminInfo)
  await page.waitForTimeout(1800)

  const list = await page.evaluate(() => {
    const out = []
    document.querySelectorAll('#admin-list li, [class*=admin-item], [class*=user-item]').forEach(li => {
      out.push((li.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60))
    })
    return out
  })
  console.log('  管理员列表 (' + list.length + ' 项):')
  list.forEach(x => console.log('    ' + x))
  await page.screenshot({ path: 'output/admin-accounts.png', fullPage: true })

  if (errs.length) { console.log('\n错误:'); errs.slice(0, 5).forEach(e => console.log('  ' + e)) }
  else console.log('\n无 JS 错误')

  await b.close()
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
