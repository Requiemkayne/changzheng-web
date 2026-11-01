r"""学生名单同步脚本：Excel → 主站 students 表 + users 账号

用法（在仓库根目录）：
    # 多年级一起导入（推荐）
    python tools\sync-students.py "C:\...\24级.xlsx" "C:\...\25级.xlsx" "C:\...\26级.xlsx"
    # 单个文件
    python tools\sync-students.py "C:\Users\xx\Desktop\学生信息表.xlsx"
    # 不传路径时读桌面默认的「学生信息表.xlsx」
    python tools\sync-students.py
    # 只预览，不写库
    python tools\sync-students.py --dry-run 文件1 文件2

设计取舍：
  · **Excel 是唯一事实来源**，每次运行都是「全量对齐」：
      - 新学号        → students 新增 + users 建号（密码取表格，没有就用 111111）
      - 已有学号      → 更新姓名/班级；密码变了才重写哈希并踢掉旧会话
      - Excel 里删掉的 → students 标记 removed；users **保留**（进度不能丢）
  · 支持多文件、多 sheet：每个 sheet 按表头名认列，空 sheet 自动跳过
  · 表头别名容错：班级代码/班级、校内学号/学号/账号、姓名/学生姓名、密码/初始密码
  · 学号必须是 10 位纯数字，不合格的行会列出来并跳过
  · 密码用 hashlib.scrypt 派生，参数与 server/auth.js 完全一致
    （N=16384, r=8, p=1, keylen=32，盐 16 字节 hex），已实测两边结果相同
  · students 表存明文密码：名单里本来就是明文，老师需要能查到初始密码
"""
import hashlib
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
DEFAULT_PASSWORD = '111111'

# 表头别名：容忍各年级名单用不同叫法
COL_ALIAS = {
    'student_no': ('校内学号', '学号', '学生学号', '账号', 'username'),
    'name': ('姓名', '学生姓名', '名字', 'name'),
    'password': ('密码', '初始密码', 'password'),
    'class_name': ('班级代码', '班级', '所在班级', 'class'),
    'grade': ('年级',),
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


def match_columns(header):
    idx = {}
    for key, aliases in COL_ALIAS.items():
        for i, h in enumerate(header):
            if h in aliases:
                idx[key] = i
                break
    return idx


def load_from_file(path):
    """读一个 xlsx 里的所有 sheet，返回 (rows, per_sheet_info)"""
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
    info = []
    fname = os.path.basename(path)
    base_grade = fname.split('.')[0]
    fallback_grade = base_grade if base_grade.endswith('级') else ''

    for ws in wb.worksheets:
        raw = list(ws.iter_rows(values_only=True))
        if not raw:
            continue
        header = [('' if c is None else str(c).strip()) for c in raw[0]]
        idx = match_columns(header)
        if 'student_no' not in idx or 'name' not in idx:
            info.append({'sheet': ws.title, 'skipped': True, 'header': header})
            continue
        got = 0
        for r in raw[1:]:
            def cell(k):
                return r[idx[k]] if (k in idx and idx[k] < len(r)) else None

            no = norm_no(cell('student_no'))
            if not no:
                continue
            name = ('' if cell('name') is None else str(cell('name')).strip())
            pwd = norm_no(cell('password')) or DEFAULT_PASSWORD
            cls = ('' if cell('class_name') is None else str(cell('class_name')).strip())
            grade = ('' if cell('grade') is None else str(cell('grade')).strip()) or fallback_grade
            out.append({
                'student_no': no, 'name': name, 'password': pwd,
                'class_name': cls, 'grade': grade, 'source': fname, 'sheet': ws.title,
            })
            got += 1
        info.append({'sheet': ws.title, 'skipped': False, 'header': header, 'rows': got})
    wb.close()
    return out, info


def valid_no(no):
    return no.isdigit() and len(no) == 10


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dry = '--dry-run' in sys.argv
    paths = args if args else [DEFAULT_XLSX]

    missing = [p for p in paths if not os.path.exists(p)]
    if missing:
        sys.exit('找不到名单文件：\n  ' + '\n  '.join(missing))

    all_rows = []
    print('读取名单：')
    for p in paths:
        rows, info = load_from_file(p)
        all_rows.extend(rows)
        print('  %s  有效 %d 行' % (os.path.basename(p), len(rows)))
        for s in info:
            if s.get('skipped'):
                print('     [跳过 sheet %s] 表头里找不到学号/姓名：%s' % (s['sheet'], s['header']))
            else:
                print('     [%s] %d 行（表头 %s）' % (s['sheet'], s['rows'], s['header']))

    # 学号合法性 + 去重
    bad = [r for r in all_rows if not valid_no(r['student_no'])]
    good = [r for r in all_rows if valid_no(r['student_no'])]

    seen = {}
    dup = []
    for r in good:
        if r['student_no'] in seen:
            dup.append((r['student_no'], seen[r['student_no']]['source'], r['source']))
        seen[r['student_no']] = r
    unique = list(seen.values())

    print('\n合计 %d 行：合法 %d，非法 %d，重复学号 %d'
          % (len(all_rows), len(good), len(bad), len(dup)))
    if bad:
        print('  非法学号（不是 10 位数字）：' + ', '.join(
            r['student_no'] + '(' + r['source'] + ')' for r in bad[:10]))
    if dup:
        print('  重复学号（保留后出现的）：' + ', '.join('%s(%s → %s)' % d for d in dup[:10]))

    # 按班级汇总
    by_cls = {}
    for r in unique:
        key = (r['grade'] or '-', r['class_name'] or '-')
        by_cls[key] = by_cls.get(key, 0) + 1
    print('\n班级分布（%d 个班）：' % len(by_cls))
    for (g, c), n in sorted(by_cls.items()):
        print('  %s %s: %d 人' % (g, c, n))

    if dry:
        print('\n[dry-run] 不写库。')
        for r in unique[:5]:
            print('  样本:', r['student_no'], r['name'], r['password'], r['grade'], r['class_name'])
        return

    # ---------- 写库 ----------
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA journal_mode = WAL')
    conn.execute('PRAGMA foreign_keys = ON')

    now = int(time.time() * 1000)
    created = updated = unchanged = pwd_changed = 0

    total = len(unique)
    for i, r in enumerate(unique, 1):
        no, name, pwd = r['student_no'], r['name'], r['password']
        cls = r['class_name']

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

        u = conn.execute('SELECT id, salt, hash FROM users WHERE username = ?', (no,)).fetchone()
        if u is None:
            salt = pick_salt()
            conn.execute(
                'INSERT INTO users (username, salt, hash, nickname, created_at) VALUES (?, ?, ?, ?, ?)',
                (no, salt, hash_password(pwd, salt), name, now)
            )
        else:
            if st is None or st['password'] != pwd:
                salt = pick_salt()
                conn.execute('UPDATE users SET salt = ?, hash = ?, nickname = ? WHERE id = ?',
                             (salt, hash_password(pwd, salt), name, u['id']))
                conn.execute('DELETE FROM sessions WHERE user_id = ?', (u['id'],))
            else:
                conn.execute('UPDATE users SET nickname = ? WHERE id = ?', (name, u['id']))

        if i % 100 == 0:
            print('  已处理 %d / %d ...' % (i, total))

    # 名单里没有的 → 标记 removed（users 保留，进度不丢）
    keep = {r['student_no'] for r in unique}
    removed = 0
    for st in conn.execute("SELECT student_no FROM students WHERE status = 'active'").fetchall():
        if st['student_no'] not in keep:
            conn.execute("UPDATE students SET status = 'removed', updated_at = ? WHERE student_no = ?",
                         (now, st['student_no']))
            removed += 1

    conn.commit()
    total_st = conn.execute('SELECT COUNT(*) AS n FROM students').fetchone()['n']
    active = conn.execute("SELECT COUNT(*) AS n FROM students WHERE status = 'active'").fetchone()['n']
    total_users = conn.execute('SELECT COUNT(*) AS n FROM users').fetchone()['n']
    conn.close()

    print('\n同步完成：')
    print('  新增      %d 个' % created)
    print('  更新      %d 个（其中改密码 %d 个）' % (updated, pwd_changed))
    print('  无变化    %d 个' % unchanged)
    print('  标记移除  %d 个（users 账号保留，进度不丢）' % removed)
    print('  students 共 %d 条（active %d）' % (total_st, active))
    print('  users    共 %d 条' % total_users)


if __name__ == '__main__':
    main()
