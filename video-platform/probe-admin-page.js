const { chromium } = require('playwright')

const BASE = 'http://192.168.199.251:8899'

;(async () => {
  const b = await chromium.launch({ headless: true })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage()

  const errs = []
  page.on('pageerror', e => errs.push('pageerror: ' + String(e).slice(0, 150)))
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 150)) })
  page.on('requestfailed', r => errs.push('reqfail: ' + r.url().split('/').pop() + ' ' + (r.failure() || {}).errorText))
  page.on('response', r => {
    if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url().replace(BASE, ''))
  })

  console.log('=== 打开 /admin ===')
  await page.goto(BASE + '/admin', { waitUntil: 'load' }).catch(e => console.log('  goto err: ' + e.message))
  await page.waitForTimeout(2500)

  let st = await page.evaluate(() => ({
    title: document.title,
    url: location.href,
    bodyLen: document.body.innerText.trim().length,
    text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 220),
    forms: document.querySelectorAll('form').length,
    inputs: Array.from(document.querySelectorAll('input')).map(e => ({ id: e.id, type: e.type, ph: e.placeholder || '' })),
    buttons: Array.from(document.querySelectorAll('button')).map(e => (e.innerText || '').trim()).filter(Boolean).slice(0, 8),
  }))
  console.log('  标题: ' + st.title)
  console.log('  URL: ' + st.url)
  console.log('  可见文本长度: ' + st.bodyLen)
  console.log('  文本: ' + st.text)
  console.log('  表单数: ' + st.forms + '  输入框: ' + JSON.stringify(st.inputs))
  console.log('  按钮: ' + JSON.stringify(st.buttons))
  await page.screenshot({ path: 'output/admin-1.png', fullPage: true })

  if (st.inputs.length >= 2) {
    console.log('\n=== 尝试登录 ===')
    const u = page.locator('input').nth(0)
    const p = page.locator('input[type=password]').first()
    await u.fill('admin')
    await p.fill('CzAdmin2026')
    const loginBtn = page.locator('button').filter({ hasText: /登|进入|登录/ }).first()
    if (await loginBtn.count()) {
      await loginBtn.click()
    } else {
      await page.keyboard.press('Enter')
    }
    await page.waitForTimeout(3000)
    const after = await page.evaluate(() => ({
      url: location.href,
      bodyLen: document.body.innerText.trim().length,
      text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 260),
      hasLogout: /退出|登出|logout/i.test(document.body.innerHTML),
    }))
    console.log('  登录后 URL: ' + after.url)
    console.log('  登录后文本: ' + after.text)
    console.log('  有退出按钮: ' + after.hasLogout)
    await page.screenshot({ path: 'output/admin-2.png', fullPage: true })
  }

  console.log('\n=== 页面错误 ===')
  if (errs.length) errs.slice(0, 10).forEach(e => console.log('  ' + e))
  else console.log('  无')

  await b.close()
  process.exit(0)
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1) })
