/**
 * 首页 —— 路线时间轴（小程序 index 页的网页等价物）
 * 结构：进度 hero 卡 + 四阶段时间轴（状态色标/当前节点呼吸动画）+ 总结答题入口
 */
;(function (root) {
  const VIEWS = root.CZ_VIEWS || (root.CZ_VIEWS = {})
  const F = root.CZ_FORMAT
  const api = root.CZ_API
  const progressUtil = root.CZ_PROGRESS
  const UI = root.CZ_UI

  VIEWS.home = {
    mount(rootEl) {
      rootEl.innerHTML = '<div class="page-center">' + UI.icon('lantern', 'page-center-icon') + '<div>加载中…</div></div>'

      Promise.all([api.getConfig(), api.getNodes(), api.getProgress()])
        .then(([config, nodes, progress]) => {
          const states = progressUtil.computeStates(nodes, progress, config)
          render(rootEl, config, nodes, progress, states)
        })
        .catch(err => {
          console.error('首页加载失败', err)
          rootEl.innerHTML =
            '<div class="page-center">' + UI.icon('lantern', 'page-center-icon') + '<div>加载失败，请刷新重试</div>' +
            '<div style="font-size:12px;margin-top:6px">' + F.escapeHtml(err.message) + '</div></div>'
        })
    }
  }

  // 路线 Tab：行军路线（全部节点）/ 重要战役 / 历史事件
  const TABS = [
    { key: 'march', label: '行军路线' },
    { key: 'battle', label: '重要战役' },
    { key: 'event', label: '历史事件' }
  ]

  function filterNodes(nodes, key) {
    return key === 'march' ? nodes : nodes.filter(n => n.category === key)
  }

  function tlHtml(nodes, states) {
    let html = ''
    let lastStage = null
    nodes.forEach((node, i) => {
      const st = states.byCode[node.code]
      const isLast = i === nodes.length - 1
      if (node.stage !== lastStage) {
        lastStage = node.stage
        html += '<div class="tl-stage">' + F.escapeHtml(node.stage) + '</div>'
      }
      html += '<div class="tl">' + UI.nodeRowHTML(node, st, {
        current: st.state === 'open' && node.code === states.currentCode,
        isLast
      }) + '</div>'
    })
    return html
  }

  // 最近的「确实可滚动」的祖先容器；跳过 body/html（那等于滚整个窗口），
  // 没有这样的容器或容器高度为 0 → 返回 null，调用方什么都不做
  function scrollableAncestor(el) {
    for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const oy = getComputedStyle(p).overflowY
      if ((oy === 'auto' || oy === 'scroll') && p.clientHeight > 0 && p.scrollHeight > p.clientHeight) return p
    }
    return null
  }

  function render(rootEl, config, nodes, progress, states) {
    const graduated = states.finalState === 'passed'
    // 毕业入口只在「打完卡 + 节点平均分达标 + 尚未毕业」时出现；其余情况整块隐藏
    const grad = states.graduation || { avgScore: 0, passScore: 70, ready: false }
    const canGraduate = !graduated && states.finalState === 'open' && grad.ready

    const spirit = root.CZ_SPIRIT
    const ann = spirit ? spirit.anniversary : null

    let html =
      '<div class="page">' +
      '<div class="hero">' +
        (ann ? '<div class="hero-badge"><span class="hero-badge-line"></span>' + F.escapeHtml(ann.badge) + '<span class="hero-badge-line"></span></div>' : '') +
        '<div class="hero-star">' + UI.icon('star') + '</div>' +
        '<div class="hero-title">重走长征路</div>' +
        '<div class="hero-sub">' + (ann ? F.escapeHtml(ann.theme) : '十一个关键节点 · 传承长征精神') + '</div>' +
        '<div class="hero-stats">' +
          '<div class="hero-stat"><div class="hero-stat-num">' + states.checkedCount + '/' + states.total + '</div><div class="hero-stat-label">打卡节点</div></div>' +
          '<div class="hero-stat"><div class="hero-stat-num">' + states.passedCount + '/' + states.total + '</div><div class="hero-stat-label">答题通关</div></div>' +
          // 通关：显示全站「11 节点全通关人数 / 学生总数」，不是「我通关了没有」。
          // 先占位「—」，拿到统计后再填；mock 模式没有全站数据，就一直保持占位。
          '<div class="hero-stat"><div class="hero-stat-num" id="hero-grad-num">—</div><div class="hero-stat-label">通关</div></div>' +
        '</div>' +
      '</div>' +
      '<div class="card journey-entry" id="journey-entry">' +
        '<div class="journey-entry-ic">' + UI.icon('map') + '</div>' +
        '<div style="flex:1">' +
          '<div class="journey-entry-name">长征之路</div>' +
          '<div class="journey-entry-sub">于都出发 · 会宁会师 · 七处节点速览</div>' +
        '</div>' +
        UI.icon('chevron', 'tl-arrow') +
      '</div>' +
      '<div class="route-tabs">' +
        TABS.map(t => '<button type="button" class="route-tab' + (t.key === 'march' ? ' route-tab-active' : '') + '" data-tab="' + t.key + '">' + F.escapeHtml(t.label) + '</button>').join('') +
      '</div>' +
      '<div id="tl-wrap">' + tlHtml(nodes, states) + '</div>'

    // 伟大长征精神（五条官方表述）
    if (spirit && spirit.spirit) {
      html +=
        '<div class="card spirit-card">' +
          '<div class="spirit-head">' +
            '<div class="spirit-star">' + UI.icon('star') + '</div>' +
            '<div class="spirit-title">伟大长征精神</div>' +
          '</div>' +
          '<div class="spirit-list">' +
            spirit.spirit.map((s, i) =>
              '<div class="spirit-item">' +
                '<span class="spirit-k">' + F.escapeHtml(s.k) + '</span>' +
                '<span class="spirit-t">' + F.escapeHtml(s.t) + '</span>' +
              '</div>'
            ).join('') +
          '</div>' +
          (spirit.quote ? '<div class="spirit-quote">—— ' + F.escapeHtml(spirit.quote) + '</div>' : '') +
        '</div>'
    }

    // 申请毕业：只在分数达标后短暂出现，点完就没了
    if (canGraduate) {
      html +=
        '<div class="card final-card" id="final-entry">' +
          '<div class="final-icon">' + UI.icon('cap') + '</div>' +
          '<div style="flex:1">' +
            '<div class="final-title">申请毕业</div>' +
            '<div class="final-sub">节点答题平均 ' + grad.avgScore + ' 分，已达毕业线 ' + grad.passScore + ' 分，点此领取结业证书</div>' +
          '</div>' +
          UI.icon('chevron', 'tl-arrow') +
        '</div>'
    }

    // 竞赛入口：毕业解锁后正常展示；
    // 游客（未登录）也能提前体验，所以这里一并展示并在副标题里写明
    const isGuestUser = !!(root.CZ_API && root.CZ_API.isGuest && root.CZ_API.isGuest())
    if (graduated || isGuestUser) {
      html +=
        '<div class="entry-grid">' +
          '<div class="card entry-card entry-card-red" id="contest-entry">' +
            '<div class="entry-ic">' + UI.icon('trophy') + '</div>' +
            '<div class="entry-name">知识竞赛</div>' +
            '<div class="entry-sub">' + (isGuestUser && !graduated ? '游客可提前体验' : '来赛一场') + '</div>' +
          '</div>' +
          '<div class="card entry-card" id="lb-entry">' +
            '<div class="entry-ic">' + UI.icon('medal') + '</div>' +
            '<div class="entry-name">排行榜</div>' +
            '<div class="entry-sub">' + (isGuestUser && !graduated ? '游客可提前体验' : '谁是先锋') + '</div>' +
          '</div>' +
        '</div>' +
        (isGuestUser && !graduated
          ? '<div class="guest-unlock-note">竞赛与排行榜原本需要毕业才解锁 · 游客模式下可提前体验，成绩只保存在这台设备</div>'
          : '')
    }

    html += '</div>'

    rootEl.innerHTML = html
    bind(rootEl, nodes, states)

    // 锚定到当前应到达节点：只滚动节点所在的可滚动容器，绝不滚整个窗口
    // （路由已把窗口重置到顶部，首屏 hero 必须留在原位）
    setTimeout(() => {
      const el = document.getElementById('node-' + states.currentCode)
      if (!el) return
      const box = scrollableAncestor(el)
      if (!box) return
      const r = el.getBoundingClientRect()
      const br = box.getBoundingClientRect()
      if (r.top >= br.top && r.bottom <= br.bottom) return
      box.scrollTop += (r.top - br.top) - (box.clientHeight - el.offsetHeight) / 2
    }, 60)
  }

  function bind(rootEl, nodes, states) {
    // 节点行点击 → 封面「从右滑入 + 放大 + 快速淡出」→ 进入详情（打卡）
    let bursting = false
    const reduced = typeof root.matchMedia === 'function' &&
      root.matchMedia('(prefers-reduced-motion: reduce)').matches

    function openNodeWithBurst(row, code) {
      const go = () => { location.hash = '#/node/' + code }
      if (reduced || bursting) { go(); return }

      const card = row.querySelector('.tl-card') || row
      const photo = card.querySelector('.tl-photo')
      const bg = photo ? root.getComputedStyle(photo).backgroundImage : ''
      const m = bg && bg.match(/url\(["']?(.+?)["']?\)/)
      if (!m || !m[1]) { go(); return }

      // 舞台：铺满除底部菜单与安全区之外的区域（类似 PPT 全屏页）
      const bar = document.getElementById('tabbar')
      const barH = bar ? bar.getBoundingClientRect().height : 64

      const layer = document.createElement('div')
      layer.className = 'node-burst'

      const stage = document.createElement('div')
      stage.className = 'node-burst-stage'
      stage.style.bottom = Math.round(barH + 10) + 'px'

      const img = document.createElement('div')
      img.className = 'node-burst-img'
      img.style.backgroundImage = 'url("' + m[1] + '")'

      // 角标：节点名，跟着舞台一起动
      const cap = document.createElement('div')
      cap.className = 'node-burst-cap'
      const nameEl = card.querySelector('.tl-name')
      cap.textContent = nameEl ? nameEl.textContent : ''

      stage.appendChild(img)
      stage.appendChild(cap)
      layer.appendChild(stage)
      document.body.appendChild(layer)

      bursting = true

      // 起点 = 节点卡片左侧图片区的左边与中线；舞台缩放后左边缘与之对齐
      const sr = stage.getBoundingClientRect()
      const pr = (photo || card).getBoundingClientRect()
      const s0 = Math.max(0.18, Math.min(0.72, (pr.width / sr.width) * 0.82))
      // 起点中心 x：让舞台左边缘落在卡片图片区左边缘
      const startCx = pr.left + (sr.width * s0) / 2
      const startCy = pr.top + pr.height / 2
      const dx = startCx - (sr.left + sr.width / 2)
      const dy = startCy - (sr.top + sr.height / 2)

      // 进入 760ms 不变；到最大后立刻快速透明（约 200ms 降到 12%），同时持续放大直到完全消失
      const enter = 760, fade = 560
      const total = enter + fade
      const at = enter / total
      const atFast = (enter + fade * 0.36) / total   // 快速透明的落点

      stage.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s0 + ')', offset: 0, easing: 'cubic-bezier(.4,0,.3,1)' },
        { transform: 'translate(0,0) scale(1)', offset: at, easing: 'cubic-bezier(.22,.58,.32,1)' },
        { transform: 'translate(0,0) scale(1.34)', offset: 1 }
      ], { duration: total, fill: 'forwards' })

      // 透明度：0 → 1 线性递增（进入段不变）；到位后先快速掉到 12%，再收尾归零
      stage.animate([
        { opacity: 0, offset: 0, easing: 'linear' },
        { opacity: 1, offset: at, easing: 'cubic-bezier(.12,.9,.25,1)' },
        { opacity: 0.12, offset: atFast, easing: 'linear' },
        { opacity: 0, offset: 1 }
      ], { duration: total, fill: 'forwards' })

      root.setTimeout(() => {
        layer.remove()
        bursting = false
        go()
      }, total)
    }

    // 节点行点击 → 新解锁（open 且未看过弹窗）节点先弹沙盘地图，再进入学习页
    const bindRows = container => {
      container.querySelectorAll('[data-code]').forEach(row => {
        row.addEventListener('click', () => {
          const code = row.dataset.code
          const st = states.byCode[code]
          if (st && st.state === 'open' && !UI.isUnlockSeen(code)) {
            UI.unlockMapDialog(nodes, states, code, () => { location.hash = '#/node/' + code })
            return
          }
          openNodeWithBurst(row, code)
        })
      })
    }
    bindRows(rootEl)

    // 沉浸式长征路入口
    const journeyEntry = rootEl.querySelector('#journey-entry')
    if (journeyEntry) journeyEntry.addEventListener('click', () => { location.hash = '#/journey' })

    // 路线 Tab 切换：行军路线（全部）/ 重要战役 / 历史事件
    const tabs = rootEl.querySelectorAll('.route-tab')
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const key = tab.dataset.tab
        tabs.forEach(t => t.classList.toggle('route-tab-active', t === tab))
        const wrap = rootEl.querySelector('#tl-wrap')
        wrap.innerHTML = tlHtml(filterNodes(nodes, key), states)
        bindRows(wrap)
      })
    })
    // 申请毕业（卡片只在达标时渲染）
    const entry = rootEl.querySelector('#final-entry')
    if (entry) {
      entry.addEventListener('click', () => {
        entry.classList.add('final-card-busy')
        api.graduate().then(r => {
          if (!r.ok) {
            entry.classList.remove('final-card-busy')
            UI.toast(r.message || '还不能毕业')
            return
          }
          // 毕业成功：整块消失，证书去「我的」查看
          entry.remove()
          UI.toast('恭喜毕业，证书已发放到「我的」')
        }).catch(err => {
          entry.classList.remove('final-card-busy')
          UI.toast((err && err.message) || '申请失败，请重试')
        })
      })
    }
    // 竞赛 / 排行榜入口（毕业解锁后渲染）
    const contestEntry = rootEl.querySelector('#contest-entry')
    const lbEntry = rootEl.querySelector('#lb-entry')
    if (contestEntry) contestEntry.addEventListener('click', () => { location.hash = '#/contest' })
    if (lbEntry) lbEntry.addEventListener('click', () => { location.hash = '#/leaderboard' })

    // 全站通关统计：异步取，回来再填。拿不到（mock / 接口异常）就保持占位符「—」，
    // 不能在渲染阶段同步等待 —— 那会让首屏空转。
    api.getStats().then(st => {
      const el = rootEl.querySelector('#hero-grad-num')
      if (!el || !st || !st.students) return
      el.textContent = st.passed + '/' + st.students
    }).catch(() => { /* 统计失败不影响页面 */ })
  }
})(typeof self !== 'undefined' ? self : this)
