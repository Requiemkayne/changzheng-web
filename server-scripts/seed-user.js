const db = require('node:sqlite')
const D = 'C:\\changzheng\\site\\server\\data.db'
const USERNAME = '2402180313'

// 11 个节点（顺序与 nodes.js 一致）
const NODES = [
  'ruijin', 'xiangjiang', 'zunyi', 'sidu-chishui', 'jinshajiang',
  'daduhe', 'luding', 'xueshan', 'caodi', 'lazikou', 'huining'
]
// 正确率 80%：33 题里对 26 题 → 4 个节点 3 题全对(100) + 7 个节点对 2 题(67)
// 4*3 + 7*2 = 12 + 14 = 26 题正确 → 26/33 = 78.8%
const FULL = new Set(['ruijin', 'zunyi', 'jinshajiang', 'huining'])   // 这几个全对
let correctTotal = 0

const d = new db.DatabaseSync(D)
d.exec('PRAGMA busy_timeout = 8000')

const u = d.prepare("SELECT id, username, nickname FROM users WHERE username=?").get(USERNAME)
if (!u) { console.log('找不到账号 ' + USERNAME); process.exit(1) }
const stu = d.prepare('SELECT name FROM students WHERE student_no=?').get(USERNAME)
const realName = stu ? stu.name : ''

console.log('=== 修昵称 ===')
console.log('  改前: ' + u.nickname)
d.prepare('UPDATE users SET nickname=? WHERE id=?').run(realName, u.id)
console.log('  改后: ' + d.prepare('SELECT nickname FROM users WHERE id=?').get(u.id).nickname)

// 构造进度
const now = Date.now()
const checkins = {}
const quizScores = {}
let t = now - 11 * 86400000
for (const code of NODES) {
  checkins[code] = t
  const full = FULL.has(code)
  const best = full ? 100 : 67
  correctTotal += full ? 3 : 2
  quizScores[code] = {
    attempts: 1,
    best,
    passed: true,
    lastTime: t + 3600000
  }
  t += 86400000
}

const stats = { correctCount: correctTotal, totalCount: NODES.length * 3 }
const finalExam = { attempts: 0, best: 0, passed: false, lastTime: null }

const payload = {
  checkins,
  quizScores,
  finalExam,
  stats
}

console.log('\n=== 写进度 ===')
console.log('  打卡 ' + Object.keys(checkins).length + ' 个节点')
console.log('  答题 ' + Object.keys(quizScores).length + ' 个节点')
console.log('  正确 ' + stats.correctCount + ' / ' + stats.totalCount + ' = ' +
  (stats.correctCount / stats.totalCount * 100).toFixed(1) + '%')
let sum = 0
for (const k in quizScores) sum += quizScores[k].best
console.log('  节点总分 ' + sum + '（平均 ' + Math.round(sum / NODES.length) + '）')

const exists = d.prepare('SELECT user_id FROM progress WHERE user_id=?').get(u.id)
if (exists) {
  d.prepare('UPDATE progress SET checkins=?, quiz_scores=?, final_exam=?, stats=?, updated_at=? WHERE user_id=?')
    .run(JSON.stringify(checkins), JSON.stringify(quizScores), JSON.stringify(finalExam), JSON.stringify(stats), now, u.id)
  console.log('  （更新已有记录）')
} else {
  d.prepare('INSERT INTO progress (user_id, checkins, quiz_scores, final_exam, stats, updated_at) VALUES (?,?,?,?,?,?)')
    .run(u.id, JSON.stringify(checkins), JSON.stringify(quizScores), JSON.stringify(finalExam), JSON.stringify(stats), now)
  console.log('  （新建记录）')
}

// 知识竞赛：10 题 5 分满分 50，90% → 45 分（9 题对）
console.log('\n=== 写竞赛记录（90%） ===')
const existing = d.prepare("SELECT id FROM contests WHERE user_id=? AND status='done'").all(u.id)
for (const c of existing) d.prepare('DELETE FROM contests WHERE id=?').run(c.id)
const cq = {
  id: 'seed-' + Date.now(),
  user_id: u.id,
  status: 'done',
  questions: JSON.stringify([]),
  answers: JSON.stringify([]),
  score: 45,
  correct: 9,
  total: 10,
  duration_ms: 240000,
  created_at: now
}
d.prepare('INSERT INTO contests (user_id, status, questions, answers, score, correct, total, duration_ms, created_at) VALUES (?,?,?,?,?,?,?,?,?)')
  .run(cq.user_id, cq.status, cq.questions, cq.answers, cq.score, cq.correct, cq.total, cq.duration_ms, cq.created_at)
console.log('  已写入: 45/50 分, 9/10 题 = 90%')

d.exec('PRAGMA wal_checkpoint(TRUNCATE)')
console.log('\n=== 最终核对 ===')
const v = d.prepare('SELECT nickname FROM users WHERE id=?').get(u.id)
const vp = d.prepare('SELECT * FROM progress WHERE user_id=?').get(u.id)
const vq = JSON.parse(vp.quiz_scores || '{}')
const vs = JSON.parse(vp.stats || '{}')
let vsum = 0
for (const k in vq) vsum += vq[k].best
const vc = d.prepare("SELECT score, correct, total FROM contests WHERE user_id=? AND status='done' ORDER BY created_at DESC LIMIT 1").get(u.id)
console.log('  昵称: ' + v.nickname)
console.log('  打卡: ' + Object.keys(JSON.parse(vp.checkins || '{}')).length + ' / 11')
console.log('  答题: ' + Object.keys(vq).length + ' / 11 节点，总分 ' + vsum)
console.log('  正确率: ' + vs.correctCount + '/' + vs.totalCount + ' = ' + (vs.correctCount/vs.totalCount*100).toFixed(1) + '%')
console.log('  竞赛: ' + (vc ? (vc.score + '/50 分, ' + vc.correct + '/' + vc.total + ' 题 = ' + Math.round(vc.correct/vc.total*100) + '%') : '无'))
process.exit(0)
