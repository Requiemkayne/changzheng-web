"""把三个正文页留言表单里的「昵称」输入框换成只读署名说明。

背景：署名改由主站按登录账号注入「班级 + 姓名」，前端不再采集昵称。
留着输入框会误导用户（填了也不生效，还会以为是自己填错了）。
"""
import io
import os

BASE = r'C:\Users\韩贝台木公\Desktop\changzheng\competition-timeline'

OLD = '''              <label class="field" for="cmt-name">
                <span class="field-label">昵称</span>
                <input class="cmt-input" id="cmt-name" name="name" type="text" maxlength="16"
                       placeholder="可不填，默认显示「匿名」" autocomplete="nickname">
              </label>
'''

NEW = '''              <p class="cmt-sign" id="cmt-sign">署名由登录账号决定：显示「班级 + 姓名」</p>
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
    print('  ✓ %s 已替换' % name)
