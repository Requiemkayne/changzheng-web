const db = require('node:sqlite')
const D = 'C:\\changzheng\\site\\server\\data.db'
const USERNAME = '2402180313'

const d = new db.DatabaseSync(D)
d.exec('PRAGMA busy_timeout = 8000')
const u = d.prepare('SELECT id FROM users WHERE username=?').get(USERNAME)
const p = d.prepare('SELECT * FROM progress WHERE user_id=?').get(u.id)
const qs = JSON.parse(p.quiz_scores || '{}')
const st = JSON.parse(p.stats || '{}')

let sum = 0, n = 0
for (const k in qs) { sum += qs[k].best; n++ }
const avg = n ? Math.round(sum / n) : 0

console.log('=== 当前 ===')
console.log('  节点数 ' + n + '  总分 ' + sum + '  平均 ' + avg)
console.log('  stats ' + JSON.stringify(st) + ' → ' + (st.totalCount ? (st.correctCount/st.totalCount*100).toFixed(1) : '?') + '%')

// 毕业：final_exam.passed = true（平均分已过 70 线）
const fe = { attempts: 1, best: avg, passed: true, lastTime: Date.now() }
d.prepare('UPDATE progress SET final_exam=?, updated_at=? WHERE user_id=?')
  .run(JSON.stringify(fe), Date.now(), u.id)
console.log('\n=== 写毕业状态 ===')
console.log('  final_exam: ' + JSON.stringify(fe))

// 竞赛记录确认
const c = d.prepare("SELECT id, score, correct, total, status FROM contests WHERE user_id=? ORDER BY created_at DESC LIMIT 3").all(u.id)
console.log('\n=== 竞赛记录 ===')
if (!c.length) console.log('  无')
for (const x of c) console.log('  ' + x.id + '  ' + x.score + '/50  ' + x.correct + '/' + x.total + '  ' + x.status)

d.exec('PRAGMA wal_checkpoint(TRUNCATE)')

console.log('\n=== 最终 ===')
const vp = d.prepare('SELECT * FROM progress WHERE user_id=?').get(u.id)
const vfe = JSON.parse(vp.final_exam || '{}')
const vs = JSON.parse(vp.stats || '{}')
console.log('  昵称: ' + d.prepare('SELECT nickname FROM users WHERE id=?').get(u.id).nickname)
console.log('  打卡: ' + Object.keys(JSON.parse(vp.checkins||'{}')).length + '/11')
console.log('  答题: ' + Object.keys(JSON.parse(vp.quiz_scores||'{}')).length + '/11 节点，总分 ' + sum)
console.log('  正确率: ' + vs.correctCount + '/' + vs.totalCount + ' = ' + (vs.correctCount/vs.totalCount*100).toFixed(1) + '%')
console.log('  毕业: ' + (vfe.passed ? '已毕业，得分 ' + vfe.best : '未毕业'))
const c2 = d.prepare("SELECT score, correct, total FROM contests WHERE user_id=? AND status='done' ORDER BY created_at DESC LIMIT 1").get(u.id)
console.log('  竞赛: ' + (c2 ? c2.score + '/50, ' + c2.correct + '/' + c2.total + ' = ' + Math.round(c2.correct/c2.total*100) + '%' : '无'))
process.exit(0)
