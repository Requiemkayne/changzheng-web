/**
 * 线上答题挑战模块 —— 11 节点合计总分榜
 *
 * 排行榜口径：全部 published 节点答题成绩（quiz_scores 中 best）之和，
 *   按总分降序；分数相同时先比通关节点数，再比用户 id。
 *   只统计「正式录入的学生」：progress JOIN users JOIN students，
 *   这样 demo（演示账号）、admin（管理员）以及历史上的测试账号都不会进榜。
 * 公开接口（未登录可看榜）；登录时附「我的名次」与「我的 userId」（前端高亮用）。
 * 支持 limit / offset 分页，前端「加载更多」用。
 */
'use strict'

const { getPublishedNodes } = require('./game')

function challengeLeaderboard(db, userId, opts) {
  const o = opts || {}
  const codes = getPublishedNodes().map(n => n.code)
  // JOIN students：只保留学生库里存在的学号，天然排除 demo / admin / 测试账号
  const rows = db.prepare(
    'SELECT u.id AS userId, u.nickname, u.username, p.quiz_scores FROM progress p' +
    ' JOIN users u ON u.id = p.user_id' +
    ' JOIN students s ON s.student_no = u.username'
  ).all()

  const entries = []
  for (const r of rows) {
    let scores = {}
    try { scores = JSON.parse(r.quiz_scores || '{}') } catch (e) { scores = {} }
    let total = 0
    let completed = 0
    for (const c of codes) {
      const q = scores[c]
      if (q && q.best > 0) total += q.best
      if (q && q.passed) completed++
    }
    if (total > 0 || completed > 0) {
      entries.push({ userId: r.userId, name: r.nickname || r.username, total, completed })
    }
  }

  entries.sort((a, b) => b.total - a.total || b.completed - a.completed || a.userId - b.userId)

  const pageTotal = entries.length
  const offset = Math.max(0, Number(o.offset) || 0)
  const limit = Math.max(1, Math.min(200, Number(o.limit) || 50))
  const slice = entries.slice(offset, offset + limit)
  const list = slice.map((x, i) => ({
    rank: offset + i + 1,
    userId: x.userId,
    name: x.name,
    total: x.total,
    completed: x.completed
  }))

  let myRank = null
  if (userId != null) {
    const idx = entries.findIndex(x => x.userId === userId)
    if (idx >= 0) myRank = idx + 1
  }
  return {
    ok: true,
    list,
    total: pageTotal,
    offset,
    limit,
    hasMore: offset + list.length < pageTotal,
    myRank,
    myId: userId != null ? userId : null
  }
}

/**
 * 单节点排行 —— 某个节点的答题成绩榜（按该节点 quiz_scores[code].best 降序）
 *
 * 与总分榜同口径：只统计正式录入的学生（JOIN students），
 * demo / admin / 测试账号一律不进榜。
 * 节点详情页的「本节点排行」按钮用这个接口，随时可查。
 *
 * @param {object} db  主站数据库句柄
 * @param {string} code 节点 code（必须在 published 节点里）
 * @param {number|null} userId 当前登录用户（用于标出「我」）
 * @param {{limit?:number, offset?:number}} [opts]
 */
function nodeLeaderboard(db, code, userId, opts) {
  const o = opts || {}
  const codes = getPublishedNodes().map(n => n.code)
  if (codes.indexOf(code) < 0) {
    return { ok: false, error: 'BAD_NODE', message: '节点不存在' }
  }

  const rows = db.prepare(
    'SELECT u.id AS userId, u.nickname, u.username, p.quiz_scores FROM progress p' +
    ' JOIN users u ON u.id = p.user_id' +
    ' JOIN students s ON s.student_no = u.username'
  ).all()

  const entries = []
  for (const r of rows) {
    let scores = {}
    try { scores = JSON.parse(r.quiz_scores || '{}') } catch (e) { scores = {} }
    const q = scores[code]
    const best = q && Number(q.best) > 0 ? Number(q.best) : 0
    if (best > 0) {
      entries.push({
        userId: r.userId,
        name: r.nickname || r.username,
        best,
        passed: !!(q && q.passed),
        attempts: (q && Number(q.attempts)) || 0
      })
    }
  }

  // 分数高的在前；同分先看是否通关，再按 userId 稳定排序
  entries.sort((a, b) => b.best - a.best || (b.passed ? 1 : 0) - (a.passed ? 1 : 0) || a.userId - b.userId)

  const total = entries.length
  const offset = Math.max(0, Number(o.offset) || 0)
  const limit = Math.max(1, Math.min(200, Number(o.limit) || 50))
  const slice = entries.slice(offset, offset + limit)
  const list = slice.map((x, i) => ({
    rank: offset + i + 1,
    userId: x.userId,
    name: x.name,
    best: x.best,
    passed: x.passed,
    attempts: x.attempts
  }))

  let myRank = null
  let myBest = null
  if (userId != null) {
    const idx = entries.findIndex(x => x.userId === userId)
    if (idx >= 0) {
      myRank = idx + 1
      myBest = entries[idx].best
    }
  }

  return {
    ok: true,
    code,
    list,
    total,
    offset,
    limit,
    hasMore: offset + list.length < total,
    myRank,
    myBest,
    myId: userId != null ? userId : null
  }
}

module.exports = { challengeLeaderboard, nodeLeaderboard }
