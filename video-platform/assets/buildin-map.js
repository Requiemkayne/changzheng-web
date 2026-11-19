/**
 * 地图栏目「构建过程」注入脚本
 *
 * 目标：把地图页拆成层次，一层一层浮现 —— 便于和代码演示并排对照。
 *
 * 层次与顺序（每层之间留气口，方便和代码分屏对齐）：
 *   1. 外框      rect.map-frame-outer / inner
 *   2. 省界+省名  path.map-province / text.map-prov-name
 *   3. 地形      path.map-river / map-mountain / circle.map-city + text.map-city
 *   4. 态势      path.map-enemy-zone / map-enemy-line / line.map-enemy-arrow
 *   5. 主路线     polyline.map-route*（用 stroke-dashoffset 逐段画出）
 *   6. 11 个节点  g.map-node（每个先圆点后标签）
 *   7. 天气      g.wxv-*
 */
(function () {
  if (window.__MAPBUILD_READY__) return
  window.__MAPBUILD_READY__ = true

  var CSS = [
    /* 通用隐藏：用 body 锁，页面一渲染就藏住 */
    'body.__mapbuild-lock .map-frame-outer,',
    'body.__mapbuild-lock .map-frame-inner,',
    'body.__mapbuild-lock .map-province,',
    'body.__mapbuild-lock .map-prov-name,',
    'body.__mapbuild-lock .map-base,',
    'body.__mapbuild-lock .map-base-name,',
    'body.__mapbuild-lock .map-river,',
    'body.__mapbuild-lock .map-mountain,',
    'body.__mapbuild-lock .map-city,',
    'body.__mapbuild-lock .map-enemy-zone,',
    'body.__mapbuild-lock .map-enemy-line,',
    'body.__mapbuild-lock .map-enemy-name,',
    'body.__mapbuild-lock .map-enemy-arrow,',
    'body.__mapbuild-lock .map-route-ally,',
    'body.__mapbuild-lock .map-route-depth3,',
    'body.__mapbuild-lock .map-route-depth2,',
    'body.__mapbuild-lock .map-route-depth,',
    'body.__mapbuild-lock .map-route,',
    'body.__mapbuild-lock .map-route-gold,',
    'body.__mapbuild-lock .map-spark,',
    'body.__mapbuild-lock .map-node,',
    'body.__mapbuild-lock .wxb,',
    'body.__mapbuild-lock .wvx-cloud,',
    'body.__mapbuild-lock .wvx-rain{opacity:0 !important}',

    /* 浮现：必须带同样的 body 前缀，否则特异性低于上面的隐藏规则，!important 也盖不过 */
    'body.__mapbuild-lock .map-on{opacity:1 !important;transition:opacity .5s ease}',
    'body.__mapbuild-lock .map-fade{opacity:1 !important;transition:opacity .45s ease}',

    /* 节点整体浮现：从 0.6 缩放到 1 */
    'body.__mapbuild-lock .map-node{transform-box:fill-box;transform-origin:center}',
    'body.__mapbuild-lock .map-node.map-on{opacity:1 !important;animation:mapNodeIn .5s cubic-bezier(.22,.86,.24,1) both}',
    '@keyframes mapNodeIn{0%{opacity:0;transform:scale(.55)}60%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:scale(1)}}',

    /* 3D 沙盘：给 canvas 加很轻的呼吸，让画面"活着"（相机本身不自动转） */
    '@keyframes map3dBreathe{',
    '0%{transform:scale(1) translateY(0)}',
    '50%{transform:scale(1.012) translateY(-1.5px)}',
    '100%{transform:scale(1) translateY(0)}',
    '}',
    '#map3d-wrap canvas, .map3d-wrap canvas, .map3d canvas{',
    'animation:map3dBreathe 7s ease-in-out infinite !important;',
    'transform-origin:center center',
    '}',

    /* 强调：由透明逐渐浮现（不放大） */
    '.__flash-on{transition:opacity .85s ease, filter .85s ease, box-shadow .85s ease}',
    '.__flash-hold{box-shadow:0 0 0 2px rgba(232,200,106,.85), 0 0 42px rgba(232,200,106,.5) !important;border-radius:10px}',

    /* 路线：先设虚线再收 offset，形成「画出来」的效果 */
    'body.__mapbuild-lock .map-route-anim{stroke-dasharray:1 1;stroke-dashoffset:1}',
    'body.__mapbuild-lock .map-route-anim{opacity:1 !important;transition:stroke-dashoffset 1.35s linear;stroke-dashoffset:0 !important}'
  ].join('')

  function injectCss() {
    if (document.getElementById('__mapbuild_css')) return true
    var host = document.head || document.documentElement
    if (!host) return false
    var st = document.createElement('style')
    st.id = '__mapbuild_css'
    st.textContent = CSS
    host.appendChild(st)
    return true
  }

  function lock() {
    if (!document.body) return false
    document.body.classList.add('__mapbuild-lock')
    return true
  }

  function all(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)) }

  /** 给一组元素按间隔依次点亮 */
  function step(els, startAt, stepMs, cls) {
    els.forEach(function (el, i) {
      setTimeout(function () {
        el.classList.add(cls || 'map-on')
      }, startAt + i * stepMs)
    })
    return startAt + els.length * stepMs
  }

  var started = false
  function setup() {
    if (started) return
    var svg = document.querySelector('svg')
    if (!svg) return
    var nodes = all('.map-node')
    if (!nodes.length) return               // 节点还没渲染出来

    started = true
    injectCss()
    lock()

    var T = 320                              // 起步

    // 1. 外框
    T = step(all('.map-frame-outer, .map-frame-inner'), T, 260)
    T += 200

    // 2. 省界 + 省名（省名一次一批，不要 17 个逐个，太啰嗦）
    step(all('.map-province'), T, 0)
    T = step(all('.map-prov-name'), T + 420, 55)
    T += 240

    // 3. 地形：基础地形 → 河流/山脉 → 城市点
    T = step(all('.map-base, .map-base-name'), T, 120)
    T += 180
    T = step(all('.map-river, .map-mountain'), T, 110)
    T += 160
    T = step(all('.map-city'), T, 22)
    T += 260

    // 4. 态势：合围区 / 封锁线 / 箭头 / 友军路线
    T = step(all('.map-enemy-zone'), T, 180)
    T = step(all('.map-enemy-line, .map-enemy-name'), T + 120, 90)
    T = step(all('.map-enemy-arrow, .map-route-ally'), T + 180, 110)
    T += 260

    // 5. 主路线：逐条画出
    var routes = all('.map-route-depth3, .map-route-depth2, .map-route-depth, .map-route, .map-route-gold')
    routes.forEach(function (r) {
      r.classList.add('map-route-anim')
      var len = 1
      try { len = r.getTotalLength ? r.getTotalLength() : 1 } catch (e) { len = 1 }
      r.style.strokeDasharray = len + ' ' + len
      r.style.strokeDashoffset = len
    })
    routes.forEach(function (r, i) {
      setTimeout(function () {
        var len = 1
        try { len = r.getTotalLength ? r.getTotalLength() : 1 } catch (e) { len = 1 }
        r.style.transition = 'stroke-dashoffset 1.15s linear, opacity .3s'
        r.style.opacity = '1'
        r.style.strokeDashoffset = '0'
      }, T + i * 220)
    })
    T += routes.length * 220 + 1150 + 220

    // 6. 11 个节点：先圆点后标签，每个间隔 420ms
    nodes.forEach(function (g, i) {
      var at = T + i * 420
      setTimeout(function () { g.classList.add('map-on') }, at)
      // 节点内部的标签稍微晚一点
      var label = g.querySelector('.map-label, .map-num')
      if (label) setTimeout(function () { label.style.opacity = '1'; label.style.transition = 'opacity .35s' }, at + 220)
    })
    T += nodes.length * 420 + 500

    // 7. 天气 / 星火
    step(all('.map-spark, .wvx-cloud, .wvx-rain'), T, 190)

    window.__MAPBUILD_TOTAL__ = T + 900
  }

  function boot() {
    injectCss()
    lock()
    setup()
    if (!started) {
      var ob = new MutationObserver(function () {
        injectCss(); lock(); setup()
        if (started) ob.disconnect()
      })
      ob.observe(document.documentElement || document, { childList: true, subtree: true })
      setTimeout(function () { injectCss(); lock(); setup(); ob.disconnect() }, 3200)
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
