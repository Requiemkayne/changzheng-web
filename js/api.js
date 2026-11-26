/**
 * 数据访问统一层 —— 视图只通过本层取数（与 miniprogram/utils/api.js 同构）
 *
 * USE_MOCK=true  → 本地 mock 数据 + localStorage 进度（双击 index.html 即可运行）
 * USE_MOCK=false → 后端接口（node server/server.js 启动，需通过 http:// 访问）
 *
 * 视图代码对两种模式零感知。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./config'),
      require('./progress'),
      require('./mock/nodes'),
      require('./mock/questions')
    )
  } else {
    root.CZ_API = factory(root.CZ_CONFIG, root.CZ_PROGRESS, root.CZ_MOCK_NODES, root.CZ_MOCK_QUESTIONS)
  }
})(typeof self !== 'undefined' ? self : this, function (config, progressUtil, mockNodes, mockQuestionsDoc) {

  const STORAGE_PROGRESS = 'cz_progress'
  const STORAGE_CHECKINS = 'cz_checkins'
  const STORAGE_TOKEN = 'cz_token'
  const STORAGE_GUEST = 'cz_guest'

  const REQUEST_TIMEOUT = 10000    // 请求超时（ms）
  const DEFAULT_PASS_SCORE = 60    // meta 缺 passScore 时的回落值

  // 答案题库：mock 模式下按需加载（见 ensureQuestions）。
  // 首屏不再注入整包题库，避免页面源码里直接看到全部题目与答案。
  let mockQuestions = mockQuestionsDoc || []
  let questionsReady = !!mockQuestionsDoc
  let questionsLoading = null

  /** 取题库（mock 模式首次取题/交卷时触发；http 模式不会走到这里） */
  function ensureQuestions() {
    if (questionsReady) return Promise.resolve(mockQuestions)
    if (questionsLoading) return questionsLoading
    questionsLoading = new Promise(resolve => {
      // file:// 场景由 loader.js 同步注入，直接读全局即可
      if (mockQuestionsDoc && mockQuestionsDoc.length) {
        mockQuestions = mockQuestionsDoc
        questionsReady = true
        resolve(mockQuestions)
        return
      }
      var proto2 = (typeof location !== 'undefined' && location.protocol) || ''
      if (typeof document === 'undefined' || proto2 === 'file:') {
        // 没有 fetch 能力：��能返回空数组，调用方按「无题」处理
        questionsReady = true
        resolve(mockQuestions)
        return
      }
      const sc = document.createElement('script')
      sc.src = 'js/mock/questions.js'
      sc.onload = () => {
        const g = typeof self !== 'undefined' ? self : (typeof window !== 'undefined' ? window : {})
        mockQuestions = g.CZ_MOCK_QUESTIONS || []
        questionsReady = true
        resolve(mockQuestions)
      }
      sc.onerror = () => {
        questionsReady = true
        resolve(mockQuestions)
      }
      document.head.appendChild(sc)
    }).then(list => {
      questionsLoading = null
      return list
    })
    return questionsLoading
  }

  /* ================= 存储抽象（浏览器 localStorage；node 测试用内存兜底） ================= */

  const memStore = (function () {
    const m = {}
    return {
      getItem(k) { return k in m ? m[k] : null },
      setItem(k, v) { m[k] = String(v) },
      removeItem(k) { delete m[k] }
    }
  })()

  // 探测存储可用性：隐私模式/存储被禁用时 localStorage 存在但写入会抛异常
  let storeInst = null
  function store() {
    if (storeInst) return storeInst
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('__cz_probe__', '1')
        localStorage.removeItem('__cz_probe__')
        storeInst = localStorage
        return storeInst
      }
    } catch (e) { /* 落入内存兜底 */ }
    storeInst = memStore
    return storeInst
  }

  function storeGet(key) {
    try { return JSON.parse(store().getItem(key)) } catch (e) { return null }
  }

  function storeSet(key, val) {
    try { store().setItem(key, JSON.stringify(val)) } catch (e) { /* 内存兜底已可写，此处防御性忽略 */ }
  }

  function storeRemove(key) {
    try { store().removeItem(key) } catch (e) { /* 同上 */ }
  }

  /* ================= 内部工具 ================= */

  /* ---------- 会话令牌 ---------- */

  function getToken() {
    try {
      let t = store().getItem(STORAGE_TOKEN) || ''
      // 兼容旧版误存 JSON 引号格式（storeSet 曾 stringify token）
      if (t.length > 2 && t[0] === '"' && t[t.length - 1] === '"') t = t.slice(1, -1)
      return t
    } catch (e) { return '' }
  }

  function setToken(token) {
    // token 直接原样存（storeSet 会 JSON.stringify，读出会带引号导致服务端验签失败）
    if (token) {
      try { store().setItem(STORAGE_TOKEN, token) } catch (e) { /* 存储不可用忽略 */ }
    } else {
      storeRemove(STORAGE_TOKEN)
    }
  }

  /* ---------- 游客态（mock 模式专用） ---------- */

  /**
   * 静态托管（GitHub Pages / 双击 index.html）没有后端，账号体系不可用；
   * 此时用本地游客态代替登录态，避免登录页成为死胡同。
   */
  function isGuest() {
    // 游客 = 本地数据模式 + 没有登录令牌。
    // 早先靠 localStorage 里的 cz_guest 标记，现在「没登录就是游客」，
    // 打开网站即可体验全部功能，不需要再点一次「游客体验」。
    return !!(config.USE_MOCK && !getToken())
  }

  /**
   * 兼容旧链接：现在「没登录就是游客」，这个调用只是空操作。
   * 保留它是因为登录页里可能还有老按钮/老书签引用。
   */
  function guestLogin() {
    if (!config.USE_MOCK) return Promise.reject(new Error('当前已是后端模式，请直接登录'))
    return Promise.resolve({ ok: true, guest: true, user: { nickname: '游客' } })
  }

  /**
   * 是否已登录
   *   mock 模式 → 是否已进入游客体验（本地存储）
   *   http 模式 → 是否有会话令牌
   */
  function isLoggedIn() {
    return config.USE_MOCK ? isGuest() : !!getToken()
  }

  /** 统一错误构造：视图层按 err.code 分支（TIMEOUT / BAD_RESPONSE / 后端业务码） */
  function apiError(code, message) {
    const err = new Error(message)
    err.code = code
    return err
  }

  /**
   * 后端请求（USE_MOCK=false 时使用）
   * @param {string} path 接口路径（可带 query，如 'quiz?mode=node&code=x'）
   * @param {object} [data] 存在则 POST JSON，否则 GET
   */
  function http(path, data) {
    const opts = { method: data ? 'POST' : 'GET', headers: {} }
    if (data) {
      opts.headers['Content-Type'] = 'application/json'
      opts.body = JSON.stringify(data)
    }
    const token = getToken()
    if (token) opts.headers['Authorization'] = 'Bearer ' + token

    // 弱网兜底：超时中止请求并抛 TIMEOUT，避免永久转圈
    // （无 AbortController 的环境只抛错不中止，保证老浏览器不崩）
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
    if (controller) opts.signal = controller.signal
    let timer = null

    const timeoutPromise = new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        if (controller) {
          try { controller.abort() } catch (e) { /* 环境不支持中止，忽略 */ }
        }
        reject(apiError('TIMEOUT', '网络超时，请稍后重试'))
      }, REQUEST_TIMEOUT)
    })

    const reqPromise = Promise.resolve()
      .then(() => fetch(config.API_BASE + '/api/' + path, opts))
      .then(res => {
        // 后端/反代返回 HTML 错误页时 res.json() 抛 "Unexpected token '<'"，统一转 BAD_RESPONSE
        return res.json()
          .catch(() => { throw apiError('BAD_RESPONSE', '服务器返回异常，请稍后重试') })
          .then(body => {
            if (!body || typeof body !== 'object') {
              throw apiError('BAD_RESPONSE', '服务器返回异常，请稍后重试')
            }
            if (!res.ok || body.ok === false) {
              const err = new Error(body.message || ('请求失败（' + res.status + '）'))
              err.code = body.error || ''
              err.status = res.status
              // 401 不一定等于「会话失效」：登录密码错（BAD_CREDENTIALS）、
              // 改密码时旧密码错（BAD_OLD_PASSWORD）都是业务校验失败。
              // 只有鉴权类错误码才做全局登出，否则会把正在改密码/登录的人踢回登录页。
              const AUTH_FAIL_CODES = { AUTH_REQUIRED: 1, UNAUTHORIZED: 1, SESSION_EXPIRED: 1, TOKEN_INVALID: 1 }
              const isAuthEndpoint = /^(login|register)$/.test(String(path || '').split('?')[0])
              // 再加一条：本来就没令牌（游客）时的 401 不是「会话失效」，
              // 不该触发全局登出与页面重载，否则游客一进需要登录的页面就被打回重载。
              const sessionExpired = res.status === 401 &&
                !isAuthEndpoint &&
                (AUTH_FAIL_CODES[err.code] === 1 || !err.code) &&
                !!getToken()
              if (sessionExpired) {
                setToken('') // 令牌失效，本地登出
                if (typeof window !== 'undefined') {
                  window.dispatchEvent(new CustomEvent('cz:unauthorized'))
                }
              }
              throw err
            }
            return body
          })
      })

    return Promise.race([reqPromise, timeoutPromise]).finally(() => { clearTimeout(timer) })
  }

  function getConfigDoc() {
    if (config.USE_MOCK) {
      return {
        _id: 'global',
        sequentialUnlock: false,
        requireReadBeforeCheckin: true,
        defaultPassScore: 60,
    // 毕业不看单独考试，而看 11 个节点答题的平均分是否达到这条线
    graduation: { passScore: 70 },
        finalExam: { questionCount: 10, passScore: 60, timeoutMs: 3 * 60 * 1000, title: '综合练习' },
        theme: { primary: '#C8102E', gold: '#D4A017' }
      }
    }
    return http('config').then(r => r.config)
  }

  function cacheGet(key, fetchFn) {
    const now = Date.now()
    const cached = storeGet('cz_web_cache_' + key)
    if (cached && now - cached.time < config.CACHE_TTL) {
      return Promise.resolve(cached.data)
    }
    return Promise.resolve(fetchFn()).then(data => {
      storeSet('cz_web_cache_' + key, { time: now, data })
      return data
    })
  }

  /* ================= 内容读取 ================= */

  /** 全局配置 */
  function getConfig() {
    return cacheGet('config', getConfigDoc)
  }

  /** 全部节点，按 order 排序，仅 published */
  function getNodes() {
    if (config.USE_MOCK) {
      const list = mockNodes
        .filter(n => n.status === 'published')
        .sort((a, b) => a.order - b.order)
      return Promise.resolve(list)
    }
    return http('nodes').then(r => r.nodes)
  }

  /**
   * 全站统计（公开接口，未登录也能取）。
   *
   *   students  学生总数（active）
   *   passed    11 个节点答题全部通过的人数 —— 首页「通关」一栏用这个
   *   graduated 已毕业人数（保留给别的页面）
   *
   * 首页那一栏展示的是全站整体进度，而不是「当前账号通关了没有」——
   * 一个人通关在 846 人的名单里几乎没有信息量。
   *
   * 统计是公开数据，跟排行榜一样：只要后端可达就直连，
   * 不因为「游客本地模式的 USE_MOCK」而给 0 —— 否则未登录访客永远看到「—」。
   */
  function getStats() {
    if (!canReachBackend()) {
      return Promise.resolve({ ok: true, students: 0, passed: 0, graduated: 0, mock: true })
    }
    return http('stats')
      .then(r => ({
        ok: true,
        students: Number(r.students) || 0,
        passed: Number(r.passed) || 0,
        graduated: Number(r.graduated) || 0,
        nodeCount: Number(r.nodeCount) || 0
      }))
      .catch(() => ({ ok: true, students: 0, passed: 0, graduated: 0 }))
  }

  /** 单个节点 */
  function getNode(code) {
    if (config.USE_MOCK) {
      const node = mockNodes.find(n => n.code === code)
      return Promise.resolve(node || null)
    }
    return http('nodes').then(r => (r.nodes || []).find(n => n.code === code) || null)
  }

  /* ================= 用户进度 ================= */

  function emptyProgress() {
    return {
      checkins: {},
      quizScores: {},
      finalExam: { attempts: 0, best: 0, passed: false, lastTime: null },
      stats: { correctCount: 0, totalCount: 0 }
    }
  }

  function mockProgress() {
    return storeGet(STORAGE_PROGRESS) || emptyProgress()
  }

  function saveMockProgress(p) {
    storeSet(STORAGE_PROGRESS, p)
  }

  /** 当前用户进度（不存在返回空结构，不报错；未登录返回空结构，游客可浏览） */
  /**
 * 提交「忘记密码」申请（免登录）。
 * 老师会在管理端看到申请，重置后密码统一回到 111111。
 */
function forgotPassword(username, note) {
  if (config.USE_MOCK) return Promise.reject(apiError('MOCK_MODE', '当前是游客体验模式，不需要找回密码'))
  return http('password/forgot', { username: username, note: note || '' })
}

function getProgress() {
    if (config.USE_MOCK) {
      return Promise.resolve(mockProgress())
    }
    return http('progress').then(r => r.progress || emptyProgress())
  }

  /** 打卡流水（我的页足迹时间线，按时间倒序） */
  function getCheckins() {
    if (config.USE_MOCK) {
      return Promise.resolve(storeGet(STORAGE_CHECKINS) || [])
    }
    return http('checkins').then(r => r.checkins || [])
  }

  /** 保存昵称 */
  function saveNickname(nickname) {
    if (config.USE_MOCK) {
      const p = mockProgress()
      p.nickname = nickname
      saveMockProgress(p)
      return Promise.resolve({ ok: true, nickname })
    }
    return http('profile', { nickname })
  }

  /* ================= 账号（USE_MOCK=false 时使用） ================= */

  /** 注册：成功自动保存令牌 */
  function register(username, password, nickname) {
    return http('register', { username, password, nickname }).then(r => {
      setToken(r.token)
      return r
    })
  }

  /** 登录：成功自动保存令牌 */
  function login(username, password) {
    return http('login', { username, password }).then(r => {
      setToken(r.token)
      return r
    })
  }

  /**
   * 退出：吊销服务端会话 + 清本地令牌，并把本机的游客进度一起清掉。
   * 用户要求「退出后重新登录数据不会保存」——这里指游客那份本地数据：
   * 退出时一并删除，下次进来不会带着上一轮的游客成绩。
   */
  function logout() {
    const clearLocal = () => {
      storeRemove(STORAGE_GUEST)
      storeRemove(STORAGE_PROGRESS)
      storeRemove(STORAGE_CHECKINS)
      try { storeRemove(STORAGE_CONTESTS) } catch (e) { /* 常量在后面定义，忽略 */ }
    }
    if (config.USE_MOCK) {
      clearLocal()
      return Promise.resolve({ ok: true })
    }
    return http('logout', {}).catch(() => ({ ok: true })).then(r => {
      setToken('')
      clearLocal()
      return r
    })
  }

  /** 清掉本机游客数据（登录成功后调用，避免游客成绩串到正式账号） */
  function clearGuestData() {
    storeRemove(STORAGE_GUEST)
    storeRemove(STORAGE_PROGRESS)
    storeRemove(STORAGE_CHECKINS)
  }

  /** 当前学生名单信息（学号 / 姓名 / 班级），未登记时返回 null */
  function getMyStudent() {
    if (config.USE_MOCK) return Promise.resolve(null)
    return http('my/student').then(r => r.student || null).catch(() => null)
  }

  /** 我的找回密码申请及处理结果（消息中心用） */
  function getPasswordRequests() {
    if (config.USE_MOCK) return Promise.resolve([])
    return http('my/password-requests').then(r => r.items || [])
  }

  /**
   * 我的留言及审核状态。
   *
   * 主路径：按登录学号服务端查（GET /api/comments/by-student），
   *   主站反带登录态注入 x-cz-no，换设备、清缓存都还能看到自己的留言。
   * 兜底：未登录或接口不可用时，退回旧的浏览器令牌方式
   *   localStorage['tl-comments-own'] = { 留言id: token }，逐个 token 拼给后端做 IN 查询。
   * 两者都返回 { id, name, nickname, text, ts, status, auditedAt, deletedAt, page }，
   * status ∈ pending | approved | rejected | deleted。
   */
  function getMyComments() {
    if (config.USE_MOCK) return Promise.resolve([])
    if (isGuest()) return Promise.resolve([])
    return http('comments/by-student')
      .then(r => (r && r.items) || [])
      .catch(() => getMyCommentsByOwner())
  }

  /** 旧路径：按浏览器里存的归属令牌查（离线/无登录态时兜底） */
  function getMyCommentsByOwner() {
    let tokens = []
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('tl-comments-own') : ''
      if (raw) {
        const map = JSON.parse(raw)
        if (map && typeof map === 'object') {
          tokens = Object.keys(map).map(k => map[k]).filter(t => typeof t === 'string' && t.length >= 16)
        }
      }
    } catch (e) { tokens = [] }
    tokens = Array.from(new Set(tokens))
    if (!tokens.length) return Promise.resolve([])
    return http('comments/mine?owner=' + encodeURIComponent(tokens.join(',')))
      .then(r => r.items || [])
      .catch(() => [])
  }

  /**
   * 学生自助改密码：需要旧密码，成功后当前会话保持登录。
   * mock 模式（游客体验）没有账号密码，直接拒绝并给可读原因。
   */
  function changePassword(oldPassword, newPassword) {
    if (config.USE_MOCK) {
      return Promise.reject(apiError('MOCK_MODE', '游客体验模式没有账号密码'))
    }
    return http('password/change', { oldPassword, newPassword })
  }

  /** 当前用户信息（未登录抛 AUTH_REQUIRED） */
  function me() {
    // 游客（本地数据模式）没有服务端账号：直接拒绝，不发请求。
    // 否则游客模式下调用 me() 会拿到 401 → 触发 cz:unauthorized →
    // router 重载页面 → 再调 me() → 再 401 ……无限循环把页面卡死。
    if (config.USE_MOCK) return Promise.reject(apiError('GUEST_MODE', '游客模式没有账号信息'))
    return http('me').then(r => r.user)
  }

  /* ================= 核心链路（后端 / mock 同构） ================= */

  /**
   * 打卡
   * @returns {Promise<{ok, error?, progress, alreadyChecked}>}
   */
  function checkin(code) {
    if (config.USE_MOCK) {
      return getConfig().then(cfg => {
        return getNodes().then(nodes => {
          const p = mockProgress()
          const states = progressUtil.computeStates(nodes, p, cfg)
          const st = states.byCode[code]
          if (!st) return { ok: false, error: 'NODE_NOT_FOUND' }
          if (st.state === 'locked') return { ok: false, error: 'PREV_NOT_CHECKED_IN' }
          if (st.state === 'checkedIn' || st.state === 'quizPassed') {
            return { ok: true, alreadyChecked: true, progress: p }
          }
          // 写入进度
          p.checkins[code] = Date.now()
          p.updatedAt = Date.now()
          saveMockProgress(p)
          // 写入流水
          const node = nodes.find(n => n.code === code)
          const flow = storeGet(STORAGE_CHECKINS) || []
          flow.unshift({ _id: 'mock-' + Date.now(), nodeCode: code, nodeName: node.name, order: node.order, time: Date.now() })
          storeSet(STORAGE_CHECKINS, flow)
          return { ok: true, alreadyChecked: false, progress: p }
        })
      })
    }
    return http('checkin', { code })
  }

  /**
   * 节点通关分：唯一来源是节点 meta（node.quiz.passScore）
   * 只有 meta 确实缺该字段时才回落 DEFAULT_PASS_SCORE，避免前后端配置不一致
   */
  function nodePassScore(node) {
    const v = node && node.quiz ? node.quiz.passScore : undefined
    return typeof v === 'number' && isFinite(v) ? v : DEFAULT_PASS_SCORE
  }

  /** 毕业考通关分：唯一来源是 config.finalExam.passScore，缺字段才回落 */
  function finalPassScore(cfg) {
    const v = cfg && cfg.finalExam ? cfg.finalExam.passScore : undefined
    return typeof v === 'number' && isFinite(v) ? v : DEFAULT_PASS_SCORE
  }

  /**
   * 取题（答案不下发；解锁校验与后端一致）
   * @returns {Promise<{ok, error?, meta, questions}>}
   */
  function getQuiz(mode, code) {
    if (config.USE_MOCK) {
      return ensureQuestions().then(() => getConfig()).then(cfg => {
        return getNodes().then(nodes => {
          const p = mockProgress()
          const states = progressUtil.computeStates(nodes, p, cfg)
          // 解锁校验
          if (mode === 'node') {
            const st = states.byCode[code]
            if (!st) return { ok: false, error: 'NODE_NOT_FOUND' }
            if (st.state === 'locked') return { ok: false, error: 'PREV_NOT_CHECKED_IN' }
            if (st.state === 'open') return { ok: false, error: 'NOT_CHECKED_IN' }
            const node = nodes.find(n => n.code === code)
            const qs = mockQuestions.filter(q => q.nodeCode === code && q.status === 'published')
            const passScore = nodePassScore(node)
            return {
              ok: true,
              meta: {
                title: node.name + ' · 答题关卡',
                subtitle: '共' + qs.length + '题，答对 ' + Math.ceil(qs.length * passScore / 100) + ' 题即通关',
                questionCount: qs.length,
                passScore
              },
              questions: stripAnswers(qs)
            }
          }
          // mode === final
          // 游客（未登录）直接可练：不要求先打卡全部 11 个节点；
          // 登录用户仍按后端规则「全部打卡后才解锁」。
          const guestNow = isGuest()
          if (states.finalState === 'locked' && !guestNow) {
            return { ok: false, error: 'NOT_ALL_CHECKED_IN' }
          }
          // 题目来源改为 11 个节点的关卡题（覆盖全部知识点），不再用 final 占位题
          const pool = mockQuestions.filter(q => q.nodeCode !== 'final' && q.status === 'published')
          const n = Math.min(cfg.finalExam.questionCount, pool.length)
          const picked = pickAcrossNodes(pool, n)
          const passScore = finalPassScore(cfg)
          return {
            ok: true,
            meta: {
              title: cfg.finalExam.title,
              subtitle: '随机抽取 ' + n + ' 道节点题 · 限时 ' + Math.round((cfg.finalExam.timeoutMs || 180000) / 60000) + ' 分钟 · 成绩不计入毕业',
              questionCount: n,
              passScore: passScore,
              timeoutMs: cfg.finalExam.timeoutMs || 0
            },
            questions: stripAnswers(picked)
          }
        })
      })
    }
    return http('quiz?mode=' + encodeURIComponent(mode) + '&code=' + encodeURIComponent(code || ''))
  }

  /**
   * 提交答题（判分逻辑与后端同构）
   * @param answers [{id, answer:[下标]}]
   */
  function submitQuiz(mode, code, answers) {
    if (config.USE_MOCK) {
      return ensureQuestions().then(() => getConfig()).then(cfg => {
        return getNodes().then(nodes => {
          const p = mockProgress()
          const states = progressUtil.computeStates(nodes, p, cfg)
          if (mode === 'node' && !['checkedIn', 'quizPassed'].includes(states.byCode[code] && states.byCode[code].state)) {
            return { ok: false, error: 'NOT_CHECKED_IN' }
          }
          if (mode === 'final' && states.finalState === 'locked') {
            return { ok: false, error: 'NOT_ALL_CHECKED_IN' }
          }
          // 判分
          const results = answers.map(a => {
            const q = mockQuestions.find(x => x._id === a.id)
            const correct = q && sameSet(q.answer, a.answer)
            return {
              id: a.id, correct: !!correct,
              question: q ? q.question : '', options: q ? q.options : [],
              correctAnswer: q ? q.answer : [], explanation: q ? q.explanation : ''
            }
          })
          const correctCount = results.filter(r => r.correct).length
          const total = results.length || 1
          const score = Math.round(correctCount / total * 100)
          // 通关分与 getQuiz 下发的 meta.passScore 同源，配置改动前后端一致
          const passScore = mode === 'final'
            ? finalPassScore(cfg)
            : nodePassScore(nodes.find(n => n.code === code))
          const passed = score >= passScore
          // 学习统计累计（兼容旧数据无 stats 字段）
          p.stats = p.stats || { correctCount: 0, totalCount: 0 }
          p.stats.correctCount += correctCount
          p.stats.totalCount += total
          // 写成绩
          if (mode === 'final') {
            p.finalExam.attempts = (p.finalExam.attempts || 0) + 1
            p.finalExam.best = Math.max(p.finalExam.best || 0, score)
            // 练习成绩不参与毕业判定（毕业看 11 个节点平均分）
            p.finalExam.lastTime = Date.now()
          } else {
            const prev = p.quizScores[code] || { attempts: 0, best: 0, passed: false, lastTime: 0 }
            p.quizScores[code] = {
              attempts: prev.attempts + 1,
              best: Math.max(prev.best, score),
              passed: prev.passed || passed,
              lastTime: Date.now()
            }
          }
          p.updatedAt = Date.now()
          saveMockProgress(p)
          return {
            ok: true, score, passed, correctCount, total,
            results, best: mode === 'final' ? p.finalExam.best : p.quizScores[code].best,
            attempts: mode === 'final' ? p.finalExam.attempts : p.quizScores[code].attempts,
            isFinalPassed: mode === 'final' && passed
          }
        })
      })
    }
    return http('quiz/submit', { mode, code, answers })
  }

  /* ================= 竞赛（毕业解锁；mock 模式本地单机可玩） ================= */

  const STORAGE_CONTESTS = 'cz_contests'

  function contestRules() {
    return { questionCount: 10, pointsPerQuestion: 5, fullScore: 50, title: '长征知识竞赛' }
  }

  function mockContests() {
    return storeGet(STORAGE_CONTESTS) || []
  }

  /**
   * 清空竞赛记录（重置进度时调用）
   * mock：清除本地竞赛记录，竞赛成绩/排行榜随之归零
   * http：成绩在服务端，本地无缓存需要清理，不发网络请求
   */
  function clearContestRecords() {
    if (config.USE_MOCK) storeRemove(STORAGE_CONTESTS)
    return Promise.resolve({ ok: true })
  }

  function mockContestStats() {
    const done = mockContests().filter(c => c.status === 'done')
    return {
      plays: done.length,
      totalScore: done.reduce((s, c) => s + c.score, 0),
      bestScore: done.reduce((s, c) => Math.max(s, c.score), 0)
    }
  }

  /** 竞赛状态（解锁 / 我的成绩 / 题库规模） */
  function contestStatus() {
    if (config.USE_MOCK) {
      return ensureQuestions().then(() => getConfig()).then(cfg => {
        return getNodes().then(nodes => {
          const p = mockProgress()
          const states = progressUtil.computeStates(nodes, p, cfg)
          const graduated = states.finalState === 'passed'
          // 游客（未登录）直接可赛：不要求先答完 11 个节点。
          // 登录用户（http 模式）仍按后端规则「毕业才解锁」，这里只影响 mock/游客分支。
          const isGuestNow = isGuest()
          return {
            ok: true,
            graduated: graduated,
            canStart: graduated || isGuestNow,
            guest: isGuestNow,
            rules: contestRules(),
            myStats: mockContestStats(),
            bankCount: mockQuestions.filter(q => q.status === 'published').length
          }
        })
      })
    }
    return http('contest/status')
  }

  /** 开场：毕业校验 → 抽 20 题（无答案） */
  function contestStart() {
    if (config.USE_MOCK) {
      return contestStatus().then(st => {
        // 游客（未登录）跳过毕业校验；登录用户仍要求毕业
        const allowed = st.ok && (st.canStart || st.graduated)
        if (!allowed) return { ok: false, error: 'NOT_GRADUATED' }
        // 竞赛只抽节点关卡题（final 池已废弃，毕业考也从节点题抽）
        const pool = mockQuestions.filter(q => q.status === 'published' && q.nodeCode !== 'final')
        const n = Math.min(contestRules().questionCount, pool.length)
        const picked = shuffle(pool).slice(0, n)
        const contestId = Date.now()
        storeSet(STORAGE_CONTESTS, mockContests().concat([{ id: contestId, status: 'in_progress', questions: picked, createdAt: Date.now() }]))
        return {
          ok: true, contestId,
          meta: { title: contestRules().title, subtitle: '共 ' + n + ' 题 · 每题 5 分 · 满分 ' + (n * 5) + ' · 限时 30 分钟', questionCount: n, timeoutMs: 30 * 60 * 1000 },
          questions: stripAnswers(picked)
        }
      })
    }
    return http('contest/start', {})
  }

  /**
   * 申请毕业：不再单独答题，直接读 11 个节点答题的平均分判定。
   * mock 分支本地算，http 分支交给 /api/graduate。
   */
  function graduate() {
    if (!config.USE_MOCK) return http('graduate', {})
    return Promise.all([getConfig(), getNodes()]).then(([cfg, nodes]) => {
      const p = mockProgress()
      const states = progressUtil.computeStates(nodes, p, cfg)
      const grad = states.graduation || { avgScore: 0, passScore: 70, ready: false }
      if (states.finalState === 'locked') {
        return { ok: false, error: 'NOT_ALL_CHECKED_IN', message: '还有节点没有打卡，先走完全程再来申请' }
      }
      if (!grad.ready) {
        return {
          ok: false, error: 'SCORE_NOT_ENOUGH',
          message: '节点答题平均分 ' + grad.avgScore + ' 分，未达到毕业线 ' + grad.passScore + ' 分',
          avgScore: grad.avgScore, passScore: grad.passScore
        }
      }
      if (!p.finalExam) p.finalExam = { attempts: 0, best: 0, passed: false, lastTime: null }
      if (!p.finalExam.passed) {
        p.finalExam.passed = true
        p.finalExam.best = Math.max(p.finalExam.best || 0, grad.avgScore)
        p.finalExam.lastTime = Date.now()
        saveMockProgress(p)
      }
      return {
        ok: true, graduated: true,
        avgScore: grad.avgScore, passScore: grad.passScore,
        allPassed: states.passedCount === states.total,
        checkedCount: states.checkedCount, total: states.total
      }
    })
  }

  /** 交卷：判分 + 落库（mock 写 localStorage） */
  function contestSubmit(contestId, answers, durationMs) {
    if (config.USE_MOCK) {
      const list = mockContests()
      const c = list.find(x => x.id === contestId)
      if (!c || c.status !== 'in_progress') return Promise.resolve({ ok: false, error: 'CONTEST_NOT_FOUND' })
      const results = (answers || []).map(a => {
        const q = c.questions.find(x => x._id === a.id)
        const correct = q && sameSet(q.answer, a.answer)
        return {
          id: a.id, correct: !!correct,
          question: q ? q.question : '', options: q ? q.options : [],
          correctAnswer: q ? q.answer : [], explanation: q ? q.explanation : ''
        }
      })
      const correctCount = results.filter(r => r.correct).length
      const total = results.length || 1
      c.status = 'done'
      c.score = correctCount * contestRules().pointsPerQuestion
      c.correct = correctCount
      c.total = total
      c.durationMs = durationMs || 0
      c.answers = answers
      storeSet(STORAGE_CONTESTS, list)
      return Promise.resolve({ ok: true, score: c.score, correctCount, total, results, myStats: mockContestStats() })
    }
    return http('contest/submit', { contestId, answers, durationMs })
  }

  /* ================= 排行榜公共能力 ================= */

  /**
   * 排行榜是**公开接口**：后端对未登录也返回全站榜。
   *
   * 但 config.js 的游客模式会在「没有登录令牌」时把 USE_MOCK 置真，
   * 于是榜单也跟着走本地数据 —— 线上未登录用户只能看到一片空榜。
   * 所以这里单独判断「后端是否可达」：只要页面是 http(s) 打开的
   * （不是 file:// 双击、也不是 GitHub Pages），就直连后端拿真榜；
   * 请求失败（比如本地静态服务没起后端）再退回本地数据。
   */
  function canReachBackend() {
    if (typeof location === 'undefined') return false
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return false
    if (/\.github\.io$/.test(location.hostname)) return false
    return true
  }

  /**
   * 排行榜：total 累计总分 / best 单场最佳
   *
   * 后端可达时对所有人（含未登录）返回全站榜；纯静态环境才用本机成绩。
   */
  function contestLeaderboard(type) {
    const t = type === 'best' ? 'best' : 'total'
    const localBoard = () => {
      const done = mockContests().filter(c => c.status === 'done')
      const score = t === 'best'
        ? done.reduce((s, c) => Math.max(s, c.score), 0)
        : done.reduce((s, c) => s + c.score, 0)
      const p = mockProgress()
      const name = p.nickname || '我'
      return {
        ok: true, type: t,
        list: done.length ? [{ rank: 1, name, score, plays: done.length }] : [],
        myRank: done.length ? 1 : null
      }
    }
    if (!canReachBackend()) return Promise.resolve(localBoard())
    return http('contest/leaderboard?type=' + t).catch(() => localBoard())
  }

  /* ================= 答题挑战总分榜（11 节点 best 合计；mock 本机单用户） ================= */

  /**
   * 总分榜：正式录入学生的节点答题 best 之和
   * @param {{limit?:number, offset?:number}} [opts] 分页（前端「加载更多」用）
   */
  function challengeLeaderboard(opts) {
    const o = opts || {}
    const limit = Math.max(1, Math.min(200, Number(o.limit) || 50))
    const offset = Math.max(0, Number(o.offset) || 0)

    // 纯静态环境：用本机成绩拼一个「单人榜」
    const localBoard = () => getConfig().then(cfg => getNodes()).then(nodes => {
      const p = mockProgress()
      let total = 0
      let completed = 0
      nodes.forEach(n => {
        const q = p.quizScores && p.quizScores[n.code]
        if (q && q.best > 0) total += q.best
        if (q && q.passed) completed++
      })
      const name = p.nickname || '我'
      const list = (total > 0 || completed > 0)
        ? [{ rank: 1, userId: 'me', name, total, completed }]
        : []
      return { ok: true, list, total: list.length, offset: 0, limit: 50, hasMore: false, myRank: list.length ? 1 : null, myId: list.length ? 'me' : null }
    })

    if (!canReachBackend()) return localBoard()
    return http('challenge/leaderboard?limit=' + limit + '&offset=' + offset).catch(() => localBoard())
  }

  /**
   * 单节点成绩排行：某个节点的答题 best 排名（节点详情页「本节点排行」按钮用）
   * 与总分榜同口径，只统计正式录入的学生（demo / admin 不进榜）。
   * @param {string} code 节点 code
   * @param {{limit?:number, offset?:number}} [opts]
   */
  function nodeLeaderboard(code, opts) {
    const o = opts || {}
    const limit = Math.max(1, Math.min(200, Number(o.limit) || 50))
    const offset = Math.max(0, Number(o.offset) || 0)

    const localBoard = () => Promise.resolve().then(() => {
      const p = mockProgress()
      const q = p.quizScores && p.quizScores[code]
      const best = q && q.best > 0 ? q.best : 0
      const list = best > 0
        ? [{ rank: 1, userId: 'me', name: p.nickname || '我', best, passed: !!q.passed, attempts: q.attempts || 0 }]
        : []
      return { ok: true, code, list, total: list.length, offset: 0, limit: 50, hasMore: false, myRank: list.length ? 1 : null, myBest: list.length ? best : null, myId: list.length ? 'me' : null }
    })

    if (!canReachBackend()) return localBoard()
    return http('node/leaderboard?code=' + encodeURIComponent(code) + '&limit=' + limit + '&offset=' + offset)
      .catch(() => localBoard())
  }

  /* ================= 题目工具 ================= */

  function stripAnswers(qs) {
    return qs.map(q => ({ id: q._id, type: q.type, question: q.question, options: q.options }))
  }

  function sameSet(a, b) {
    if (!a || !b || a.length !== b.length) return false
    const sa = [...a].sort()
    const sb = [...b].sort()
    return sa.every((v, i) => v === sb[i])
  }

  function shuffle(arr) {
    const a = [...arr]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }

/**
 * 毕业考抽题：从 11 个节点的题目里抽，先保证每个节点各出 1 题（覆盖广度），
 * 不够再随机补 —— 这样每次点开都是不同组合，也不会连着抽到同一节点的题。
 */
  function pickAcrossNodes(pool, n) {
  const byNode = {}
  pool.forEach(q => {
    const k = q.nodeCode || 'other'
    ;(byNode[k] = byNode[k] || []).push(q)
  })
  const codes = shuffle(Object.keys(byNode))
  const out = []
  for (let i = 0; i < codes.length && out.length < n; i++) {
    out.push(shuffle(byNode[codes[i]])[0])
  }
  if (out.length < n) {
    const used = {}
    out.forEach(q => { used[q._id || q.id] = 1 })
    const rest = shuffle(pool.filter(q => !used[q._id || q.id]))
    let k = 0
    while (out.length < n && k < rest.length) out.push(rest[k++])
  }
  return shuffle(out)
}


  return {
    getConfig,
    getNodes,
    getStats,
    getNode,
    forgotPassword,
  changePassword,
  getPasswordRequests,
  getMyStudent,
  getMyComments,
  getMyCommentsByOwner,
  getProgress,
    getCheckins,
    saveNickname,
    checkin,
    getQuiz,
    submitQuiz,
    graduate,
    register,
    login,
    logout,
    me,
    isLoggedIn,
    isGuest,
    guestLogin,
    contestStatus,
    contestStart,
    contestSubmit,
    contestLeaderboard,
    challengeLeaderboard,
    nodeLeaderboard,
    clearContestRecords
  }
})
