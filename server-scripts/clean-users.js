/**
 * 清理测试账号：只保留「正式录入的学生」+ admin + demo
 *
 * 判定口径：students 表里的 student_no 就是正式录入；
 * 其余 users 若既不在 students、也不是 admin / demo，就是历史测试账号。
 *
 * 用法：
 *   node clean-users.js <db路径> [--apply]
 * 不带 --apply 只打印计划，不动数据。
 */
const path = require('path')
const db = require('node:sqlite')

const DB = process.argv[2] || 'C:\\temp\\audit-now.db'
const APPLY = process.argv.includes('--apply')

// 这些账号即使不在 students 里也要保留：
//   admin —— 管理员
//   demo  —— 演示账号（页面 ?demo=1 用；但榜单查询里会把它排除掉）
const KEEP = new Set(['admin', 'demo'])

const d = new db.DatabaseSync(DB)
d.exec('PRAGMA busy_timeout = 8000')

const stu = new Set(d.prepare('SELECT student_no FROM students').all().map(r => r.student_no))
const users = d.prepare('SELECT id, username, nickname FROM users ORDER BY id').all()

const del = users.filter(u => !stu.has(u.username) && !KEEP.has(u.username))
const keep = users.filter(u => stu.has(u.username) || KEEP.has(u.username))

console.log('database: ' + DB)
console.log('users ' + users.length + '  ->  保留 ' + keep.length + ' / 删除 ' + del.length)
console.log('')
console.log('=== 将删除（' + del.length + ' 个） ===')
for (const u of del) console.log('  id=' + String(u.id).padStart(4) + '  ' + String(u.username).padEnd(20) + '  昵称: ' + (u.nickname || ''))
console.log('')
console.log('=== 保留的非学生账号 ===')
for (const u of keep.filter(x => !stu.has(x.username))) console.log('  id=' + String(u.id).padStart(4) + '  ' + String(u.username).padEnd(20) + '  昵称: ' + (u.nickname || ''))

if (!APPLY) {
  console.log('\n（未加 --apply，只打印计划，未改动）')
  process.exit(0)
}

// 级联删：progress / sessions / checkin_logs 里属于这些 user_id 的行
const ids = del.map(u => u.id)
if (ids.length) {
  const ph = ids.map(() => '?').join(',')
  d.exec('BEGIN')
  try {
    const r1 = d.prepare('DELETE FROM progress WHERE user_id IN (' + ph + ')').run(...ids)
    const r2 = d.prepare('DELETE FROM sessions WHERE user_id IN (' + ph + ')').run(...ids)
    let r3 = { changes: 0 }
    try { r3 = d.prepare('DELETE FROM checkin_logs WHERE user_id IN (' + ph + ')').run(...ids) } catch (e) {}
    const r4 = d.prepare('DELETE FROM users WHERE id IN (' + ph + ')').run(...ids)
    d.exec('COMMIT')
    console.log('\n=== 已删除 ===')
    console.log('  progress     ' + (r1.changes || 0))
    console.log('  sessions     ' + (r2.changes || 0))
    console.log('  checkin_logs ' + (r3.changes || 0))
    console.log('  users        ' + (r4.changes || 0))
  } catch (e) {
    d.exec('ROLLBACK')
    console.log('\n删除失败已回滚: ' + e.message)
    process.exit(1)
  }
}

// 复核
const after = d.prepare('SELECT COUNT(*) n FROM users').get().n
const prog = d.prepare('SELECT COUNT(*) n FROM progress').get().n
console.log('\n复核: users ' + after + ' / progress ' + prog)
d.exec('PRAGMA wal_checkpoint(TRUNCATE)')
process.exit(0)
