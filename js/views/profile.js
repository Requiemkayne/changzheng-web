/**
 * 我的页 —— 昵称 / 统计 / 节点成绩清单 / 足迹时间线 / 毕业证书入口
 * mock 模式：本地单用户，长按昵称卡片（600ms）重置进度（调试用）
 * http 模式：未登录由路由守卫拦截跳登录页；已登录可退出（长按重置隐藏）
 */
;(function (root) {
  const VIEWS = root.CZ_VIEWS || (root.CZ_VIEWS = {})
  const F = root.CZ_FORMAT
  const api = root.CZ_API
  const progressUtil = root.CZ_PROGRESS
  const UI = root.CZ_UI
  const config = root.CZ_CONFIG

  VIEWS.profile = {
    mount(rootEl) {
      if (config.USE_MOCK) {
        loadMain(rootEl, null)
      } else {
        // http 模式：确认登录态，未登录跳登录页（第一屏）
        api.me()
          .then(user => loadMain(rootEl, user))
          .catch(() => { location.hash = '#/login' })
      }
    }
  }

  /* ---------- 主内容（已登录 / mock） ---------- */

  function loadMain(rootEl, user) {
    rootEl.innerHTML = '<div class="page-center">' + UI.icon('user', 'page-center-icon') + '<div>加载中…</div></div>'

    Promise.all([api.getConfig(), api.getNodes(), api.getProgress(), api.getCheckins()])
      .then(([cfg, nodes, progress, checkins]) => {
        render(rootEl, cfg, nodes, progress, checkins, user)
      })
      .catch(err => {
        console.error('我的页加载失败', err)
        rootEl.innerHTML =
          '<div class="page-center">' + UI.icon('user', 'page-center-icon') + '<div>加载失败，请刷新重试</div>' +
          '<div style="font-size:12px;margin-top:6px">' + F.escapeHtml(err.message || String(err)) + '</div></div>'
      })
  }

  function render(rootEl, cfg, nodes, progress, checkins, user) {
    const states = progressUtil.computeStates(nodes, progress, cfg)
    // 未登录 = 游客：名字显示「游客」，旁边给一个登录按钮
    const isGuest = !user
    const nickname = user ? user.username : '游客'
    const graduated = states.finalState === 'passed'
    const grad = states.graduation || { avgScore: 0, passScore: 70, ready: false }
    const certSub = graduated
      ? '已毕业 · 节点答题平均 ' + (states.finalBest || grad.avgScore) + ' 分'
      : states.finalState === 'open'
        ? (grad.ready
            ? '节点答题平均 ' + grad.avgScore + ' 分，已达毕业线，点此毕业'
            : '节点答题平均 ' + grad.avgScore + ' 分 · 还差 ' + Math.max(0, grad.passScore - grad.avgScore) + ' 分')
        : '打卡全部节点后解锁'

    // 成绩清单
    let scoreRows = ''
    nodes.forEach(node => {
      const st = states.byCode[node.code]
      scoreRows +=
        '<div class="score-row" data-code="' + node.code + '" role="button" tabindex="0">' +
          '<div>' +
            '<div class="score-name">' + F.escapeHtml(node.name) + '</div>' +
            '<div class="score-sub">' + F.escapeHtml(node.date) + '</div>' +
          '</div>' +
          '<div class="score-right">' +
            UI.badgeHTML(st.state) +
            (st.quizPassed ? '<div class="score-best">' + st.quizBest + '<span class="score-best-unit"> 分</span></div>' : '') +
          '</div>' +
        '</div>'
    })

    // 学习统计（兼容旧数据无 stats 字段）
    const stats = progress.stats || { correctCount: 0, totalCount: 0 }
    const rate = stats.totalCount > 0 ? Math.round(stats.correctCount / stats.totalCount * 100) : 0
    let attemptsTotal = 0
    nodes.forEach(n => {
      const q = progress.quizScores && progress.quizScores[n.code]
      if (q) attemptsTotal += q.attempts || 0
    })
    attemptsTotal += (progress.finalExam && progress.finalExam.attempts) || 0

    // 足迹时间线
    let foot = ''
    if (checkins.length) {
      checkins.forEach(c => {
        foot +=
          '<div class="foot-item">' +
            '<span class="foot-dot"></span>' +
            '<span class="foot-name">' + F.escapeHtml(c.nodeName) + '</span>' +
            '<span class="foot-date">' + F.escapeHtml(F.formatDateTime(c.time)) + '</span>' +
          '</div>'
      })
    } else {
      foot = '<div class="empty" style="padding:24px 0">还没有足迹，去路线页开始长征吧</div>'
    }

    const editHint = isGuest
      ? '未登录 · 打卡与成绩只保存在这台设备'
      : '学号 ' + F.escapeHtml(user.username)
    // 设置 / 退出登录收进右上角齿轮；消息收进右上角信封

    rootEl.innerHTML =
      '<div class="page">' +
      '<div class="card user-card" id="user-card">' +
        '<div class="avatar">' + UI.icon('star') + '</div>' +
        '<div style="flex:1;min-width:0">' +
          '<div class="user-name-row">' +
            '<h1 class="user-name" id="user-name">' + F.escapeHtml(nickname) + '</h1>' +
            (isGuest
              ? '<button class="guest-login-btn" id="guest-login" type="button">登 录</button>'
              : '') +
          '</div>' +
          '<div class="user-edit-hint" id="user-card-action">' + editHint + '</div>' +
        '</div>' +
        '<div class="user-tools">' +
          '<button class="user-tool" id="messages-entry" type="button" aria-label="消息">' +
            UI.icon('mail') + '<span class="entry-dot" id="messages-dot" hidden></span>' +
          '</button>' +
          '<button class="user-tool" id="settings-entry" type="button" aria-label="设置">' +
            UI.icon('gear') +
          '</button>' +
        '</div>' +
      '</div>' +

      '<div class="card"><div class="stats-grid" role="group" aria-label="打卡节点、答题通关、毕业得分三项统计">' +
        '<div class="stat"><div class="stat-num">' + states.checkedCount + '/' + states.total + '</div><div class="stat-label">打卡节点</div></div>' +
        '<div class="stat"><div class="stat-num">' + states.passedCount + '/' + states.total + '</div><div class="stat-label">答题通关</div></div>' +
        '<div class="stat"><div class="stat-num">' + (graduated ? states.finalBest : '—') + '</div><div class="stat-label">毕业得分</div></div>' +
      '</div></div>' +

      '<div class="card learn-card">' +
        '<div class="learn-head">' + UI.icon('cap', 'learn-head-ic') + '<h2 class="learn-title">学习统计</h2></div>' +
        '<div class="learn-grid" role="group" aria-label="累计答题数、正确率、答题次数三项统计">' +
          '<div class="learn-item"><div class="learn-num">' + stats.totalCount + '</div><div class="learn-label">累计答题（题）</div></div>' +
          '<div class="learn-item"><div class="learn-num">' + rate + '%</div><div class="learn-label">正确率</div></div>' +
          '<div class="learn-item"><div class="learn-num">' + attemptsTotal + '</div><div class="learn-label">答题次数（次）</div></div>' +
        '</div>' +
      '</div>' +

      '<div class="card cert-entry" id="cert-entry" role="button" tabindex="0">' +
        '<div class="final-icon">' + UI.icon('cap') + '</div>' +
        '<div style="flex:1">' +
          '<h2 class="final-title">' + (graduated ? '结业证书' : '申请毕业') + '</h2>' +
          '<div class="final-sub">' + F.escapeHtml(certSub) + '</div>' +
        '</div>' +
        UI.icon('chevron', 'tl-arrow') +
      '</div>' +

      '<div class="entry-grid">' +
        '<div class="card entry-card" id="contest-entry" role="button" tabindex="0">' +
          '<div class="entry-ic">' + UI.icon('trophy') + '</div>' +
          '<h2 class="entry-name">知识竞赛</h2>' +
          '<div class="entry-sub">' +
            (isGuest ? '游客可提前体验' : (graduated ? '来赛一场' : '毕业解锁')) +
          '</div>' +
        '</div>' +
        '<div class="card entry-card" id="lb-entry" role="button" tabindex="0">' +
          '<div class="entry-ic">' + UI.icon('medal') + '</div>' +
          '<h2 class="entry-name">排行榜</h2>' +
          '<div class="entry-sub">谁是先锋</div>' +
        '</div>' +
        '<div class="card entry-card" id="practice-entry" role="button" tabindex="0">' +
          '<div class="entry-ic">' + UI.icon('replay') + '</div>' +
          '<h2 class="entry-name">综合练习</h2>' +
          '<div class="entry-sub">' +
            (isGuest ? '游客可提前体验' : '11 个节点随机 10 题 · 限时 3 分钟') +
          '</div>' +
        '</div>' +
      '</div>' +

      '<details class="profile-fold">' +
        '<summary class="profile-fold-head">' +
          '<h2 class="section-title">节点成绩</h2>' +
          '<span class="fold-cue" aria-hidden="true"></span>' +
        '</summary>' +
        '<div class="card">' + scoreRows + '</div>' +
      '</details>' +

      '<details class="profile-fold">' +
        '<summary class="profile-fold-head">' +
          '<h2 class="section-title">我的足迹</h2>' +
          '<span class="fold-cue" aria-hidden="true"></span>' +
        '</summary>' +
        '<div class="card">' + foot + '</div>' +
      '</details>' +

      // 我的留言：留言在专题站发，状态在这里看（待审核 / 已通过 / 被管理员删除）
      '<details class="profile-fold" id="my-comments-fold">' +
        '<summary class="profile-fold-head">' +
          '<h2 class="section-title">我的留言</h2>' +
          '<span class="fold-cue" aria-hidden="true"></span>' +
        '</summary>' +
        '<div class="card" id="my-comments-card">' +
          '<div class="mycmt-empty">展开后加载…</div>' +
        '</div>' +
      '</details>' +

      // 特别鸣谢：标题行与上方两个折叠模块一致，但点开是弹窗（名单长，不撑页面）
      // 放在页面最底下 —— 它是对外的致谢，不该插在个人信息中间
      '<div class="thanks-entry" id="thanks-entry" role="button" tabindex="0">' +
        '<h2 class="section-title">特别鸣谢</h2>' +
        '<span class="fold-cue thanks-entry-cue" aria-hidden="true"></span>' +
      '</div>' +

      '</div>'

    bind(rootEl, cfg, nodes, progress, checkins, states, user)
    bindMyComments(rootEl)
  }

  /* ---------- 我的留言 ---------- */

  // 状态徽章的文案与配色：待审核 / 已通过 / 未通过 / 被管理员删除
  const CMT_STATUS = {
    pending:  { text: '待管理员审核', cls: 'pending' },
    approved: { text: '已通过', cls: 'approved' },
    rejected: { text: '未通过', cls: 'rejected' },
    deleted:  { text: '被管理员删除', cls: 'deleted' }
  }

  function fmtCmtTime(ts) {
    if (!ts) return ''
    const d = new Date(Number(ts))
    if (isNaN(d.getTime())) return ''
    const p = n => (n < 10 ? '0' + n : '' + n)
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
  }

  /**
   * 「我的留言」展开时才去拉数据（避免每次进「我的」页都多打一次接口）。
   * 数据源按登录学号，换设备也能看到；游客模式没有账号，给一句提示。
   */
  function bindMyComments(rootEl) {
    const fold = rootEl.querySelector('#my-comments-fold')
    const card = rootEl.querySelector('#my-comments-card')
    if (!fold || !card) return
    let loaded = false

    function renderList(items) {
      if (!items.length) {
        card.innerHTML = '<div class="mycmt-empty">还没有发过留言。去「青春经管」的三篇报道下面说两句吧</div>'
        return
      }
      const rows = items.map(c => {
        const st = CMT_STATUS[c.status] || { text: c.status || '未知', cls: 'pending' }
        const nick = c.nickname ? '<span class="mycmt-nick">' + F.escapeHtml(c.nickname) + '</span>' : ''
        return '<div class="mycmt-item">' +
          '<div class="mycmt-top">' +
            '<span class="mycmt-status mycmt-status-' + st.cls + '">' + F.escapeHtml(st.text) + '</span>' +
            nick +
            '<span class="mycmt-time">' + F.escapeHtml(fmtCmtTime(c.ts)) + '</span>' +
          '</div>' +
          '<div class="mycmt-text">' + F.escapeHtml(c.text) + '</div>' +
        '</div>'
      }).join('')
      card.innerHTML = '<div class="mycmt-list">' + rows + '</div>'
    }

    fold.addEventListener('toggle', () => {
      if (!fold.open || loaded) return
      loaded = true
      card.innerHTML = '<div class="mycmt-empty">加载中…</div>'
      Promise.resolve(api.getMyComments && api.getMyComments())
        .then(list => renderList(Array.isArray(list) ? list : []))
        .catch(() => {
          loaded = false
          card.innerHTML = '<div class="mycmt-empty">留言记录加载失败，稍后重试</div>'
        })
    })
  }

  /* ---------- 特别鸣谢名单 ---------- */

  // 绘制作者从节点插图的署名 caption（「瑞金出发 · 学生绘画（25003 倪小雅）」）里取：
  // 署名只有 caption 这一处数据源，换图只改署名，页面名单不会和插图对不上。
  // 同一学生可能参与多幅，按班级聚合去重后一个班排一行，避免铺成长名单。
  function drawingAuthors(nodes) {
    const byClass = {}
    const classes = []
    nodes.forEach(node => {
      const blocks = (node.detail && node.detail.blocks) || []
      blocks.forEach(b => {
        if (b.type !== 'image' || !b.caption) return
        const m = /学生绘画[（(]\s*(\d{4,6})\s*([^）)]*)[）)]/.exec(String(b.caption))
        if (!m) return
        const cls = m[1]
        if (!byClass[cls]) {
          byClass[cls] = []
          classes.push(cls)
        }
        m[2].split(/[、,，\s]+/).forEach(name => {
          if (name && byClass[cls].indexOf(name) < 0) byClass[cls].push(name)
        })
      })
    })
    return classes.sort().map(cls => ({ classNo: cls, names: byClass[cls] }))
  }

  // 把手工补登名单并进按班级的结果（同班合并、按名去重），并按 hide 名单过滤掉不列进鸣谢的学生
  function mergeCredits(groups, extra, hide) {
    const hidden = hide || []
    const byClass = {}
    const classes = []
    const push = (cls, names) => {
      if (!byClass[cls]) {
        byClass[cls] = []
        classes.push(cls)
      }
      names.forEach(n => {
        if (!n || hidden.indexOf(n) >= 0 || byClass[cls].indexOf(n) >= 0) return
        byClass[cls].push(n)
      })
    }
    groups.forEach(g => push(g.classNo, g.names))
    ;(extra || []).forEach(g => push(g.classNo, g.names || []))
    return classes.sort().map(cls => ({ classNo: cls, names: byClass[cls] }))
  }

  // 一组鸣谢：组名 + 渐隐金线做小标题，卡片里一个班一行（班级左、姓名右）。
  // 不编号 —— 两个分工部门直接并列，用户要求去掉 01 / 02。
  function thanksGroup(role, groups, index) {
    if (!groups.length) return ''
    const rows = groups.map(g =>
      '<div class="thanks-row">' +
        '<span class="thanks-class">' + F.escapeHtml(g.classNo) + '</span>' +
        '<span class="thanks-names">' + g.names.map(n => F.escapeHtml(n)).join('、') + '</span>' +
      '</div>'
    ).join('')
    return '<section class="thanks-group" style="--i:' + index + '">' +
      '<div class="thanks-group-head">' +
        '<h3 class="thanks-group-name">' + role + '</h3>' +
        '<span class="thanks-group-rule" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="thanks-card">' + rows + '</div>' +
    '</section>'
  }

  // 礼花形象的来源记在代码里（不上界面）：DeepSeek 娘 · 蓝色大肥鱼
  // 原角色 上善无形 · 女仆形象 ZipZipPipe · CC BY-NC-SA 4.0
  // https://space.bilibili.com/4456176 / https://space.bilibili.com/4168597
  function thanksHTML(nodes) {
    const credits = root.CZ_MOCK_CREDITS || {}
    return thanksGroup('网页开发', credits.devTeam || [], 0) +
      thanksGroup('素材绘制', mergeCredits(drawingAuthors(nodes), credits.drawTeamExtra, credits.drawTeamHide), 1)
  }

  // role=button + tabindex 元素的键盘激活：Enter / Space；e.target 必须是自己，避免子按钮连带触发
  function onActivate(el, fn) {
    if (!el) return
    el.addEventListener('keydown', e => {
      if (e.target !== el) return
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault()
        fn(e)
      }
    })
  }

  function bind(rootEl, cfg, nodes, progress, checkins, states, user) {

    const userCard = rootEl.querySelector('#user-card')

    // 游客身份：名字旁的「登录」按钮 → 去登录页
    const guestLoginBtn = rootEl.querySelector('#guest-login')
    if (guestLoginBtn) {
      guestLoginBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        location.hash = '#/login'
      })
    }

    // 右上角两个小图标：消息 / 设置
    const msgEntry = rootEl.querySelector('#messages-entry')
    if (msgEntry) msgEntry.addEventListener('click', () => { location.hash = '#/messages' })
    const settingsEntry = rootEl.querySelector('#settings-entry')
    if (settingsEntry) settingsEntry.addEventListener('click', () => { location.hash = '#/settings' })

    // 名单里的姓名：拿到就把大字换成姓名（人看到的是名字），副标题保留学号。
    // 名单里没有这个学号（demo、临时测试号）时，大字仍是学号。
    if (!config.USE_MOCK && root.CZ_API && root.CZ_API.getMyStudent) {
      root.CZ_API.getMyStudent().then((st) => {
        if (!st || !st.name) return
        const nameEl = rootEl.querySelector('#user-name')
        const hintEl = rootEl.querySelector('#user-card-action')
        if (nameEl) nameEl.textContent = st.name
        if (hintEl) {
          hintEl.textContent = '学号 ' + st.studentNo + (st.className ? ' · ' + st.className : '')
        }
      }).catch(() => { /* 名单没同步也不影响使用 */ })
    }

    // 特别鸣谢：点开弹窗看名单（名单比模块标题长得多，放进弹窗不撑页面；
    // 键盘用户走 onActivate，Enter / 空格都能开）
    const thanksEntry = rootEl.querySelector('#thanks-entry')
    if (thanksEntry) {
      const openThanks = () => {
        UI.dialog(
          '特别鸣谢',
          '<div class="dlg-content-rich">' + thanksHTML(nodes) + '</div>',
          [{ text: '关闭', primary: true }],
          { html: true, wide: true }
        )
        // 点开时胖鲸鱼女仆出来撒礼花（纯装饰，失败不影响弹窗）
        if (root.CZ_CELEBRATE && root.CZ_CELEBRATE.play) {
          try { root.CZ_CELEBRATE.play() } catch (e) { /* 忽略 */ }
        }
      }
      thanksEntry.addEventListener('click', openThanks)
      onActivate(thanksEntry, openThanks)
    }

    // 进「我的」刷新一次红点（只在真有未读时亮）
    if (root.CZ_MESSAGES && root.CZ_MESSAGES.refreshBadge) root.CZ_MESSAGES.refreshBadge()

    // 退出登录（仅 http 模式）
    const logoutBtn = rootEl.querySelector('#btn-logout')
    if (logoutBtn) {
      logoutBtn.addEventListener('click', e => {
        e.stopPropagation()
        UI.dialog('退出登录', '退出后本机将回到未登录状态，进度保留在账号里，重新登录即可找回。', [
          { text: '取消' },
          { text: '退出', primary: true, onClick: () => {
            api.logout().then(() => {
              UI.toast('已退出')
              // 先回首页再重载，避免重载后停在需要登录的页面
              location.hash = '#/'
              location.reload()
            })
          }}
        ])
      })
    }

    // 长按重置进度（仅 mock 模式；http 模式数据在服务端，本地清除无效）
    if (config.USE_MOCK && userCard) {
      let pressTimer = null
      userCard.addEventListener('pointerdown', () => {
        pressTimer = setTimeout(() => {
          UI.dialog('重置进度', '将清除本地打卡记录与答题成绩，用于开发调试。确定？', [
            { text: '取消' },
            { text: '确定重置', primary: true, onClick: () => {
              try {
                localStorage.removeItem('cz_progress')
                localStorage.removeItem('cz_checkins')
                localStorage.removeItem('cz_web_cache_config')
                localStorage.removeItem('cz_web_cache_nodes')
              } catch (e) { /* 存储不可用时忽略 */ }
              // 竞赛记录一并清零（排行榜在 mock 下由竞赛记录派生，同步归零）
              api.clearContestRecords().then(() => {
                UI.toast('已重置')
                render(rootEl, cfg, nodes, { checkins: {}, quizScores: {}, finalExam: {} }, [], null)
              })
            }}
          ])
        }, 600)
      })
      userCard.addEventListener('pointerup', () => clearTimeout(pressTimer))
      userCard.addEventListener('pointerleave', () => clearTimeout(pressTimer))
    }

    // 毕业证书入口
    const certEntry = rootEl.querySelector('#cert-entry')
    // 毕业不再单独考试：直接按 11 个节点的答题平均分判定
    /**
     * 结业证书弹层。
     *
     * 三个层级撑起「存在感」：
     *   1. 质感 —— 双层烫金边、四角花饰、纸纹、金属渐变标题、骑缝印章
     *   2. 分级 —— 按平均分给「优秀 / 良好 / 合格」绶带与配色，同一张证书也有差别
     *   3. 仪式 —— 打开时光带扫过、标题与姓名逐层浮现、印章最后落下
     */
    function diplomaGrade(score) {
      const s = Number(score) || 0
      if (s >= 90) return { key: 'excellent', text: '优秀', note: '成绩优异，足为表率' }
      if (s >= 80) return { key: 'good', text: '良好', note: '学习扎实，步履坚定' }
      return { key: 'pass', text: '合格', note: '走完全程，已达毕业线' }
    }

    function showDiploma(r) {
      const g = states.graduation || { avgScore: 0, passScore: 70 }
      const score = (r && r.avgScore) || g.avgScore
      const name = user ? (user.nickname || user.username) : (progress.nickname || '长征战士')
      const grade = diplomaGrade(score)
      const d = new Date()
      const dateText = d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'
      // 证书编号：学号后 4 位 + 年月，稳定可查
      const tail = String((user && user.username) || '').slice(-4) || '0000'
      const certNo = 'CZ-' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + '-' + tail

      const mask = document.createElement('div')
      mask.className = 'sheet-mask'
      mask.innerHTML =
        '<div class="sheet-panel diploma-panel" role="dialog" aria-modal="true" aria-label="结业证书">' +
          '<div class="sheet-head">' +
            '<h2 class="sheet-title">毕业证书</h2>' +
            '<button type="button" class="sheet-close" aria-label="关闭">' + UI.icon('xmark') + '</button>' +
          '</div>' +
          '<div class="certificate cert-grade-' + grade.key + '" id="diploma-sheet">' +
            '<span class="cert-corner cert-corner-tl" aria-hidden="true"></span>' +
            '<span class="cert-corner cert-corner-tr" aria-hidden="true"></span>' +
            '<span class="cert-corner cert-corner-bl" aria-hidden="true"></span>' +
            '<span class="cert-corner cert-corner-br" aria-hidden="true"></span>' +
            '<div class="cert-ribbon">' + grade.text + '</div>' +
            '<div class="cert-inner">' +
              '<div class="cert-emblem" aria-hidden="true">' + UI.icon('star') + '</div>' +
              '<h2 class="cert-title">结 业 证 书</h2>' +
              '<div class="cert-sub">CERTIFICATE OF COMPLETION</div>' +
              '<div class="cert-line" aria-hidden="true"></div>' +
              '<p class="cert-lead">兹有</p>' +
              '<div class="cert-name" id="cert-name">' + F.escapeHtml(name) + '</div>' +
              '<p class="cert-lead">同学，已走完「长征 · 重走长征路」全部 11 个节点，' + F.escapeHtml(grade.note) + '，准予结业。</p>' +
              '<div class="cert-score-row">' +
                '<span class="cert-score-label">节点答题平均</span>' +
                '<span class="cert-score-num">' + score + '</span>' +
                '<span class="cert-score-unit">分</span>' +
              '</div>' +
              '<div class="cert-foot">' +
                '<span class="cert-date">' + dateText + '</span>' +
                '<span class="cert-no">证书编号 ' + certNo + '</span>' +
              '</div>' +
              '<div class="cert-seal cert-seal-in" aria-hidden="true">' +
                '<span class="cert-seal-star">★</span>' +
                '<span class="cert-seal-text">长征</span>' +
              '</div>' +
            '</div>' +
            '<span class="cert-sweep" aria-hidden="true"></span>' +
          '</div>' +
          '<div class="diploma-actions">' +
            '<button type="button" class="btn btn-primary diploma-close">收下证书</button>' +
            '<button type="button" class="btn btn-ghost diploma-save">保存为图片</button>' +
          '</div>' +
        '</div>'
      document.body.appendChild(mask)
      function close() {
        if (mask.parentNode) mask.parentNode.removeChild(mask)
        document.removeEventListener('keydown', onKey)
      }
      function onKey(e) { if (e.key === 'Escape') close() }
      mask.addEventListener('click', e => { if (e.target === mask) close() })
      mask.querySelector('.sheet-close').addEventListener('click', close)
      mask.querySelector('.diploma-close').addEventListener('click', close)
      document.addEventListener('keydown', onKey)

      // 保存为图片：Canvas 手绘一份同版式的证书（不引截图库，也不依赖 foreignObject
      // 那套容易丢 CSS 变量的方案）。字体沿用页面已加载的衬线，画出来与网页接近。
      const saveBtn = mask.querySelector('.diploma-save')
      if (saveBtn) {
        saveBtn.addEventListener('click', () => {
          saveBtn.disabled = true
          const label = saveBtn.textContent
          saveBtn.textContent = '生成中…'
          try {
            exportDiplomaPng({ name, score, grade, dateText, certNo }, '长征结业证书-' + name + '.png')
              .then(() => { saveBtn.textContent = label; saveBtn.disabled = false; UI.toast('已保存到下载目录') })
              .catch(() => { saveBtn.textContent = label; saveBtn.disabled = false; UI.toast('保存失败，可长按证书截图') })
          } catch (e) {
            saveBtn.textContent = label
            saveBtn.disabled = false
            UI.toast('保存失败，可长按证书截图')
          }
        })
      }
    }

    const goCert = () => {
      if (states.finalState === 'locked') {
        UI.toast('先走完全部 11 个节点')
        return
      }
      if (states.finalState === 'passed') { showDiploma(); return }
      const g = states.graduation || { avgScore: 0, passScore: 70, ready: false }
      if (!g.ready) {
        UI.dialog('还不能毕业',
          '11 个节点的答题平均分是 ' + g.avgScore + ' 分，毕业线 ' + g.passScore + ' 分。回去把答错过的节点再答一遍，成绩取每个节点的最好一次。',
          [
            { text: '去刷分', primary: true, onClick: () => { location.hash = '#/' } },
            { text: '知道了', primary: false, onClick: () => {} }
          ])
        return
      }
      api.graduate().then(res => {
        if (!res.ok) {
          UI.dialog('还不能毕业', res.message || '条件未满足', [{ text: '知道了', primary: true, onClick: () => {} }])
          return
        }
        if (!progress.finalExam) progress.finalExam = { attempts: 0, best: 0, passed: false, lastTime: null }
        progress.finalExam.passed = true
        states.finalState = 'passed'
        showDiploma(res)
        UI.toast('恭喜毕业')
      }).catch(err => {
        UI.toast((err && err.message) || '申请失败，请重试')
      })
    }
    certEntry.addEventListener('click', goCert)
    onActivate(certEntry, goCert)

    // 竞赛 / 排行榜入口
    const contestEntry = rootEl.querySelector('#contest-entry')
    const lbEntry = rootEl.querySelector('#lb-entry')
    const practiceEntry = rootEl.querySelector('#practice-entry')
    const goPractice = () => { location.hash = '#/quiz/final' }
    if (practiceEntry) {
      practiceEntry.addEventListener('click', goPractice)
      onActivate(practiceEntry, goPractice)
    }
    const goContest = () => { location.hash = '#/contest' }
    const goLb = () => { location.hash = '#/leaderboard' }
    contestEntry.addEventListener('click', goContest)
    onActivate(contestEntry, goContest)
    lbEntry.addEventListener('click', goLb)
    onActivate(lbEntry, goLb)

    // 成绩清单 → 详情
    rootEl.querySelectorAll('.score-row').forEach(row => {
      const goNode = () => { location.hash = '#/node/' + row.dataset.code }
      row.addEventListener('click', goNode)
      onActivate(row, goNode)
    })
  }

  /* ---------------- 结业证书导出 ---------------- */
  /*
   * 用 Canvas 重画一份同版式的证书，而不是把 DOM 塞进 SVG foreignObject ——
   * 后者拿不到 CSS 变量（var(--gold) 之类会全变黑），还得手工内联一堆样式。
   * Canvas 里一切可控：纸纹、双框、四角花饰、烫金字、骑缝印章都自己画。
   */

  /** 逐字绘制以模拟 letter-spacing（Canvas 的 letterSpacing 兼容性不稳） */
  function drawSpaced(ctx, text, cx, y, spacing) {
    const chars = Array.from(String(text))
    const widths = chars.map(c => ctx.measureText(c).width)
    const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1)
    let x = cx - total / 2
    chars.forEach((c, i) => {
      ctx.fillText(c, x, y)
      x += widths[i] + spacing
    })
  }

  function exportDiplomaPng(info, filename) {
    return new Promise((resolve, reject) => {
      const W = 900
      const H = 1220
      const cv = document.createElement('canvas')
      cv.width = W * 2
      cv.height = H * 2
      const ctx = cv.getContext('2d')
      ctx.scale(2, 2)

      const SERIF = '"Noto Serif SC", "Songti SC", "SimSun", serif'
      const GOLD = '#C9A227'
      const GOLD_DEEP = '#8A6D1F'
      const RED_DARK = '#6E0918'

      // ---- 纸底：米黄径向渐变 ----
      const bg = ctx.createRadialGradient(W / 2, H * 0.32, 80, W / 2, H / 2, H * 0.78)
      bg.addColorStop(0, '#FFFDF6')
      bg.addColorStop(0.55, '#FBF3DC')
      bg.addColorStop(1, '#F3E6C4')
      ctx.fillStyle = bg
      ctx.fillRect(0, 0, W, H)

      // ---- 双层金框 ----
      ctx.strokeStyle = GOLD
      ctx.lineWidth = 6
      ctx.strokeRect(24, 24, W - 48, H - 48)
      ctx.strokeStyle = 'rgba(201,162,39,.55)'
      ctx.lineWidth = 1.5
      ctx.setLineDash([7, 6])
      ctx.strokeRect(42, 42, W - 84, H - 84)
      ctx.setLineDash([])

      // ---- 四角花饰 ----
      function corner(x, y, dx, dy) {
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(dx, dy)
        ctx.strokeStyle = GOLD
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(0, 26); ctx.lineTo(0, 0); ctx.lineTo(26, 0)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(12, 12, 3.2, 0, Math.PI * 2)
        ctx.fillStyle = GOLD
        ctx.fill()
        ctx.restore()
      }
      corner(30, 30, 1, 1)
      corner(W - 30, 30, -1, 1)
      corner(30, H - 30, 1, -1)
      corner(W - 30, H - 30, -1, -1)

      // ---- 星徽 ----
      ctx.save()
      ctx.translate(W / 2, 132)
      ctx.fillStyle = GOLD
      ctx.beginPath()
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 26 : 11
        const a = -Math.PI / 2 + i * Math.PI / 5
        const x = Math.cos(a) * r
        const y = Math.sin(a) * r
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.fill()
      ctx.restore()

      // ---- 主标题（烫金渐变 + 字距） ----
      const titleGrad = ctx.createLinearGradient(W / 2 - 180, 0, W / 2 + 180, 0)
      titleGrad.addColorStop(0, '#A8821E')
      titleGrad.addColorStop(0.42, '#F2DA92')
      titleGrad.addColorStop(0.6, '#C9A227')
      titleGrad.addColorStop(1, '#8A6D1F')
      ctx.font = '900 54px ' + SERIF
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = titleGrad
      drawSpaced(ctx, '结业证书', W / 2, 214, 18)

      // ---- 英文副标题 ----
      ctx.font = '400 12px Georgia, "Times New Roman", serif'
      ctx.fillStyle = 'rgba(138,109,31,.72)'
      ctx.textAlign = 'center'
      drawSpaced(ctx, 'CERTIFICATE OF COMPLETION', W / 2, 252, 3.2)

      // ---- 金线 ----
      const line = ctx.createLinearGradient(140, 0, W - 140, 0)
      line.addColorStop(0, 'rgba(201,162,39,0)')
      line.addColorStop(0.5, GOLD)
      line.addColorStop(1, 'rgba(201,162,39,0)')
      ctx.strokeStyle = line
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(140, 286)
      ctx.lineTo(W - 140, 286)
      ctx.stroke()

      // ---- 正文：兹有 + 姓名 + 说明 ----
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = '400 19px ' + SERIF
      ctx.fillStyle = GOLD_DEEP
      drawSpaced(ctx, '兹　有', W / 2, 356, 4)

      ctx.font = '900 46px ' + SERIF
      ctx.fillStyle = RED_DARK
      drawSpaced(ctx, info.name, W / 2, 432, 10)

      // 姓名下的金线
      ctx.strokeStyle = 'rgba(201,162,39,.55)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(W / 2 - 130, 470)
      ctx.lineTo(W / 2 + 130, 470)
      ctx.stroke()

      ctx.font = '400 17px ' + SERIF
      ctx.fillStyle = 'rgba(53,41,31,.82)'
      const body1 = '同学，已走完「长征 · 重走长征路」全部 11 个节点，'
      const body2 = info.grade.note + '，准予结业。'
      ctx.fillText(body1, W / 2, 520)
      ctx.fillText(body2, W / 2, 552)

      // ---- 分数 ----
      ctx.font = '400 14px ' + SERIF
      ctx.fillStyle = GOLD_DEEP
      drawSpaced(ctx, '节点答题平均', W / 2, 618, 2)
      ctx.font = '900 54px ' + SERIF
      ctx.fillStyle = RED_DARK
      ctx.fillText(String(info.score), W / 2, 672)
      ctx.font = '400 15px ' + SERIF
      ctx.fillStyle = GOLD_DEEP
      ctx.fillText('分', W / 2, 706)

      // ---- 等级绶带（右上角斜挂） ----
      const gradeColor = info.grade.key === 'excellent' ? '#A8182C'
        : info.grade.key === 'good' ? '#8A6D1F' : '#5A6B7A'
      ctx.save()
      ctx.translate(W - 132, 118)
      ctx.rotate(Math.PI / 4)
      ctx.fillStyle = gradeColor
      ctx.fillRect(-64, -17, 128, 34)
      ctx.font = '900 17px ' + SERIF
      ctx.fillStyle = '#FFF6DC'
      ctx.textAlign = 'center'
      ctx.fillText(info.grade.text, 0, 1)
      ctx.restore()

      // ---- 落款：日期 + 编号 ----
      ctx.textAlign = 'left'
      ctx.font = '400 15px ' + SERIF
      ctx.fillStyle = 'rgba(53,41,31,.78)'
      ctx.fillText(info.dateText, 96, 1010)
      ctx.font = '400 12px ' + SERIF
      ctx.fillStyle = 'rgba(53,41,31,.55)'
      ctx.fillText('证书编号 ' + info.certNo, 96, 1040)

      // ---- 骑缝印章 ----
      ctx.save()
      ctx.translate(W - 176, 1000)
      ctx.rotate(-0.16)
      ctx.strokeStyle = 'rgba(168,24,44,.86)'
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.arc(0, 0, 52, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(0, 0, 44, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = 'rgba(168,24,44,.9)'
      ctx.beginPath()
      ctx.arc(0, -16, 4, 0, Math.PI * 2)
      ctx.fill()
      ctx.font = '900 24px ' + SERIF
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(168,24,44,.92)'
      ctx.fillText('长征', 0, 20)
      ctx.restore()

      // ---- 页脚小字 ----
      ctx.textAlign = 'center'
      ctx.font = '400 11px ' + SERIF
      ctx.fillStyle = 'rgba(53,41,31,.42)'
      drawSpaced(ctx, '长征 · 重走长征路　纪念红军长征胜利 90 周年', W / 2, 1122, 1.4)

      // ---- 导出 ----
      cv.toBlob(blob => {
        if (!blob) return reject(new Error('toBlob failed'))
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        setTimeout(() => URL.revokeObjectURL(url), 1200)
        resolve()
      }, 'image/png')
    })
  }
})(typeof self !== 'undefined' ? self : this)
