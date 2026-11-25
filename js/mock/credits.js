/**
 * 特别鸣谢名单 —— 「我的」页底部模块用
 *
 * 名单口径：2026-11《人员任务分配》，与纸质宣传板同一份。
 * 九类分工，每类按班级分组（同一班一行，班级左、姓名右）。
 *
 * 注意：节点插图的署名（js/mock/nodes.js 里 caption 的「学生绘画（25003 倪小雅）」）
 * 是独立的一处数据，两者不必逐字一致 —— 示意图署名归示意图，鸣谢名单归鸣谢名单。
 * 要改名单就改这里，不用去追插图 caption。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory()
  } else {
    root.CZ_MOCK_CREDITS = factory()
  }
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    roles: [
      {
        role: '活动策划',
        groups: [{ classNo: '25001', names: ['魏楚禾'] }]
      },
      {
        role: '技术总负责',
        groups: [{ classNo: '24003', names: ['李文杨'] }]
      },
      {
        role: '活动设计',
        groups: [{ classNo: '25003', names: ['倪小雅'] }]
      },
      {
        role: '技术支持',
        groups: [
          { classNo: '24003', names: ['韩贻松', '张芾源'] },
          { classNo: '26001', names: ['吴天骋'] }
        ]
      },
      {
        role: '视频剪辑',
        groups: [{ classNo: '25003', names: ['倪小雅', '张天翊', '沈熙媛'] }]
      },
      {
        role: '视频配音',
        groups: [{ classNo: '24001', names: ['裴若涵'] }]
      },
      {
        role: '绘画作品',
        groups: [
          { classNo: '25003', names: ['倪小雅', '张天翊'] },
          { classNo: '25002', names: ['段雨涵', '范婧安', '叶欣莲'] },
          // 26002 这批按节点插图的署名顺序排（赵依辰 → 杨竣元 → 林子萱 → 姜宝言 →
          // 周诗贻 → 陈睿琦 → 何云阶 → 潘君怡 → 刘子月 → 赵蕴妍），
          // 与 nodes.js 的 caption 一一对应，改署名时顺手核一下这里。
          {
            classNo: '26002',
            names: ['赵依辰', '杨竣元', '林子萱', '姜宝言', '周诗贻',
                    '陈睿琦', '何云阶', '潘君怡', '刘子月', '赵蕴妍']
          }
        ]
      },
      {
        role: '文案设计',
        groups: [
          { classNo: '25001', names: ['魏楚禾'] },
          { classNo: '25009', names: ['陈竞雄'] },
          { classNo: '26001', names: ['陆言', '王品懿', '薛天翊'] },
          { classNo: '26008', names: ['陆宇飞'] }
        ]
      },
      {
        role: '活动布置',
        groups: [
          { classNo: '25003', names: ['倪小雅', '张天翊'] },
          { classNo: '25002', names: ['周乐臻'] },
          { classNo: '26001', names: ['凌筱彧', '唐浩严'] },
          { classNo: '26008', names: ['陆宇飞', '丁纬源'] }
        ]
      }
    ]
  }
})
