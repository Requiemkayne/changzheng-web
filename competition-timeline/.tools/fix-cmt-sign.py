"""更新三个正文页留言表单的署名说明。

规则变了：公开列表显示「班级 + 昵称」，学号与真名只有管理后台看得到。
"""
import io
import os

BASE = r'C:\Users\韩贝台木公\Desktop\changzheng\competition-timeline'

OLD = '''              <p class="cmt-sign" id="cmt-sign">列表上显示「班级 + 学号」，昵称与姓名只有管理员可见</p>
'''

NEW = '''              <p class="cmt-sign" id="cmt-sign">列表上显示「班级 + 昵称」，学号与姓名只有管理员可见</p>
'''

for name in ('series-1.html', 'series-2.html', 'series-3.html'):
    path = os.path.join(BASE, name)
    text = io.open(path, encoding='utf-8', newline='').read()
    n = text.count(OLD)
    if n != 1:
        print('  ! %s 命中 %d 次，跳过' % (name, n))
        continue
    text = text.replace(OLD, NEW, 1)
    io.open(path, 'w', encoding='utf-8', newline='').write(text)
    print('  ✓ %s 已更新' % name)
