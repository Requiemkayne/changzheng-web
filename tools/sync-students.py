r"""学生名单同步脚本：Excel → 主站 students 表 + users 账号

用法（在仓库根目录）：
    python tools\sync-students.py
    python tools\sync-students.py "D:\名单\学生信息表.xlsx"
    python tools\sync-students.py --dry-run

设计取舍：
  · **Excel 是唯一事实来源**，每次运行都是「全量对齐」：
      - 新学号        → students 新增 + users 建号（密码取 Excel 里的值）
      - 已有学号      → 更新姓名/班级；密码变了才重写哈希并踢掉旧会话
      - Excel 里删掉的 → students 标记 removed；users **保留**（进度不能丢）
  · 密码用 hashlib.scrypt 派生，参数与 server/auth.js 完全一致
    （N=16384, r=8, p=1, keylen=32，盐 16 字节 hex），已实测两边结果相同。
  · students 表存明文密码：名单里本来就是明文，老师需要能查到初始密码。
"""
import hashlib
import io
import json
import os
import sqlite3
import sys
import time

try:
    import openpyxl
except ImportError:
    sys.exit('缺少 openpyxl：pip install openpyxl')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB = os.path.join(ROOT, 'server', 'data.db')
DEFAULT_XLSX = os.path.join(os.path.expanduser('~'), 'Desktop', '学生信息表.xlsx')

SCRYPT = dict(n=16384, r=8, p=1)
KEY_LEN = 32
MAXMEM = 64 * 1024 * 1024

# 表头别名：容忍名单里换个说法
COL_ALIAS = {
    'student_no': ('学号', '学生学号', '账号', 'username'),
    'name': ('姓名', '学生姓名', '名字', 'name'),
    'password': ('密码', '初始密码', 'password'),
    'class_name': ('班级', '所在班级', 'class'),
}


def pick_salt():
    return os.urandom(16).hex()


def hash_password(password, salt_hex):
    return hashlib.scrypt(
        password.encode('utf-8'),
        salt=bytes.fromhex(salt_hex),
        dklen=KEY_LEN,
        maxmem=MAXMEM,
        **SCRYPT
    ).hex()


def norm_no(v):
    """学号可能是数字或文本，统一成去空格、去小数点的字符串"""
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    s = str(v).strip()
    if s.endswith('.0'):
        s = s[:-2]
    return s.replace(' ', '')


def load_rows(xlsx):
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    ws = wb.worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        raise SystemExit('表格为空')

    header = [('' if c is None else str(c).strip()) for c in rows[0]]
    idx = {}
    for key, aliases in COL_ALIAS.items():
        for i, h in enumerate(header):
            if h in aliases:
                idx[key] = i
                break
    if 'student_no' not in idx or 'name' not in idx:
        raise SystemExit('表头里找不到「学号」或「姓名」，实际表头：%s' % header)

    out = []
    for r in rows[1:]:
        no = norm_no(r[idx['student_no']] if idx['student_no'] < len(r) else '')
        if not no:
            continue
        name = ('' if idx['name'] >= len(r) else r[idx['name']])
        pwd = ''
        if 'password' in idx and idx['password'] < len(r):
            pwd = norm_no(r[idx['password']])
        cls = ''
        if 'class_name' in idx and idx['class_name'] < len(r):
            cls = ('' if r[idx['class_name']] is None else str(r[idx['class_name']]).strip())
        out.append({'student_no': no, 'name': str(name or '').strip(), 'password': pwd or '111111', 'class_name': cls})
    return out


def valid_no(no):
    return no.isdigit() and 8 <= len(no) <= 12


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry-run' in sys.argv
    xlsx = args[0] if args else DEFAULT_XLSX
    if not os.path.exists(xlsx):
        sys.exit('找不到名单文件：%s' % xlsx)

    rows = load_rows(xlsx)
    bad = [r for r in rows if not valid_no(r['student_no'])]
    rows = [r for r in rows if valid_no(r['student_no'])]

    print('名单：%s' % xlsx)
    print('有效学号 %d 个%s' % (len(rows), ('，跳过非法 %d 个：%s' % (len(bad), [r['student_no'] for r in bad][:10])) if bad else ''))
    if dry:
        for r in rows:
            print('  [dry] %s  %s  %s  %s' % (r['student_no'], r['name'], r['password'], r['class_name'] or '-'))
        return

    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA journal_mode = WAL')
    conn.execute('PRAGMA foreign_keys = ON')

    now = int(time.time() * 1000)
    created = updated = unchanged = 0
    pwd_changed = 0

    for r in rows:
        no, name, pwd, cls = r['student_no'], r['name'], r['password'], r['class_name']

        # --- students 表 ---
        st = conn.execute('SELECT * FROM students WHERE student_no = ?', (no,)).fetchone()
        if st is None:
            conn.execute(
                'INSERT INTO students (student_no, name, class_name, password, status, imported_at, updated_at) '
                'VALUES (?, ?, ?, ?, ?, ?, ?)',
                (no, name, cls, pwd, 'active', now, now)
            )
            created += 1
        else:
            if (st['name'], st['class_name'], st['password'], st['status']) != (name, cls, pwd, 'active'):
                conn.execute(
                    'UPDATE students SET name = ?, class_name = ?, password = ?, status = ?, updated_at = ? '
                    'WHERE student_no = ?',
                    (name, cls, pwd, 'active', now, no)
                )
                if st['password'] != pwd:
                    pwd_changed += 1
                updated += 1
            else:
                unchanged += 1

        # --- users 表（登录账号）---
        u = conn.execute('SELECT id, salt, hash FROM users WHERE username = ?', (no,)).fetchone()
        if u is None:
            salt = pick_salt()
            conn.execute(
                'INSERT INTO users (username, salt, hash, nickname, created_at) VALUES (?, ?, ?, ?, ?)',
                (no, salt, hash_password(pwd, salt), name, now)
            )
        else:
            # 密码以名单为准；名单里的密码变了就重写哈希并清掉旧会话
            if st is None or st['password'] != pwd:
                salt = pick_salt()
                conn.execute('UPDATE users SET salt = ?, hash = ?, nickname = ? WHERE id = ?',
                             (salt, hash_password(pwd, salt), name, u['id']))
                conn.execute('DELETE FROM sessions WHERE user_id = ?', (u['id'],))
            else:
                conn.execute('UPDATE users SET nickname = ? WHERE id = ?', (name, u['id']))

    # 名单里没有的 → 标记 removed（users 保留，进度不丢）
    keep = {r['student_no'] for r in rows}
    removed = 0
    for st in conn.execute("SELECT student_no FROM students WHERE status = 'active'").fetchall():
        if st['student_no'] not in keep:
            conn.execute("UPDATE students SET status = 'removed', updated_at = ? WHERE student_no = ?", (now, st['student_no']))
            removed += 1

    conn.commit()
    total_students = conn.execute('SELECT COUNT(*) AS n FROM students').fetchone()['n']
    active = conn.execute("SELECT COUNT(*) AS n FROM students WHERE status = 'active'").fetchone()['n']
    total_users = conn.execute('SELECT COUNT(*) AS n FROM users').fetchone()['n']
    conn.close()

    print('\n同步完成：')
    print('  新增      %d 个' % created)
    print('  更新      %d 个（其中改密码 %d 个）' % (updated, pwd_changed))
    print('  无变化    %d 个' % unchanged)
    print('  标记移除  %d 个（users 账号保留，进度不丢）' % removed)
    print('  students 共 %d 条（active %d）' % (total_students, active))
    print('  users    共 %d 条' % total_users)


if __name__ == '__main__':
    main()
