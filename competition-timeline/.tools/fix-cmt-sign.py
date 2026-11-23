"""把三个正文页留言表单的「署名说明」换成「昵称输入框 + 署名说明」。

规则：用户可以起自己的昵称，但列表上公开显示的是「班级 + 学号」；
姓名只给管理后台看，所以这里要写清楚，免得学生以为自己填的昵称会露出去。
"""
import io
import os

BASE = r'C:\Users\韩贝台木公\Desktop\changzheng\competition-timeline'

OLD = '''              <p class="cmt-sign" id="cmt-sign">署名由登录账号决定：显示「班级 + 姓名」</p>
'''

NEW = '''              <label class="field" for="cmt-nick">
                <span class="field-label">昵称（选填）</span>
                <input class="cmt-input" id="cmt-nick" name="nickname" type="text" maxlength="16"
                       placeholder="给自己起个昵称，留空也行" autocomplete="nickname">
              </label>

              <p class="cmt-sign" id="cmt-sign">列表上显示「班级 + 学号」，昵称与姓名只有管理员可见</p>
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
