"""更新宣传板：加载项目衬线字体、按人员任务分配表重排鸣谢、统一字体体系。

背景：
  · banner.html 原来完全没加载 fonts/noto-serif-sc.css，靠系统字体，
    不同机器渲染出来的字型不统一（有的有 Noto、有的回退宋体）。
  · 鸣谢名单是旧版（只有绘画创作 / 绘画组 / 网站开发三类），
    与最新的《人员任务分配》对不上，且分组口径也变了。

用法：python scripts/update-banner.py
"""
import io
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BANNER = os.path.join(ROOT, '宣传板', 'banner.html')

# ---------- 1. head 里补字体 ----------
OLD_HEAD = '<title>长征网站宣传板</title>\n<style>'
NEW_HEAD = ('<title>长征网站宣传板</title>\n'
            '<!-- 用项目自带的衬线子集，保证在任何机器上字型一致 -->\n'
            '<link rel="stylesheet" href="../fonts/noto-serif-sc.css">\n'
            '<style>')

# ---------- 2. :root 里加字体令牌 ----------
OLD_ROOT_TAIL = "    --muted: #6E6350;\n  }"
NEW_ROOT_TAIL = ("    --muted: #6E6350;\n"
                 "    --font-serif: \"Noto Serif SC\", \"Songti SC\", \"SimSun\", serif;\n"
                 "  }")

# ---------- 3. 鸣谢 CSS 整段替换 ----------
OLD_CSS_START = "  /* ---------- 五、鸣谢（半透明小字） ---------- */"
OLD_CSS_END = "  /* ---------- 六、页脚 ---------- */"

NEW_CSS = '''  /* ---------- 五、鸣谢 ---------- */
  /* 九类分工用「左列组名 + 右列名单」的两列网格对齐，
     组名统一金色 900、名单统一米白 700，行高与字号一个尺度走到底 */
  .credits {
    margin-top: 26px;
    padding: 24px 26px 22px;
    border-top: 1px solid rgba(232,200,106,.22);
    border-bottom: 1px solid rgba(232,200,106,.22);
    text-align: center;
  }
  .credits .ct {
    font-family: var(--font-serif);
    font-weight: 900;
    font-size: 22px;
    letter-spacing: 10px;
    color: var(--gold-light);
    margin-bottom: 15px;
  }
  .credits .list {
    display: grid;
    grid-template-columns: 112px 1fr;
    column-gap: 16px;
    row-gap: 4px;
    width: 1010px;
    margin: 0 auto;
    text-align: left;
  }
  .credits .role {
    font-family: var(--font-serif);
    font-weight: 900;
    font-size: 15px;
    line-height: 1.72;
    letter-spacing: 1.5px;
    color: var(--gold-light);
    text-align: right;
    white-space: nowrap;
  }
  .credits .names {
    font-family: var(--font-serif);
    font-weight: 700;
    font-size: 16.5px;
    line-height: 1.72;
    letter-spacing: .4px;
    color: rgba(255,243,206,.92);
    font-variant-numeric: tabular-nums;
  }
  .credits .thanks {
    margin-top: 15px;
    font-family: var(--font-serif);
    font-weight: 900;
    font-size: 17px;
    line-height: 1.7;
    color: var(--gold-light);
    letter-spacing: 1.5px;
  }

'''

# ---------- 4. 鸣谢 HTML 整段替换（按 2026-11《人员任务分配》） ----------
OLD_HTML_START = '    <div class="credits">'
OLD_HTML_END = '  <div class="footer">'

NEW_HTML = '''    <div class="credits">
      <div class="ct">鸣 谢</div>
      <div class="list">
        <div class="role">活动策划</div>
        <div class="names">25001 魏楚禾</div>

        <div class="role">技术总负责</div>
        <div class="names">24003 李文杨</div>

        <div class="role">活动设计</div>
        <div class="names">25003 倪小雅</div>

        <div class="role">技术支持</div>
        <div class="names">24003 韩贻松、张芾源　·　26001 吴天骋</div>

        <div class="role">视频剪辑</div>
        <div class="names">25003 倪小雅、张天翊、沈熙媛</div>

        <div class="role">视频配音</div>
        <div class="names">24001 裴若涵</div>

        <div class="role">绘画作品</div>
        <div class="names">25003 倪小雅、张天翊　·　25002 段雨涵、范婧安、叶欣莲　·　26002 赵依辰、杨竣元、姜宝言、何云阶、林子萱</div>

        <div class="role">文案设计</div>
        <div class="names">25001 魏楚禾　·　25009 陈竞雄　·　26001 陆言、王品懿、薛天翊　·　26008 陆宇飞</div>

        <div class="role">活动布置</div>
        <div class="names">25003 倪小雅、张天翊　·　25002 周乐臻　·　26001 凌筱彧、唐浩严　·　26008 陆宇飞、丁纬源</div>
      </div>

      <div class="thanks">感谢所有参与此项目的老师、同学和工作人员，感谢各位的付出</div>
    </div>

'''


def replace_between(text, start_marker, end_marker, new):
    i = text.find(start_marker)
    if i < 0:
        raise SystemExit('找不到起标记: ' + start_marker[:40])
    j = text.find(end_marker, i)
    if j < 0:
        raise SystemExit('找不到止标记: ' + end_marker[:40])
    return text[:i] + new + text[j:]


def main():
    t = io.open(BANNER, encoding='utf-8', newline='').read()
    orig_len = len(t)

    if OLD_HEAD not in t:
        raise SystemExit('head 锚点不匹配')
    t = t.replace(OLD_HEAD, NEW_HEAD, 1)

    if OLD_ROOT_TAIL not in t:
        raise SystemExit(':root 锚点不匹配')
    t = t.replace(OLD_ROOT_TAIL, NEW_ROOT_TAIL, 1)

    t = replace_between(t, OLD_CSS_START, OLD_CSS_END, NEW_CSS)
    t = replace_between(t, OLD_HTML_START, OLD_HTML_END, NEW_HTML)

    io.open(BANNER, 'w', encoding='utf-8', newline='\n').write(t)
    print('  原 %d 字节 → 现 %d 字节' % (orig_len, len(t)))
    print('  字体 link、:root 令牌、鸣谢 CSS、鸣谢 HTML 均已更新')


if __name__ == '__main__':
    main()
