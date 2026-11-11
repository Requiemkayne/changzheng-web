/**
 * hash 路由 + tabBar —— 小程序 5 页面在网页端的等价物
 *
 * 路由表：
 *   #/login           登录（http 模式未登录时的第一屏；mock 模式含游客体验入口）
 *   #/logout          退出（清会话 / 游客态后回 #/login）
 *   #/                 首页（路线时间轴）
 *   #/node/{code}      节点详情
 *   #/quiz/{mode}/{code}  答题（mode=node 需 code；mode=final 无 code）
 *   #/map              地图
 *   #/profile          我的
 *
 * 路由守卫：http 模式 + 未登录 → 一律重定向登录页（除 #/login 本身）
 *
 * 视图对象约定（views/*.js 挂到 CZ_VIEWS）：
 *   { mount(root, params) => 渲染并绑定事件；可返回清理函数（unmount 时调用） }
 */
;(function (root) {
  const VIEWS = root.CZ_VIEWS || (root.CZ_VIEWS = {})
  const config = root.CZ_CONFIG
  const api = root.CZ_API
  let currentView = null
  let currentCleanup = null

  const TAB_OF = { home: 'home', node: 'home', quiz: 'home', result: 'home', map: 'map', profile: 'profile', settings: 'profile', messages: 'profile', contest: 'profile', leaderboard: 'profile' }

  function parseHash() {
    const segs = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)
    if (!segs.length) return { name: 'home', params: {} }
    if (segs[0] === 'login') return { name: 'login', params: {} }
    if (segs[0] === 'logout') return { name: 'logout', params: {} }
    if (segs[0] === 'node' && segs[1]) return { name: 'node', params: { code: segs[1] } }
    if (segs[0] === 'quiz' && segs[1]) {
      return { name: 'quiz', params: { mode: segs[1], code: segs[2] || null } }
    }
    if (segs[0] === 'map') return { name: 'map', params: {} }
    if (segs[0] === 'result') return { name: 'result', params: {} }
    if (segs[0] === 'profile') return { name: 'profile', params: {} }
    if (segs[0] === 'settings') return { name: 'settings', params: {} }
    if (segs[0] === 'messages') return { name: 'messages', params: {} }
    if (segs[0] === 'contest') return { name: 'contest', params: {} }
    if (segs[0] === 'leaderboard') return { name: 'leaderboard', params: {} }
    if (segs[0] === 'journey') return { name: 'journey', params: {} }
    return { name: 'home', params: {} }
  }

  function updateTab(name) {
    document.querySelectorAll('#tabbar .tab').forEach(t => {
      t.classList.toggle('tab-active', t.dataset.tab === TAB_OF[name])
    })
  }

  // 首次体验：无打卡进度且未进入 → 欢迎页开场（?intro=0 调试跳过）
  function isFirstVisit() {
    if (new URLSearchParams(location.search).get('intro') === '0') return false
    if (!config.USE_MOCK) return !api.isLoggedIn()
    // mock 模式：游客体验已进入 → 不再回首场（否则登录页 → 首场 → 登录页会成环）
    if (api.isGuest()) return false
    try {
      const p = JSON.parse(localStorage.getItem('cz_progress') || 'null')
      return !(p && Object.keys(p.checkins || {}).length)
    } catch (e) { return true }
  }

  function render() {
    let { name, params } = parseHash()
    // 退出（#/logout）：清会话 / 本机游客数据后回登录页
    if (name === 'logout') {
      document.getElementById('tabbar').style.display = 'none'
      document.getElementById('app').innerHTML =
        '<div class="page-center">' + root.CZ_UI.icon('lantern', 'page-center-icon') + '<div>正在退出…</div></div>'
      api.logout().then(() => {
        root.CZ_UI.toast('已退出')
        // 先回首页再重载，避免重载后停在需要登录的页面（会再触发 401）
        location.hash = '#/'
        location.reload()
      })
      return
    }
    // 已登录（真账号，不是游客）还点「登录页」→ 直接回首页
    // 游客的 isLoggedIn() 也是 true（本地数据模式），不能用它判断，
    // 否则游客点「登录」会被弹回首页，永远进不去登录表单。
    if (name === 'login' && api.isLoggedIn() && !api.isGuest()) {
      name = 'home'
      params = {}
    }
    // 首次体验（打开即首页）→ 欢迎页开场
    if (name === 'home' && isFirstVisit()) {
      name = 'journey'
    }
    // 路由守卫：**不再拦截未登录**。
    // 没登录 = 游客模式（config.USE_MOCK 自动为 true，数据存本机），
    // 全站功能都能点，只在答题前提示「结果不保存」。「我的」页里有登录入口。
    // 想主动看登录页：任何地址加 ?login=1。
    const view = VIEWS[name]
    if (!view) {
      document.getElementById('app').innerHTML = '<div class="page-center">' + root.CZ_UI.icon('lantern', 'page-center-icon') + '<div>页面不存在</div></div>'
      return
    }
    if (currentCleanup) { try { currentCleanup() } catch (e) { console.error(e) } }
    currentView = name
    const cleanup = view.mount(document.getElementById('app'), params)
    currentCleanup = (typeof cleanup === 'function') ? cleanup : null
    // 登录页 / 滚动叙事页全屏无 tabBar；底部无 padding
    const fullscreen = name === 'login' || name === 'journey'
    document.getElementById('tabbar').style.display = fullscreen ? 'none' : 'flex'
    document.getElementById('app').classList.toggle('no-tab', fullscreen)
    updateTab(name)
    window.scrollTo(0, 0)
  }

  window.addEventListener('hashchange', render)
  window.addEventListener('DOMContentLoaded', render)

  // 会话失效/未登录（api.js 在 401 时派发）→ 引导去登录页
  // 401 只处理一次：避免「重载 → 某页再 401 → 再重载」的循环把页面卡死
  let unauthorizedReloaded = false
  window.addEventListener('cz:unauthorized', () => {
    if (unauthorizedReloaded) return
    unauthorizedReloaded = true
    if (root.CZ_UI) root.CZ_UI.toast('登录已失效，请重新登录')
    location.reload()
  })

  root.CZ_ROUTER = {
    go(path) { location.hash = path },
    back() { history.length > 1 ? history.back() : (location.hash = '#/') },
    refresh() { render() } // 强制重渲染（hash 未变化时 hashchange 不触发）
  }
})(typeof self !== 'undefined' ? self : this)
