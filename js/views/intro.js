'use strict';
/**
 * 活动介绍页（#/intro）—— 落地首页
 *
 * 内容来源：计算机系团总支《“长征励志·数创未来”青年主题实践活动方案》
 * （2026-10-19），这里做了浓缩：
 *   · 活动主题与背景（为什么做）
 *   · 三大板块（做什么）
 *   · 网站怎么用（分五步，配合本站功能）
 *   · 使用须知（账号、密码、单点登录、进度保存）
 *
 * 纯展示页，不读接口，未登录也能看；底部「开始使用」进登录页。
 */
;(function (root) {
  const VIEWS = root.CZ_VIEWS || (root.CZ_VIEWS = {})
  const config = root.CZ_CONFIG
  const api = root.CZ_API
  const UI = root.CZ_UI

  function mount(rootEl) {
    const loggedIn = !config.USE_MOCK && api && api.isLoggedIn && api.isLoggedIn()

    rootEl.innerHTML =
      '<div class="page intro-page">' +

        // ---------- 头部横幅 ----------
        '<div class="intro-hero">' +
          '<div class="intro-hero-badge">纪念红军长征胜利 90 周年</div>' +
          '<div class="intro-hero-star">' + UI.icon('star') + '</div>' +
          '<h1 class="intro-hero-title">长征励志 · 数创未来</h1>' +
          '<p class="intro-hero-sub">青年主题实践活动</p>' +
          '<div class="intro-hero-org">上海市经济管理学校计算机系团总支</div>' +
        '</div>' +

        // ---------- 为什么做 ----------
        '<div class="card intro-card">' +
          '<h2 class="intro-sec-title">' + UI.icon('flag', 'intro-sec-ic') + '活动背景</h2>' +
          '<p class="intro-p">' +
            '为纪念红军长征胜利 <b>90 周年</b>，传承弘扬长征精神，落实青年学生思想引领与校园文化建设要求，' +
            '计算机系团总支开展本次主题实践活动。' +
          '</p>' +
          '<p class="intro-p">' +
            '活动把长征「<b>艰苦奋斗、攻坚克难</b>」的红色精神，与我系学子「<b>技能竞赛备赛拼搏</b>」精神深度融合，' +
            '引导同学们传承红色薪火、锤炼奋斗品格、精进专业能力。' +
          '</p>' +
          '<div class="intro-quote">每一代人有每一代人的长征路</div>' +
        '</div>' +

        // ---------- 三大板块 ----------
        '<div class="card intro-card">' +
          '<h2 class="intro-sec-title">' + UI.icon('trophy', 'intro-sec-ic') + '三大板块</h2>' +

          '<div class="intro-block">' +
            '<div class="intro-block-no">01</div>' +
            '<div class="intro-block-body">' +
              '<h3 class="intro-block-title">烽烟远征 · 史海闯关</h3>' +
              '<p class="intro-block-sub">主题线上答题挑战赛 · <b>全员必参与</b></p>' +
              '<p class="intro-block-text">' +
                '先学习、后答题。观看长征主题学习视频、研读学习文案，完成前置学习后参与线上知识闯关。' +
                '题库全部围绕长征历史、长征故事、长征精神设置。' +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="intro-block">' +
            '<div class="intro-block-no">02</div>' +
            '<div class="intro-block-body">' +
              '<h3 class="intro-block-title">技践初心 · 竞述青春</h3>' +
              '<p class="intro-block-sub">竞赛成长感悟留言征集</p>' +
              '<p class="intro-block-text">' +
                '观看我系学子竞赛备赛心路历程视频与纪实材料，结合长征励志精神与备赛攻坚的成长经历，' +
                '撰写观看感悟与青春留言。每班不少于 3 条，优秀作品公开展示。' +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="intro-block">' +
            '<div class="intro-block-no">03</div>' +
            '<div class="intro-block-body">' +
              '<h3 class="intro-block-title">薪火引航 · 立德树人</h3>' +
              '<p class="intro-block-sub">关工委老师专题宣讲</p>' +
              '<p class="intro-block-text">' +
                '邀请学校关工委老师开展主题宣讲，融合长征胜利 90 周年精神内涵与计算机学子竞赛成长经历，' +
                '围绕长征精神的时代价值、青年理想信念、职业成长励志展开。' +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="intro-award">' +
            UI.icon('medal', 'intro-award-ic') +
            '<span>答题挑战赛按最终得分评选一、二、三等奖，颁发荣誉证书，成绩与参与情况纳入班级综合考评</span>' +
          '</div>' +
        '</div>' +

        // ---------- 网站怎么用 ----------
        '<div class="card intro-card">' +
          '<h2 class="intro-sec-title">' + UI.icon('map', 'intro-sec-ic') + '这个网站怎么用</h2>' +
          '<p class="intro-p intro-p-muted">按下面五步走完，就是完整的一次参与。</p>' +

          '<div class="intro-step">' +
            '<div class="intro-step-no">1</div>' +
            '<div class="intro-step-body">' +
              '<h3 class="intro-step-title">登录</h3>' +
              '<p class="intro-step-text">' +
                '账号是学校统一发放的 <b>10 位学号</b>，初始密码 <b>111111</b>。' +
                '本站不开放自助注册，没有账号请找班主任。' +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="intro-step">' +
            '<div class="intro-step-no">2</div>' +
            '<div class="intro-step-body">' +
              '<h3 class="intro-step-title">学 —— 沿路线走 11 站</h3>' +
              '<p class="intro-step-text">' +
                '从「路线」进入，依次是瑞金出发、湘江战役、遵义会议……直到会宁会师。' +
                '每一站先看影像资料，再读历史背景、时间线和关键数据，读完打卡。' +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="intro-step">' +
            '<div class="intro-step-no">3</div>' +
            '<div class="intro-step-body">' +
              '<h3 class="intro-step-title">答 —— 每站通关答题</h3>' +
              '<p class="intro-step-text">' +
                '打卡后进入答题，每站 3 题，<b>60 分即通关</b>，可以重做取最高分。' +
                '11 站答题平均分达到 70 分即可申请毕业。' +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="intro-step">' +
            '<div class="intro-step-no">4</div>' +
            '<div class="intro-step-body">' +
              '<h3 class="intro-step-title">闯 —— 综合练习与知识竞赛</h3>' +
              '<p class="intro-step-text">' +
                '「综合练习」11 站随机 10 题、限时 3 分钟，只记成绩；' +
                '毕业之后解锁「知识竞赛」，成绩进入排行榜。' +
              '</p>' +
            '</div>' +
          '</div>' +

          '<div class="intro-step">' +
            '<div class="intro-step-no">5</div>' +
            '<div class="intro-step-body">' +
              '<h3 class="intro-step-title">留 —— 青春感悟留言</h3>' +
              '<p class="intro-step-text">' +
                '底部「青春经管」进入专题站，读我系学子竞赛备赛三篇纪实，' +
                '在文末写下你的感悟。留言经老师审核后公开展示。' +
              '</p>' +
            '</div>' +
          '</div>' +
        '</div>' +

        // ---------- 使用须知 ----------
        '<div class="card intro-card intro-card-tips">' +
          '<h2 class="intro-sec-title">' + UI.icon('lock', 'intro-sec-ic') + '使用须知</h2>' +
          '<ul class="intro-tips">' +
            '<li><b>账号只有学校能发</b>：本站不开放自助注册，账号由学校核实后统一发放。</li>' +
            '<li><b>同一账号只能一处登录</b>：在手机上登录后，电脑上那台会被挤下线，这是防止代打卡。</li>' +
            '<li><b>忘记密码</b>：在登录页点「忘记密码？」，先在学号框填好 10 位学号再提交，' +
              '老师处理后会恢复成 111111。</li>' +
            '<li><b>进度自动保存</b>：打卡、答题成绩都存在云端，换设备登录不会丢。</li>' +
            '<li><b>只能在校内网访问</b>：校外网络打不开，这是内网部署。</li>' +
          '</ul>' +
        '</div>' +

        // ---------- 底部按钮 ----------
        '<div class="intro-actions">' +
          (loggedIn
            ? '<button class="btn btn-primary intro-btn" id="intro-go">继续我的长征路</button>'
            : '<button class="btn btn-primary intro-btn" id="intro-go">开始使用 · 去登录</button>') +
          '<button class="btn btn-ghost intro-btn" id="intro-line">看路线</button>' +
        '</div>' +

        '<div class="intro-footer">上海市经济管理学校计算机系团总支 · 2026 年 10 月</div>' +
      '</div>'

    const go = rootEl.querySelector('#intro-go')
    if (go) {
      go.addEventListener('click', () => {
        location.hash = loggedIn ? '#/' : '#/login'
      })
    }
    const line = rootEl.querySelector('#intro-line')
    if (line) {
      line.addEventListener('click', () => { location.hash = '#/' })
    }
  }

  VIEWS.intro = { mount }
})(typeof self !== 'undefined' ? self : this)
