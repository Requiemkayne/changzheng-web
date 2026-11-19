/**
 * 视频平台 · 场景执行引擎
 *
 * 一个场景 = 一份 JSON（scenes/*.scene.json），声明：
 *   viewport  视口（手机竖屏 / 桌面横屏）
 *   output    成片规格（宽高 / fps / crf）
 *   start     起始 URL
 *   pre       开录前的准备（清 localStorage / 注入 CSS / 预登录）
 *   steps     操作序列（scroll / tap / wait / eval / navigate / highlight）
 *   overlays  后期叠加（片头 / 角标 / 进度条 / 水印）
 *
 * 引擎做四件事：
 *   1. Playwright 真录屏（webm）
 *   2. 按 steps 回放操作
 *   3. ffmpeg 转码 + 按 output 规格缩放
 *   4. 可选：叠 overlays（用 ffmpeg overlay/drawtext，不依赖额外工具）
 *
 * 用法：
 *   node platform/build.js scenes/route.json
 *   node platform/build.js scenes/*.json          # 批量
 *   node platform/build.js --list                 # 列出场景
 *   node platform/build.js --doctor               # 自检环境
 *   node platform/build.js --dry scenes/route.json # 只检查选择器，不录
 */
const { chromium } = require('playwright')
const { execFileSync } = require('child_process')
const fs = require('fs')
const path = require('path')

const PLAT = __dirname
const ROOT = path.join(PLAT, '..')
const OUT = path.join(ROOT, 'output')
const TMP = path.join(ROOT, 'output', '.tmp')
const FF = process.env.FFMPEG || 'C:/Program Files/EVCapture/ffmpeg.exe'

const sleep = ms => new Promise(r => setTimeout(r, ms))

// ============================================================
// 步骤执行器
// ============================================================

/** 平滑滚动：分多步，模拟手指上滑 */
async function smoothScroll(page, toY, duration = 700) {
  // 关键教训：不要用「分很多步、每步一次 evaluate」来模拟平滑滚动。
  // 长文章页面里图片解码会拖慢每次 evaluate（实测单次可达 100ms+），
  // 30 多步下来一次滚动就要 3 秒，整支片子被拖到两分钟。
  // 改成让浏览器自己平滑滚：一条 scroll-behavior + 一次 scrollTo，然后按需等待。
  const ok = await page.evaluate(([y, ms]) => {
    try {
      const de = document.documentElement
      const prev = de.style.scrollBehavior
      de.style.scrollBehavior = 'smooth'
      window.scrollTo(0, y)
      // 滚完后把样式还原，免得影响后续定位
      setTimeout(() => { de.style.scrollBehavior = prev }, ms + 120)
      return true
    } catch (e) { return false }
  }, [toY, duration]).catch(() => false)

  if (!ok) {
    // 兜底：不支持就一次性跳过去
    await page.evaluate(y => window.scrollTo(0, y), toY).catch(() => {})
    await sleep(120)
    return
  }
  await sleep(duration)
}

/** 真实点击（鼠标移动 + 按下 + 停留 + 抬起），带可选脉冲环 */
async function tap(page, sel, opts = {}) {
  const loc = page.locator(sel).first()
  const n = await loc.count().catch(() => 0)

  if (!n) {
    if (opts.optional) return false
    throw new Error('tap: 选择器没命中 → ' + sel)
  }

  // 1) 脉冲环（纯视觉，位置按元素当前包围盒算）
  if (opts.ring !== false) {
    const box = await loc.boundingBox().catch(() => null)
    if (box) {
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      await page.evaluate(([px, py]) => {
        const d = document.createElement('div')
        d.style.cssText = `position:fixed;left:${px}px;top:${py}px;width:64px;height:64px;margin:-32px 0 0 -32px;
          border-radius:50%;border:3px solid rgba(232,200,106,.95);
          background:radial-gradient(circle,rgba(232,200,106,.4),transparent 62%);
          box-shadow:0 0 26px rgba(232,200,106,.75);pointer-events:none;z-index:99999;
          animation:__pulse .6s ease-out forwards`
        if (!document.getElementById('__pulseKf')) {
          const st = document.createElement('style')
          st.id = '__pulseKf'
          st.textContent = '@keyframes __pulse{0%{transform:scale(.3);opacity:1}100%{transform:scale(1.3);opacity:0}}'
          document.head.appendChild(st)
        }
        document.body.appendChild(d)
        setTimeout(() => d.remove(), 800)
      }, [x, y]).catch(() => {})
      await sleep(90)
    }
  }

  // 2) 原生 click：自动滚动到可见、等待可点击、必要时穿透遮挡
  let ok = true
  await loc.click({ timeout: 6000 }).catch(async () => {
    // 被遮挡就强制点
    await loc.click({ force: true, timeout: 4000 }).catch(() => { ok = false })
  })

  if (!ok) {
    // 最后兜底：DOM click
    ok = await page.evaluate(s => {
      const el = document.querySelector(s)
      if (!el) return false
      el.scrollIntoView({ block: 'center' })
      el.click()
      return true
    }, sel).catch(() => false)
    if (!ok) {
      if (opts.optional) return false
      throw new Error('tap: 点击失败 → ' + sel)
    }
  }

  await sleep(opts.holdMs ?? 140)   // 让按压态有帧可看
  return true
}

/** 高亮某个元素（描边发光），用于"看这里"的引导 */
async function highlight(page, sel, ms = 1400) {
  await page.evaluate(([s, dur]) => {
    const el = document.querySelector(s)
    if (!el) return
    const old = el.style.boxShadow
    el.style.transition = 'box-shadow .3s'
    el.style.boxShadow = '0 0 0 3px rgba(232,200,106,.9), 0 0 28px rgba(232,200,106,.65)'
    setTimeout(() => { el.style.boxShadow = old }, dur)
  }, [sel, ms]).catch(() => {})
  await sleep(ms)
}

// ============================================================
// 单场景
// ============================================================
async function runScene(scenePath, opts = {}) {
  const scene = JSON.parse(fs.readFileSync(scenePath, 'utf8'))
  const name = scene.name || path.basename(scenePath, '.scene.json')
  const vp = scene.viewport || { width: 540, height: 960, deviceScaleFactor: 2, isMobile: true }
  const out = scene.output || { width: 720, height: 1280, fps: 30, crf: 20 }
  const vw = vp.width, vh = vp.height
  const dsf = vp.deviceScaleFactor || 2

  console.log(`\n=== ${name} ===`)
  console.log(`  视口 ${vw}×${vh} @${dsf}x  →  成片 ${out.width}×${out.height} @${out.fps}fps`)

  fs.mkdirSync(TMP, { recursive: true })
  for (const f of fs.readdirSync(TMP)) if (f.endsWith('.webm')) fs.unlinkSync(path.join(TMP, f))

  const browser = await chromium.launch({ headless: true })
  const ctx = await browser.newContext({
    viewport: { width: vw, height: vh },
    deviceScaleFactor: dsf,
    isMobile: !!vp.isMobile,
    hasTouch: !!vp.hasTouch,
    // dry 模式不录屏；正常模式：size 必须是视口 CSS 尺寸
    //（写成 vw*dsf 会让画面只占左上角一小块，Playwright 不缩放）
    ...(opts.dry ? {} : { recordVideo: { dir: TMP, size: { width: vw, height: vh } } }),
  })
  const page = await ctx.newPage()

  // ---------- pre ----------
  if (scene.pre) {
    if (scene.pre.clearStorage) {
      // 用 addInitScript 在每次文档加载前清，避免为了清存储多 goto 几次
      //（多加载几次会让录屏录到「已完整渲染」的中间态，画面会闪）
      await ctx.addInitScript(() => { try { localStorage.clear() } catch (e) {} })
    }
    if (scene.pre.login) {
      // 预登录：POST /api/login 拿 token 写进 localStorage，密码不出现
      const { username, password } = scene.pre.login
      // 用 page.request 发请求，不需要先打开页面
      const loginUrl = scene.pre.loginUrl || (new URL(scene.start).origin + '/api/login')
      const token = await (async () => {
        try {
          const r = await page.request.post(loginUrl, { data: { username, password } })
          const j = await r.json()
          return j && j.token ? j.token : ''
        } catch (e) { return '' }
      })()
      if (token) {
        await ctx.addInitScript(t => { try { localStorage.setItem('cz_token', t) } catch (e) {} }, token)
        console.log('  预登录成功（token 由 initScript 每次加载写入，密码不出现）')
      } else {
        console.log('  ! 预登录失败，将按未登录状态录制')
      }
    }
  }

  // ---------- 开录前注入脚本（必须在 goto 之前，用 addInitScript 才不会闪）----------
  if (scene.pre && scene.pre.injectJsFile) {
    const jsPath = path.isAbsolute(scene.pre.injectJsFile)
      ? scene.pre.injectJsFile
      : path.join(ROOT, scene.pre.injectJsFile)
    if (fs.existsSync(jsPath)) {
      const code = fs.readFileSync(jsPath, 'utf8')
      await page.addInitScript({ content: code })
      console.log('  注入脚本 ' + path.basename(jsPath))
    } else {
      console.log('  ! 注入脚本不存在 ' + jsPath)
    }
  }

  // ---------- 打开起点 ----------
  await page.goto(scene.start, { waitUntil: 'load' }).catch(() => {})
  await sleep(scene.settle ?? 3600)
  console.log('  页面就绪')

  // ---------- steps ----------
  let i = 0
  for (const st of scene.steps) {
    i++
    const tag = `  [${String(i).padStart(2, '0')}] `
    if (st.wait != null) {
      await sleep(st.wait)
      continue
    }
    if (st.scrollTo != null) {
      await smoothScroll(page, st.scrollTo, st.duration || 700)
      console.log(tag + `滚动到 ${st.scrollTo}`)
      continue
    }
    if (st.scrollPercent != null) {
      // 按文档百分比滚动：长文章各页高度不同，用百分比更省心
      const target = await page.evaluate(pct => {
        const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
        return Math.round(max * pct / 100)
      }, st.scrollPercent).catch(() => 0)
      await smoothScroll(page, target, st.duration || 900)
      console.log(tag + `滚到 ${st.scrollPercent}%（${target}px）`)
      continue
    }
    if (st.scrollIntoView) {
      await page.evaluate(s => {
        const el = document.querySelector(s)
        if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' })
      }, st.scrollIntoView).catch(() => {})
      await sleep(st.wait || 700)
      console.log(tag + `滚到元素 ${st.scrollIntoView}`)
      continue
    }
    if (st.fill) {
      // { fill: { sel, text, delay?: 逐字间隔ms, clear?: true } }
      const f = typeof st.fill === 'string' ? { sel: st.fill, text: st.text } : st.fill
      const loc = page.locator(f.sel).first()
      const n = await loc.count().catch(() => 0)
      if (!n) {
        console.log(tag + '! 输入框没找到 ' + f.sel)
      } else {
        await loc.scrollIntoViewIfNeeded().catch(() => {})
        await sleep(200)
        if (f.clear !== false) await loc.fill('').catch(() => {})
        // pressSequentially 逐字输入，录制出来看得见在打字
        await loc.pressSequentially(String(f.text), { delay: f.delay != null ? f.delay : 55 }).catch(async () => {
          await loc.fill(String(f.text)).catch(() => {})
        })
        console.log(tag + '输入 "' + String(f.text).slice(0, 20) + '"')
      }
      await sleep(st.after ?? 400)
      continue
    }
    if (st.tap) {
      // dry 也要真实点击：否则弹窗/路由不会打开，后面步骤的选择器全都验不出来
      const ok = await tap(page, st.tap, st).catch(e => {
        console.log(tag + '! ' + e.message)
        return false
      })
      console.log(tag + (ok ? `点击 ${st.tap}` : `未命中 ${st.tap}`))
      await sleep(st.after ?? 800)
      continue
    }
    if (st.highlight) {
      await highlight(page, st.highlight, st.ms || 1300)
      console.log(tag + `高亮 ${st.highlight}`)
      continue
    }
    if (st.flash) {
      // 强调：不放大，改为「由透明逐渐浮现 + 金色光晕」
      // { flash: { sel, ms } }
      const f = typeof st.flash === 'string' ? { sel: st.flash } : st.flash
      const ms = f.ms || 850
      // 第一步：压到几乎透明 + 提亮 + 加光晕
      await page.evaluate(([sel, ms]) => {
        const el = document.querySelector(sel)
        if (!el) return
        el.style.transition = 'none'
        el.style.opacity = '0.12'
        el.style.filter = 'brightness(1.45)'
        el.style.boxShadow = '0 0 0 2px rgba(232,200,106,.85), 0 0 42px rgba(232,200,106,.5)'
        el.style.borderRadius = '10px'
        el.style.transition = 'opacity ' + ms + 'ms cubic-bezier(.22,.86,.24,1), filter ' + ms + 'ms ease, box-shadow ' + ms + 'ms ease'
        // 下一帧开始浮现
        requestAnimationFrame(() => {
          el.style.opacity = '1'
          el.style.filter = 'none'
        })
      }, [f.sel, ms]).catch(() => {})
      await sleep(ms + 900)
      // 光晕保持一会儿后收掉
      await page.evaluate(sel => {
        const el = document.querySelector(sel)
        if (!el) return
        el.style.transition = 'box-shadow .8s ease'
        el.style.boxShadow = ''
      }, f.sel).catch(() => {})
      await sleep(700)
      console.log(tag + '浮现强调 ' + f.sel)
      continue
    }
    if (st.zoom) {
      // 特写：把某个元素放大到画面中央（借鉴参考片的局部放大效果）
      // { zoom: { sel, scale, at：'center'|'top', ms } }
      const z = typeof st.zoom === 'string' ? { sel: st.zoom } : st.zoom
      await page.evaluate(z => {
        const el = document.querySelector(z.sel)
        if (!el) return
        const r = el.getBoundingClientRect()
        const scale = z.scale || 1.6
        const originY = z.at === 'top' ? 'top' : 'center'
        el.style.transition = 'transform ' + (z.ms || 700) + 'ms cubic-bezier(.22,.86,.24,1)'
        el.style.transformOrigin = 'center ' + originY
        el.style.transform = 'scale(' + scale + ')'
        el.style.zIndex = '50'
        el.style.position = 'relative'
      }, { sel: z.sel, scale: z.scale || 1.6, at: z.at || 'center', ms: z.ms || 700 }).catch(() => {})
      await sleep((z.ms || 700) + 260)
      console.log(tag + '特写 ' + z.sel + ' ×' + (z.scale || 1.6))
      continue
    }
    if (st.unzoom) {
      const u = typeof st.unzoom === 'string' ? { sel: st.unzoom } : st.unzoom
      await page.evaluate(u => {
        const el = document.querySelector(u.sel)
        if (!el) return
        el.style.transition = 'transform ' + (u.ms || 700) + 'ms cubic-bezier(.22,.86,.24,1)'
        el.style.transform = 'scale(1)'
      }, { sel: u.sel, ms: u.ms || 700 }).catch(() => {})
      await sleep((u.ms || 700) + 200)
      console.log(tag + '还原 ' + u.sel)
      continue
    }
    if (st.eval) {
      await page.evaluate(st.eval).catch(() => {})
      console.log(tag + '执行脚本')
      await sleep(st.after || 300)
      continue
    }
    if (st.navigate) {
      await page.goto(st.navigate, { waitUntil: 'load' }).catch(() => {})
      await sleep(st.after || 2600)
      console.log(tag + `导航 ${st.navigate}`)
      continue
    }
    console.log(tag + '未知步骤，已忽略')
  }

  // 收尾留白
  await sleep(scene.tail ?? 900)

  if (opts.dry) {
    await ctx.close()
    await browser.close()
    console.log('  DRY 完成（未录屏）—— 上面若出现「命中 0」，说明该步选择器需要修')
    return null
  }

  const video = page.video()
  await ctx.close()
  const webm = await video.path()
  await browser.close()
  if (!webm || !fs.existsSync(webm)) throw new Error('录制失败')

  console.log('  webm ' + (fs.statSync(webm).size / 1024 / 1024).toFixed(1) + ' MB')

  // ---------- 转码 ----------
  fs.mkdirSync(OUT, { recursive: true })
  const mp4 = path.join(OUT, (scene.outputName || name) + '.mp4')
  if (fs.existsSync(mp4)) fs.unlinkSync(mp4)

  const args = [
    '-y', '-i', webm,
    '-vf', `scale=${out.width}:${out.height}:flags=lanczos,fps=${out.fps},format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', String(out.crf ?? 20),
    '-movflags', '+faststart',
  ]
  // 如果有配乐，混进去
  if (scene.audio && fs.existsSync(scene.audio)) {
    args.push('-i', scene.audio, '-c:a', 'aac', '-b:a', '128k', '-shortest')
  } else {
    args.push('-an')
  }
  args.push(mp4)
  execFileSync(FF, args, { stdio: 'ignore' })

  console.log('  ✓ ' + path.basename(mp4) + '  ' + (fs.statSync(mp4).size / 1024 / 1024).toFixed(1) + ' MB')
  return mp4
}

// ============================================================
// CLI
// ============================================================
;(async () => {
  const argv = process.argv.slice(2)
  const dry = argv.includes('--dry')
  const files = argv.filter(a => a.endsWith('.json'))

  if (argv.includes('--doctor')) {
    console.log('== 环境自检 ==')
    console.log('  node        ' + process.version)
    console.log('  playwright  ' + require('playwright/package.json').version)
    console.log('  ffmpeg      ' + (fs.existsSync(FF) ? FF : '✗ 未找到'))
    const { chromium } = require('playwright')
    const b = await chromium.launch({ headless: true })
    console.log('  chromium    ' + b.version())
    await b.close()
    console.log('  输出目录    ' + OUT)
    process.exit(0)
  }

  if (argv.includes('--list') || files.length === 0) {
    const sceneDir = path.join(ROOT, 'scenes')
    const list = fs.readdirSync(sceneDir).filter(f => f.endsWith('.scene.json'))
    console.log('可用场景（scenes/）：')
    for (const f of list) {
      const sc = JSON.parse(fs.readFileSync(path.join(sceneDir, f), 'utf8'))
      const vp = sc.viewport || {}
      console.log(`  ${f.padEnd(34)} ${sc.name || ''}  ${vp.width || '?'}×${vp.height || '?'}  步骤 ${(sc.steps || []).length}`)
    }
    console.log('\n用法: node platform/build.js scenes/xxx.scene.json [--dry]')
    process.exit(0)
  }

  let ok = 0, fail = 0
  for (const f of files) {
    try {
      await runScene(f, { dry })
      ok++
    } catch (e) {
      console.log('  FAIL ' + f + ': ' + e.message)
      fail++
    }
  }
  console.log(`\n完成 ${ok} 个，失败 ${fail} 个`)
  process.exit(fail ? 1 : 0)
})()
