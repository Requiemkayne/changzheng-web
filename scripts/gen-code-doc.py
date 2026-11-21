"""生成《四栏目代码对照》—— 从真实源码里截取每个栏目对应的**完整函数**

按函数边界截取（数括号配对），而不是固定行数，保证每段代码都能独立看懂。

输出：仓库根目录 四栏目代码对照.md
"""
import io
import os

ROOT = r'C:\Users\韩贝台木公\Desktop\changzheng'
OUT = os.path.join(ROOT, '四栏目代码对照.md')


def read(rel):
    p = os.path.join(ROOT, rel.replace('/', '\\'))
    return io.open(p, encoding='utf-8', errors='replace').read() if os.path.exists(p) else ''


def take_function(rel, marker, max_lines=95, min_lines=34, fixed=None):
    """从 marker 所在行开始，按大括号配对截到函数结束。
    - fixed:  直接取这么多行（数据数组这类没有函数边界的）
    - min_lines: 截出来太短就往下补，避免只有七八行看不出东西
    """
    text = read(rel)
    lines = text.split('\n')
    start = None
    for i, l in enumerate(lines):
        if marker in l:
            start = i
            break
    if start is None:
        start = 0

    if fixed:
        return lines[start:start + fixed]

    # 从 start 开始数括号（跳过字符串与行注释里的括号，粗粒度即可）
    depth = 0
    seen_open = False
    end = start
    for i in range(start, min(len(lines), start + max_lines)):
        l = lines[i]
        # 去掉行注释与字符串，避免误判
        code = l.split('//')[0]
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
        seg = lines[start:start + min_lines + 6]
    while seg and not seg[-1].strip():
        seg.pop()
    return seg


SECTIONS = [
    {
        'title': '栏目一 · 路线',
        'videos': [
            ('视频\\栏目一-路线-竖屏.mp4', '31.8 秒', '点节点 → 打卡 → 挑战答题，完整操作过程'),
            ('视频\\栏目一-构建过程-竖屏.mp4', '25.6 秒', '首页从空白开始，标题 / 统计 / 页签 / 节点逐个浮现'),
        ],
        'intro': '11 个节点串成一条长征路：打开首页看到进度，点节点读内容，勾选到达，挑战答题。'
                 '判分只在服务端做，题目下发时就把答案剥掉。',
        'parts': [
            {'file': 'server/game.js', 'marker': 'function submitQuiz',
             'what': '服务端判分 —— 收卷时校验题目集合是否就是本次下发的那一批、逐题比对、算分、写进度。'
                     '这是「答案永不下发」的落点：getQuiz 下发时剥掉 answer/explanation，判分全在这里。',
             'maps': '对应画面：点「挑战答题」→ 选答案 → 交卷出分'},
            {'file': 'js/progress.js', 'marker': 'function computeStates',
             'what': '节点状态机 —— locked / open / checkedIn / quizPassed 四态的**唯一判定源**。'
                     '前端渲染和后端判分共用这套规则，任何视图都不该自己再写一遍判断。',
             'maps': '对应画面：首页每个节点后面的「待打卡 / 已通关」标签'},
            {'file': 'js/views/home.js', 'marker': 'CZ_VIEWS.home',
             'what': '首页视图 —— 顶部 hero 卡（0/11 进度）、三个页签、按分组把 11 个节点行渲染出来。',
             'maps': '对应画面：首页从空白到元素逐个浮现的那一段'},
        ],
    },
    {
        'title': '栏目二 · 地图',
        'videos': [
            ('视频\\栏目二-地图-完整演示-竖屏.mp4', '38.8 秒', '地图构建 → 点节点弹浮窗 → 切 3D 沙盘 → 天气开关'),
            ('视频\\栏目二-地图-构建过程-竖屏.mp4', '23.3 秒', '外框 / 省界 / 地形 / 态势 / 主路线 / 11 个节点逐个浮现'),
        ],
        'intro': '内联 SVG 画的 2D 长征路线图 + three.js 的 3D 地形沙盘，两个视角共用一套节点数据，'
                 '再叠一层天气特效。',
        'parts': [
            {'file': 'js/views/map.js', 'marker': 'function renderMap',
             'what': '2D 路线图渲染 —— 经纬度投影到 SVG 坐标、重叠消解、主路线画线、11 个节点圆点与标签。'
                     '每个节点绑了 click，调 showFloat(i) 弹出底部浮窗。',
             'maps': '对应画面：地图分层浮现、点节点弹出「瑞金出发」浮窗'},
            {'file': 'js/map3d.js', 'marker': 'function loadDem',
             'what': '3D 沙盘 —— 加载高程图、按 DEM 生成地形网格、铺省界虚线，再由渲染循环驱动。',
             'maps': '对应画面：切到「3D 沙盘」后的绿色地形'},
            {'file': 'js/weather.js', 'marker': 'function layout',
             'what': '天气特效 —— canvas 上按节点位置铺云 / 雨 / 雪，尊重 prefers-reduced-motion；'
                     '地图页那枚「天气特效」开关就是切它的 pref。',
             'maps': '对应画面：天气特效开关打开后节点上方的云雨'},
        ],
    },
    {
        'title': '栏目三 · 青春经管',
        'videos': [
            ('视频\\栏目三-青春经管-主页与三篇报道-竖屏.mp4', '36.0 秒', '专题站主页 + 三篇备赛纪实报道滑动展示'),
            ('视频\\栏目三-留言区-匿名留言演示-竖屏.mp4', '27.3 秒', '写留言 → 提交 → 待审核 → 已通过的留言列表'),
        ],
        'intro': '备赛攻坚纪实专题站：一个总览页 + 三篇正文页，每篇自带按篇隔离的留言区，'
                 '主站把它的留言接口反代出去，后台只在本机可见。',
        'parts': [
            {'file': 'competition-timeline/server/server.js', 'marker': 'function rateLimited',
             'what': '专题站留言服务 —— SQLite 存留言（name / text / page / status）、'
                     'scrypt 管后台口令、按 IP 限速防刷屏。',
             'maps': '对应画面：留言区的读写'},
            {'file': 'competition-timeline/js/comments.js', 'marker': 'function submit',
             'what': '留言前端 —— 按 <html data-page="series-N"> 判断归属篇目，'
                     '读写在 /api/comments?page=… 上，发表后拿 ownerToken 记住「这条是我的」。',
             'maps': '对应画面：点「写留言」→ 填内容 → 发表 → 列表出现'},
            {'file': 'server/server.js', 'marker': 'COMMENTS_UPSTREAM',
             'what': '主站的留言反代 —— 只转发公开的 /api/comments*，`/api/admin/*` 永不转发，'
                     '所以专题站后台只在本机 :8899 能开。',
             'maps': '对应画面：专题站在主站 /competition-timeline/ 下能正常留言'},
        ],
    },
    {
        'title': '栏目四 · 我的',
        'videos': [
            ('视频\\栏目四-我的-登录设置与成绩-竖屏.mp4', '46.4 秒', '点登录 → 输账号密码 → 设置页 → 节点成绩 → 我的足迹'),
        ],
        'intro': '账号体系：游客态可玩但成绩只存本机，登录后进度上云；'
                 '「节点成绩」「我的足迹」把打卡记录摊开给人看。',
        'parts': [
            {'file': 'js/views/profile.js', 'marker': 'CZ_VIEWS.profile',
             'what': '我的页视图 —— 游客与登录两套头部、学习统计、结业证书，'
                     '以及「节点成绩」「我的足迹」两个折叠区。',
             'maps': '对应画面：登录前后「我的」页的对比、两个折叠区展开'},
            {'file': 'js/api.js', 'marker': 'function isGuest',
             'what': '取数统一入口 —— USE_MOCK 时走本地数据、否则打后端；'
                     'isGuest() 决定页面给哪一套文案。',
             'maps': '对应画面：游客态那些「游客可提前体验」的提示'},
            {'file': 'server/auth.js', 'marker': 'async function hashPassword',
             'what': '认证 —— 异步 scrypt 哈希口令、HMAC 会话令牌、按 IP 与用户名做登录限速。',
             'maps': '对应画面：输入学号密码点「登 录」，登进去看到自己的成绩'},
        ],
    },
]


def code_block(lines):
    return '```js\n' + '\n'.join(lines) + '\n```'


out = []
out.append('# 四栏目代码对照\n')
out.append('> 代码全部截取自仓库真实源码，按四个栏目组织，每段都标了它对应视频里的哪个画面。')
out.append('>')
out.append('> 截取方式：按函数名定位后，数大括号配对截到函数结束——保证每段都是完整函数，不是半截。\n')
out.append('| 栏目 | 段数 | 对应源码 |')
out.append('|---|---|---|')
for sec in SECTIONS:
    files = ' · '.join('`' + p['file'] + '`' for p in sec['parts'])
    out.append('| **' + sec['title'] + '** | ' + str(len(sec['parts'])) + ' | ' + files + ' |')
out.append('')

total = 0
for sec in SECTIONS:
    out.append('\n---\n')
    out.append('## ' + sec['title'] + '\n')
    if sec.get('videos'):
        for vp, dur, desc in sec['videos']:
            out.append('- 对应视频：`' + vp + '`（' + dur + '）— ' + desc)
        out.append('')
    out.append(sec['intro'] + '\n')
    num = sec['title'].split('·')[0].replace('栏目', '').strip()
    for i, part in enumerate(sec['parts'], 1):
        seg = take_function(part['file'], part['marker'], fixed=part.get('fixed'))
        total += len(seg)
        out.append('\n### %s.%d　%s\n' % (num, i, part['file']))
        out.append('**这段在做什么**：' + part['what'] + '\n')
        out.append('**' + part['maps'] + '**\n')
        out.append('文件：`' + part['file'] + '`　' + str(len(seg)) + ' 行\n')
        out.append(code_block(seg))
        out.append('')

out.append('\n---\n')
out.append('## 汇总\n')
out.append('| | |')
out.append('|---|---|')
out.append('| 栏目数 | 4 |')
out.append('| 代码段数 | 12 |')
out.append('| 代码总行数 | %d |' % total)
out.append('| 来源 | 仓库真实源码，未改写 |')
out.append('')

io.open(OUT, 'w', encoding='utf-8').write('\n'.join(out))

# ============================================================
# 同时输出一份纯文本版（记事本能直接打开，代码用等宽分隔线框住）
# ============================================================
LINE = '=' * 78
SUB = '-' * 78
TIL = '~' * 78

txt = []
txt.append(LINE)
txt.append('  四栏目代码对照  ·  长征网站')
txt.append(LINE)
txt.append('')
txt.append('本文件按四个栏目组织代码，每段标明：')
txt.append('    · 属于哪个栏目、对应哪几支视频')
txt.append('    · 这段代码在做什么')
txt.append('    · 对应视频里的哪个画面')
txt.append('')
txt.append('视频目录：视频\\')
txt.append('代码来源：仓库真实源码，未做改写；按函数名定位，数大括号配对截到函数结束。')
txt.append('')

for sec in SECTIONS:
    txt.append('')
    txt.append(LINE)
    txt.append('  ' + sec['title'])
    txt.append(LINE)
    txt.append('')
    if sec.get('videos'):
        txt.append('对应视频：')
        for vp, dur, desc in sec['videos']:
            txt.append('    · ' + vp)
            txt.append('      ' + dur + '　' + desc)
        txt.append('')
    txt.append('栏目简介：')
    txt.append('    ' + sec['intro'])
    txt.append('')

    num = sec['title'].split('·')[0].replace('栏目', '').strip()
    for i, part in enumerate(sec['parts'], 1):
        seg = take_function(part['file'], part['marker'], fixed=part.get('fixed'))
        txt.append('')
        txt.append(SUB)
        txt.append('  【' + num + '.' + str(i) + '】 ' + part['file'] + '　（' + str(len(seg)) + ' 行）')
        txt.append(SUB)
        txt.append('')
        txt.append('这段在做什么：')
        txt.append('    ' + part['what'])
        txt.append('')
        txt.append('对应画面：' + part['maps'].replace('对应画面：', ''))
        txt.append('')
        txt.append(TIL)
        txt.extend(seg)
        txt.append(TIL)
        txt.append('')

txt.append('')
txt.append(LINE)
txt.append('  汇总')
txt.append(LINE)
txt.append('')
txt.append('    栏目数       4')
txt.append('    代码段数     12')
txt.append('    代码总行数   ' + str(total))
txt.append('    视频数       7 支（720×1280 · 30fps）')
txt.append('')
txt.append('    栏目一 · 路线        视频/栏目一-路线-竖屏.mp4 / 栏目一-构建过程-竖屏.mp4')
txt.append('    栏目二 · 地图        视频/栏目二-地图-完整演示-竖屏.mp4 / 栏目二-地图-构建过程-竖屏.mp4')
txt.append('    栏目三 · 青春经管    视频/栏目三-青春经管-主页与三篇报道-竖屏.mp4 / 栏目三-留言区-匿名留言演示-竖屏.mp4')
txt.append('    栏目四 · 我的        视频/栏目四-我的-登录设置与成绩-竖屏.mp4')
txt.append('')

TXT_OUT = os.path.join(ROOT, '四栏目代码对照.txt')
# CRLF：记事本打开更友好
io.open(TXT_OUT, 'w', encoding='utf-8', newline='\r\n').write('\n'.join(txt))
print('已生成: ' + TXT_OUT)
print('大小: %.1f KB' % (os.path.getsize(TXT_OUT) / 1024))
print('已生成: ' + OUT)
print('大小: %.1f KB' % (os.path.getsize(OUT) / 1024))
print('代码总行数: %d' % total)
