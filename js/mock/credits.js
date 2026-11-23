/**
 * 特别鸣谢名单 —— 只给「我的」页底部模块用
 *
 * 开发团队是固定名单，登记在这里；素材绘制的学生作者默认从 js/mock/nodes.js
 * 各节点插图的署名 caption 里自动取（一处数据源，换图只改署名）；
 * 只在「署名 caption 里没有、但确实参与绘制」的情况下，才用 drawTeamExtra 手工补登；
 * 反过来，「署名 caption 里有、但不列进鸣谢名单」的学生登记在 drawTeamHide 里被过滤掉，
 * 名单口径由负责人确认，不必和插图署名完全一致（插图页的署名不动）。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.CZ_MOCK_CREDITS = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    devTeam: [
      { classNo: '24003', names: ['李文杨', '韩贻松', '张芾源'] },
      { classNo: '26001', names: ['吴天骋'] }
    ],
    // 素材绘制：插图署名里没有、需要手工补登的学生（与自动解析出来的名单合并去重）
    drawTeamExtra: [
      { classNo: '25003', names: ['张天翊'] }
    ],
    // 素材绘制：署名里有、但不列进鸣谢名单的学生（按姓名过滤，26002 这批已确认不出现在名单里）
    drawTeamHide: ['周诗贻', '陈睿琦', '潘君怡', '刘子月', '赵蕴妍']
  }
})
