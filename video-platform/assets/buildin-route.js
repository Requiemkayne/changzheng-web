/**
 * 构建动画注入脚本：让栏目一首页的元素「从无到有」逐个出现
 *
 * 两个关键点（踩过坑）：
 *
 * 1) 不能等 JS 给元素加类才隐藏 —— 页面挂载要 2~3 秒（路由 + 取数），
 *    那期间元素是完整可见的，录出来就是「先完整闪一下，再消失，再逐个出现」。
 *    所以用 body 级锁 + 强选择器：CSS 一注入，目标元素就处于隐藏态。
 *
 * 2) 注入要走 addInitScript（页面加载前注册），配合 MutationObserver
 *    等 DOM 挂载后按时间轴点亮。
 *
 * 出场顺序（真实页面的阅读顺序）：
 *   hero 整卡 → badge → 星 → 标题 → 副标题 → 三个统计 → 三个页签
 *   → 之后按文档顺序，分组标题(.tl-stage) 与 11 个节点行([data-code]) 交错出现
 */
(function () {
  if (window.__BUILDIN_READY__) return
  window.__BUILDIN_READY__ = true

  // 参与动画的元素
  var TARGETS = '.hero,.hero-badge,.hero-star,.hero-title,.hero-sub,.hero-stats,' +
                '.route-tabs,.tl-stage,[data-code]'

  // body.__bi-lock 一挂上，目标元素立即隐藏 —— 不等 JS 逐个加类
  var CSS = [
    'body.__bi-lock ' + TARGETS.replace(/,/g, ',body.__bi-lock ') + '{',
    'opacity:0 !important;',
    'transform:translateY(26px) scale(.985) !important;',
    'transition:opacity .58s cubic-bezier(.22,.86,.24,1),transform .58s cubic-bezier(.22,.86,.24,1) !important;',
    '}',
    'body.__bi-lock .__on{opacity:1 !important;transform:none !important}'
  ].join('')

  var HEAD = [
    { sel: '.hero', delay: 240, off: 'hero' },
    { sel: '.hero-badge', delay: 720 },
    { sel: '.hero-star', delay: 980 },
    { sel: '.hero-title', delay: 1200 },
    { sel: '.hero-sub', delay: 1480 },
    { sel: '.hero-stats', delay: 1760 },
    { sel: '.route-tabs', delay: 2140 },
  ]
  var REST_START = 2560

  function lock() {
    if (document.body) { document.body.classList.add('__bi-lock'); return true }
    return false
  }

  function injectCss() {
    if (document.getElementById('__bi_css')) return true
    var host = document.head || document.documentElement
    if (!host) return false            // DOM 还没建，交给 DOMContentLoaded 再来
    var st = document.createElement('style')
    st.id = '__bi_css'
    st.textContent = CSS
    host.appendChild(st)
    return true
  }

  var started = false

  function setup() {
    if (started) return
    var rows = document.querySelectorAll('[data-code]')
    if (!rows.length) return

    started = true
    lock()

    // 时间轴：head 固定，后面按文档顺序交错
    HEAD.forEach(function (h) {
      var el = document.querySelector(h.sel)
      if (!el) return
      setTimeout(function () { el.classList.add('__on') }, h.delay)
    })

    var seq = Array.prototype.slice.call(document.querySelectorAll('.tl-stage, [data-code]'))
    var t = REST_START
    var lastStage = false
    seq.forEach(function (el) {
      var isStage = el.classList.contains('tl-stage')
      t += isStage ? 220 : (lastStage ? 60 : 230)
      lastStage = isStage
      var at = t
      setTimeout(function () { el.classList.add('__on') }, at)
    })

    window.__BUILDIN_TOTAL__ = t + 900
  }

  function boot() {
    injectCss()
    lock()
    setup()
    if (!started) {
      var ob = new MutationObserver(function () {
        injectCss()
        lock()
        setup()
        if (started) ob.disconnect()
      })
      ob.observe(document.documentElement || document, { childList: true, subtree: true })
      setTimeout(function () { injectCss(); lock(); setup(); ob.disconnect() }, 2600)
    }
  }

  // 注意：addInitScript 可能在 document 还没创建时执行，
  // 此时连 documentElement 都是 null，绝不能在这里碰 DOM。
  // 一切都等 DOM 就绪后再做（同一次任务里补 <style>，元素还没绘制，不会闪）。
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
