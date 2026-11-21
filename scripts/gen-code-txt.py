"""把四个栏目的代码分成四个 txt，只放代码（每段前面标一行文件名）

输出到仓库根目录：
  栏目一-路线.txt
  栏目二-地图.txt
  栏目三-青春经管.txt
  栏目四-我的.txt
"""
import io
import os

ROOT = r'C:\Users\韩贝台木公\Desktop\changzheng'


def read(rel):
    p = os.path.join(ROOT, rel.replace('/', '\\'))
    return io.open(p, encoding='utf-8', errors='replace').read() if os.path.exists(p) else ''


def take_function(rel, marker, max_lines=95, min_lines=34):
    """按函数名定位，数大括号配对截到函数结束；太短就往下补"""
    lines = read(rel).split('\n')
    start = 0
    for i, l in enumerate(lines):
        if marker in l:
            start = i
            break

    depth = 0
    seen_open = False
    end = start
    for i in range(start, min(len(lines), start + max_lines)):
        code = lines[i].split('//')[0]
        for ch in code:
            if ch == '{':
                depth += 1
                seen_open = True
            elif ch == '}':
                depth -= 1
        end = i
        if seen_open and depth <= 0:
            break

    seg = lines[start:end + 1]
    if len(seg) < min_lines:
        seg = lines[start:start + min_lines]
    while seg and not seg[-1].strip():
        seg.pop()
    return seg


# 每个栏目：输出文件名 + 要放的代码段（文件名, 定位标记）
PLAN = {
    '栏目一-路线': [
        ('server/game.js', 'function submitQuiz'),
        ('js/progress.js', 'function computeStates'),
        ('js/views/home.js', 'CZ_VIEWS.home'),
    ],
    '栏目二-地图': [
        ('js/views/map.js', 'function renderMap'),
        ('js/map3d.js', 'function loadDem'),
        ('js/weather.js', 'function layout'),
    ],
    '栏目三-青春经管': [
        ('competition-timeline/server/server.js', 'function rateLimited'),
        ('competition-timeline/js/comments.js', 'function submit'),
        ('server/server.js', 'COMMENTS_UPSTREAM'),
    ],
    '栏目四-我的': [
        ('js/views/profile.js', 'CZ_VIEWS.profile'),
        ('js/api.js', 'function isGuest'),
        ('server/auth.js', 'async function hashPassword'),
    ],
}

for name, parts in PLAN.items():
    chunks = []
    for rel, marker in parts:
        seg = take_function(rel, marker)
        chunks.append('// ==================== ' + rel + ' ====================')
        chunks.append('')
        chunks.extend(seg)
        chunks.append('')
        chunks.append('')
    body = '\n'.join(chunks).rstrip() + '\n'
    out = os.path.join(ROOT, name + '.txt')
    io.open(out, 'w', encoding='utf-8', newline='\r\n').write(body)
    n = sum(len(take_function(r, m)) for r, m in parts)
    print('  %-22s %5.1f KB  %d 段 / %d 行' % (name + '.txt', os.path.getsize(out) / 1024, len(parts), n))

print('\n四个 txt 已生成在仓库根目录。')
