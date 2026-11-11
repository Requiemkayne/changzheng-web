/**
 * 网页版配置（与 miniprogram/config.js 同构）
 *
 * USE_MOCK 运行时判定（显式参数优先于自动判定）：
 *   ?mock=1 强制 mock / ?mock=0 强制后端（本地静态服务端口也适用，如 http://127.0.0.1:5500）
 *   自动判定：mock 模式 → file:// 双击打开 / GitHub Pages
 *             http 模式 → 通过 node server/server.js 访问（http://localhost:8088）
 *
 * 游客模式（本项目的主用法）：
 *   浏览器里**没有登录令牌**时，自动按本地数据跑（USE_MOCK=true）——
 *   打卡、答题、综合练习、知识竞赛、我的 全都能用，只是数据只存在这台设备，
 *   退出或换成登录账号后不会保留。登录成功后页面会重载，重新判定为后端模式。
 *   想强制走后端（调试 / 自动化）：?mock=0 或 ?http=1。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.CZ_CONFIG = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  let USE_MOCK = false

  // 仅浏览器环境探测；Node（server / test）按 false 处理
  if (typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search)
    const mockParam = q.get('mock')
    if (mockParam === '1') {
      USE_MOCK = true          // 显式强制 mock（优先于下面所有自动判定）
    } else if (mockParam === '0') {
      USE_MOCK = false         // 显式强制后端模式
    } else if (q.get('http') === '1') {
      USE_MOCK = false
    } else {
      // 静态托管环境（无后端）：file:// 或 GitHub Pages → mock
      USE_MOCK = location.protocol === 'file:' || /\.github\.io$/.test(location.hostname)
    }
  }

  // 有没有登录令牌：决定「本地数据」还是「后端数据」
  let HAS_TOKEN = false
  if (typeof localStorage !== 'undefined') {
    try { HAS_TOKEN = !!localStorage.getItem('cz_token') } catch (e) { /* 隐私模式等，按未登录处理 */ }
  }

  // 游客模式：没登录就直接用本地数据跑全站，不再把人拦在登录页
  // （?mock=0 / ?http=1 显式要求后端时不转，方便调试与自动化测试）
  // 必须要求 localStorage 存在：Node / vm 测试环境没有它，
  // 否则「127.0.0.1 默认走后端」这类既有契约会被误判成游客。
  if (typeof location !== 'undefined' && typeof localStorage !== 'undefined' && !USE_MOCK) {
    const q2 = new URLSearchParams(location.search)
    const forceBackend = q2.get('mock') === '0' || q2.get('http') === '1'
    if (!forceBackend && !HAS_TOKEN) USE_MOCK = true
  }

  return {
    USE_MOCK: USE_MOCK,
    API_BASE: '',            // 后端接口根地址（'' = 同源；后端部署他处时填 http://ip:port）
    CACHE_TTL: 10 * 60 * 1000,

    // 游客模式：本地数据 + 没有登录令牌。
    // 视图用它决定「我的」页显示游客身份、答题前弹不保存提示。
    GUEST: USE_MOCK && !HAS_TOKEN
  }
})
