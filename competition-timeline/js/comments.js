/* ============================================================
   留言区
   存储策略（自动选择）：
     1) 服务端 SQLite —— 有 server/server.js 在运行时，留言存数据库、所有人共享
     2) 浏览器 localStorage —— 没有服务时（直接双击 index.html）降级为本地存储
   两种模式都支持发表、删除、字数提示；渲染一律用 textContent，天然防 XSS
   署名不再由前端填写：服务端按登录账号查名单拼出「班级 姓名」注入，
   本地降级（file://）没有登录态，用一个固定署名
   按篇隔离：篇目取自页面 <html data-page="...">，服务端用 ?page= 过滤，
   本地降级用「前缀:篇目」的存储键；series-1 沿用旧键，历史留言不丢
   ============================================================ */
(function () {
  'use strict';

  var MAX = 200;

  // 本地降级没有登录态可查，只能给一个固定署名（不再让人手填昵称）
  var LOCAL_NAME = '离线演示';

  // 归属篇目：由页面在 <html data-page="...">（或 <body data-page>）声明，
  // 读不到就回退 series-1（与服务端缺省一致），不在这里硬编码某一篇
  var PAGE = (function () {
    var v = document.documentElement ? document.documentElement.getAttribute('data-page') : '';
    if (!v && document.body) v = document.body.getAttribute('data-page') || '';
    return v || 'series-1';
  })();

  // 本地存储按篇隔离；series-1 沿用旧键 tl-comments-v1，旧留言照常读得到
  var LS_KEY = PAGE === 'series-1' ? 'tl-comments-v1' : 'tl-comments-v1:' + PAGE;

  var form = document.getElementById('cmt-form');
  var textEl = document.getElementById('cmt-text');
  var nickEl = document.getElementById('cmt-nick');
  var leftEl = document.getElementById('cmt-left');
  var countEl = document.querySelector('.cmt-count');
  var hintEl = document.getElementById('cmt-hint');
  var listEl = document.getElementById('cmt-list');
  var emptyEl = document.getElementById('cmt-empty');
  var submitEl = form ? form.querySelector('.cmt-submit') : null;
  var openEl = document.getElementById('cmt-open');
  var composeEl = document.getElementById('cmt-compose');
  var closeEl = document.getElementById('cmt-close');
  var totalEl = document.getElementById('cmt-total');

  if (!form || !textEl || !listEl) return;

  /* ---------------- 存储后端 ---------------- */

  /* 一律同源：留言接口已挂在主站进程内，独立 8899 服务下线了。
   * 保留 8899 回退只会让 file:// 预览连到一个不存在的端口上等超时，
   * 反而挡住下面的「探测失败自动退回本机存储」分支。 */
  var API = '/api/comments';

  var mode = 'local';   // 'server' | 'local'
  var OWN_KEY = 'tl-comments-own';   // 本机留言的归属令牌 { id: token }

  /* ---------------- 归属令牌（只存本机，用于删自己的留言） ---------------- */

  function ownLoad() {
    try {
      var raw = localStorage.getItem(OWN_KEY);
      var obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) {
      return {};
    }
  }

  function ownSave(map) {
    try { localStorage.setItem(OWN_KEY, JSON.stringify(map)); } catch (e) { /* 忽略 */ }
  }

  function ownRemember(id, token) {
    if (!id || !token) return;
    var map = ownLoad();
    map[id] = token;
    ownSave(map);
  }

  function ownForget(id) {
    var map = ownLoad();
    if (Object.prototype.hasOwnProperty.call(map, id)) {
      delete map[id];
      ownSave(map);
    }
  }

  function ownToken(id) {
    var map = ownLoad();
    return map[id] || null;
  }

  function apiFetch(url, opts, timeout) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = null;
    var o = Object.assign({}, opts || {});
    if (ctrl) {
      o.signal = ctrl.signal;
      timer = setTimeout(function () { ctrl.abort(); }, timeout || 4000);
    }
    return fetch(url, o).then(function (r) { return r; })['finally'](function () {
      if (timer) clearTimeout(timer);
    });
  }

  /* ---------------- 本地存储实现 ---------------- */

  function lsLoad() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (m) {
        return m && typeof m.id === 'string' && typeof m.text === 'string';
      });
    } catch (e) {
      return [];
    }
  }

  function lsSave(list) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(list));
      return true;
    } catch (e) {
      showHint('保存失败：浏览器存储不可用或已满');
      return false;
    }
  }

  function lsUid() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------------- 统一读写 ---------------- */

  function loadAll() {
    if (mode === 'server') {
      return apiFetch(API + '?page=' + encodeURIComponent(PAGE), { method: 'GET' }, 4000)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (!data || !data.ok) throw new Error('BAD');
          return data.items || [];
        });
    }
    return Promise.resolve(lsLoad());
  }

  /* 主站的登录令牌（专题站与主站同源，共用 localStorage） */
  function authToken() {
    try { return localStorage.getItem('cz_token') || ''; } catch (e) { return ''; }
  }

  function createOne(text, nickname) {
    if (mode === 'server') {
      // 留言必须先登录：带上主站会话令牌，主站反代才能识别身份。
      // 未登录时主站直接 401 AUTH_REQUIRED，下面把错误转成可点击的提示。
      // 身份（学号 / 班级 / 姓名）由主站按会话注入，客户端说了不算；
      // 昵称是用户自己起的，属于展示偏好，可以随请求体发过去。
      var tok = authToken();
      var headers = { 'Content-Type': 'application/json' };
      if (tok) headers['Authorization'] = 'Bearer ' + tok;
      return apiFetch(API, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ text: text, page: PAGE, nickname: nickname || '' })
      }, 6000).then(function (r) {
        return r.json().then(function (d) {
          if (r.status === 401 || (d && d.error === 'AUTH_REQUIRED')) {
            var err = new Error('留言前需要先登录，点这里去登录');
            err.code = 'AUTH_REQUIRED';
            throw err;
          }
          if (!r.ok || !d.ok) throw new Error((d && d.message) || '提交失败');
          return d;
        });
      });
    }

    // 离线单文件：没有登录态可查，署名固定；用户填的昵称并进署名里
    var localName = nickname ? (LOCAL_NAME + '·' + nickname) : LOCAL_NAME;
    var item = { id: lsUid(), name: localName, text: text, ts: Date.now() };
    var list = lsLoad();
    list.unshift(item);
    if (!lsSave(list)) throw new Error('保存失败');
    return Promise.resolve({ ok: true, item: item, pending: false });
  }

  function deleteOne(id) {
    if (mode === 'server') {
      var token = ownToken(id);
      if (!token) throw new Error('只能删除自己发表的留言');
      return apiFetch(API + '/' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token })
      }, 6000).then(function (r) {
        return r.json().then(function (d) {
          if (!r.ok || !d.ok) throw new Error((d && d.message) || '删除失败');
          ownForget(id);
          return d;
        });
      });
    }
    var list = lsLoad().filter(function (m) { return m.id !== id; });
    if (!lsSave(list)) throw new Error('删除失败');
    return Promise.resolve();
  }

  /* ---------------- 渲染 ---------------- */

  function fmtTime(ts) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    var now = new Date();
    var sameDay = d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    var hm = p(d.getHours()) + ':' + p(d.getMinutes());
    if (sameDay) return '今天 ' + hm;
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + hm;
  }

  /* ---------------- 写留言浮层 ---------------- */

  function openCompose() {
    if (!composeEl) return;
    composeEl.hidden = false;
    if (openEl) openEl.hidden = true;
    // 浮层是绝对定位，不会撑高父容器，这里用 class 明确给面板留出高度
    var panel = composeEl.closest ? composeEl.closest('.cmt-panel') : null;
    if (panel) panel.classList.add('is-composing');
    // 等浮层显示后再聚焦，否则 iOS 会把页面顶上去
    setTimeout(function () { if (textEl) textEl.focus(); }, 60);
  }

  function closeCompose() {
    if (!composeEl || composeEl.hidden) return;
    composeEl.hidden = true;
    if (openEl) openEl.hidden = false;
    var panel = composeEl.closest ? composeEl.closest('.cmt-panel') : null;
    if (panel) panel.classList.remove('is-composing');
  }

  function showHint(msg, ok) {
    if (!hintEl) return;
    hintEl.textContent = msg || '';
    hintEl.classList.toggle('is-ok', !!ok);
    hintEl.classList.remove('is-need-login');
  }

  /**
   * 未登录时的提示：文字 + 一个「去登录」按钮。
   * 不自动跳转 —— 用户自己点按钮才走，页面保持原样。
   */
  function showNeedLogin() {
    if (!hintEl) return;
    hintEl.textContent = '留言前需要先登录';
    hintEl.classList.remove('is-ok');
    hintEl.classList.add('is-need-login');

    var a = document.createElement('a');
    a.className = 'cmt-login-link';
    a.href = '/?login=1&from=' + encodeURIComponent(location.pathname + location.hash) + '#/login';
    a.textContent = '去登录';
    hintEl.appendChild(document.createTextNode(' '));
    hintEl.appendChild(a);
  }

  function renderList(items) {
    listEl.textContent = '';
    if (emptyEl) emptyEl.style.display = items.length ? 'none' : '';
    if (totalEl) totalEl.textContent = items.length ? '共 ' + items.length + ' 条' : '暂无';

    items.forEach(function (m) {
      var li = document.createElement('li');
      li.className = 'cmt-item' + (m.pinned ? ' is-pinned' : '');
      li.dataset.id = m.id;

      // 优秀留言：加盖金印（样式对齐 DESIGN.md 的 .stamp / .stamp-gold）
      if (m.pinned) {
        var seal = document.createElement('span');
        seal.className = 'cmt-stamp';
        seal.setAttribute('role', 'img');
        seal.setAttribute('aria-label', '优秀留言');
        seal.textContent = '优秀';
        li.appendChild(seal);
      }

      var head = document.createElement('div');
      head.className = 'cmt-head';

      var name = document.createElement('span');
      name.className = 'cmt-name';
      name.textContent = m.name || '匿名';
      name.title = name.textContent;

      var time = document.createElement('time');
      time.className = 'cmt-time';
      try { time.dateTime = new Date(m.ts).toISOString(); } catch (e) { /* 忽略 */ }
      time.textContent = fmtTime(m.ts);

      head.appendChild(name);
      head.appendChild(time);

      // 仅本人的留言显示删除：本地模式下全部是本机数据；
      // 服务器模式下凭本机保存的归属令牌判定
      var isMine = (mode === 'local') ? true : !!ownToken(m.id);
      if (isMine) {
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'cmt-del';
        del.textContent = '删除';
        del.setAttribute('aria-label', '删除我发表的这条留言');
        del.addEventListener('click', function () { removeComment(m.id, del); });
        head.appendChild(del);
      }

      var body = document.createElement('p');
      body.className = 'cmt-text';
      body.textContent = m.text;

      li.appendChild(head);
      li.appendChild(body);
      listEl.appendChild(li);
    });
  }

  function refresh() {
    return loadAll()
      .then(renderList)
      .catch(function () {
        if (mode === 'server') {
          mode = 'local';
          return loadAll().then(renderList);
        }
      });
  }

  /* ---------------- 行为 ---------------- */

  function removeComment(id, btn) {
    if (!window.confirm('确定删除这条留言？')) return;
    if (btn) btn.disabled = true;
    deleteOne(id)
      .then(function () {
        showHint('留言已删除', true);
        return refresh();
      })
      .catch(function (e) {
        if (btn) btn.disabled = false;
        showHint(e.message || '删除失败');
      });
  }

  function updateCount() {
    var left = MAX - textEl.value.length;
    if (leftEl) leftEl.textContent = left < 0 ? 0 : left;
    if (countEl) countEl.classList.toggle('is-warn', left <= 20);
    if (submitEl) submitEl.disabled = left < 0;
  }


  /* ---------------- 事件 ---------------- */

  if (openEl) openEl.addEventListener('click', openCompose);
  if (closeEl) closeEl.addEventListener('click', closeCompose);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeCompose();
  });

  textEl.addEventListener('input', function () {
    updateCount();
    if (textEl.getAttribute('aria-invalid') === 'true') {
      textEl.removeAttribute('aria-invalid');
      showHint('');
    }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    var text = (textEl.value || '').trim();

    if (!text) {
      textEl.setAttribute('aria-invalid', 'true');
      showHint('留言内容不能为空');
      textEl.focus();
      return;
    }
    if (text.length > MAX) {
      textEl.setAttribute('aria-invalid', 'true');
      showHint('留言最多 ' + MAX + ' 字');
      textEl.focus();
      return;
    }

    if (submitEl) submitEl.disabled = true;

    var nickname = nickEl && nickEl.value ? nickEl.value.trim().slice(0, 16) : '';

    createOne(text, nickname)
      .then(function (res) {
        // 记住归属令牌，之后才能删掉自己这条
        if (res && res.ownerToken && res.item && res.item.id) {
          ownRemember(res.item.id, res.ownerToken);
        }
        textEl.value = '';
        if (nickEl) nickEl.value = '';
        textEl.removeAttribute('aria-invalid');
        updateCount();

        if (res && res.pending) {
          // 审核制：不立即出现在列表里。浮层不收起 —— 提示就写在浮层内（#cmt-hint），
          // 收起会把提示一起藏掉，用户看到的就是「退回上一屏」。留着让用户自己点 × 或 Esc 关。
          showHint('留言已提交，等待管理员审核', true);
          return null;
        }
        showHint('留言已发布', true);
        return refresh();
      })
      .then(function () { textEl.focus(); })
      .catch(function (err) {
        if (err && err.code === 'AUTH_REQUIRED') {
          // 未登录：只提示 + 给一个「去登录」，绝不自动跳走。
          // 页面上写好的留言内容原样保留，用户点「去登录」才离开。
          showNeedLogin();
          if (textEl) textEl.removeAttribute('aria-invalid');
        } else {
          showHint(err.message || '发布失败，请稍后再试');
        }
      })
      .then(function () {
        if (submitEl) submitEl.disabled = false;
      });
  });

  /* ---------------- 初始化 ---------------- */

  updateCount();

  // 探测服务端（/api/health），据此决定存储模式
  var health = API.replace(/\/comments$/, '/health');
  apiFetch(health, { method: 'GET' }, 2500)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { mode = (d && d.ok) ? 'server' : 'local'; })
    .catch(function () { mode = 'local'; })
    .then(function () {
      return refresh();
    });
})();
