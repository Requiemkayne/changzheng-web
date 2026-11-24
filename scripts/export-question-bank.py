"""把 server/question-bank.json 导成一份带答案的题库表格。

为什么单独出表格：老师出卷 / 校对 / 上课讲评时需要一眼看到「题目 + 正确答案 + 解析」，
直接翻 JSON 太费劲。

用法：python scripts/export-question-bank.py
输出：竞赛题库答案.xlsx（仓库根）
"""
import json
import os

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'server', 'question-bank.json')
DST = os.path.join(ROOT, '竞赛题库答案.xlsx')

LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

# 与站点同一套配色：深红表头 + 金棕高亮
RED_DARK = '8E2A38'
RED_BG = 'FBEAEA'
GOLD_DEEP = '8A6D1F'
GOLD_BG = 'FBF0C8'
GREY_BG = 'F6F4EF'


def main():
    with open(SRC, encoding='utf-8') as f:
        data = json.load(f)
    qs = data.get('questions', data)

    wb = Workbook()
    ws = wb.active
    ws.title = '题库与答案'

    headers = ['序号', '题号', '题目', 'A', 'B', 'C', 'D', '正确答案', '解析']
    ws.append(headers)

    thin = Side(style='thin', color='D9CDB8')
    border = Border(left=thin, right=thin, top=thin, bottom=thin)

    for c in range(1, len(headers) + 1):
        cell = ws.cell(row=1, column=c)
        cell.font = Font(bold=True, size=11, color='FFFFFF')
        cell.fill = PatternFill('solid', fgColor=RED_DARK)
        cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        cell.border = border
    ws.row_dimensions[1].height = 26

    for i, q in enumerate(qs, start=1):
        opts = q.get('options') or []
        ans = q.get('answer') or []
        # 判断题只有 2 个选项，多出来的列留空
        cells = [i, q.get('id', ''), q.get('question', '')]
        for k in range(4):
            cells.append(opts[k] if k < len(opts) else '')

        # 正确答案写成「A. 江西瑞金」，比只写 A 更省对照功夫
        if ans:
            parts = []
            for a in ans:
                if isinstance(a, int) and 0 <= a < len(opts):
                    parts.append(LETTERS[a] + '. ' + str(opts[a]))
                else:
                    parts.append(str(a))
            ans_text = '、'.join(parts)
        else:
            ans_text = ''
        cells.append(ans_text)
        cells.append(q.get('explanation', ''))

        r = i + 1
        ws.append(cells)
        for c in range(1, len(headers) + 1):
            cell = ws.cell(row=r, column=c)
            cell.border = border
            cell.alignment = Alignment(
                vertical='top',
                wrap_text=True,
                horizontal='center' if c in (1, 2, 4, 5, 6, 7) else 'left'
            )
            if i % 2 == 0:
                cell.fill = PatternFill('solid', fgColor=GREY_BG)
        # 正确答案列高亮
        ans_cell = ws.cell(row=r, column=8)
        ans_cell.fill = PatternFill('solid', fgColor=GOLD_BG)
        ans_cell.font = Font(bold=True, color=GOLD_DEEP)

    widths = [6, 12, 46, 20, 20, 20, 20, 26, 44]
    for c, w in enumerate(widths, start=1):
        ws.column_dimensions[get_column_letter(c)].width = w

    ws.freeze_panes = 'A2'
    ws.auto_filter.ref = 'A1:%s%d' % (get_column_letter(len(headers)), len(qs) + 1)

    # ---- 第二个 sheet：统计 ----
    ws2 = wb.create_sheet('统计')
    opt_dist = {}
    for q in qs:
        n = len(q.get('options') or [])
        opt_dist[n] = opt_dist.get(n, 0) + 1

    rows = [
        ['项目', '数值'],
        ['题目总数', len(qs)],
        ['4 选项题', opt_dist.get(4, 0)],
        ['3 选项题', opt_dist.get(3, 0)],
        ['2 选项题（判断）', opt_dist.get(2, 0)],
        ['', ''],
        ['说明', '本表由 scripts/export-question-bank.py 从 server/question-bank.json 生成'],
    ]
    for row in rows:
        ws2.append(row)
    for c in range(1, 3):
        cell = ws2.cell(row=1, column=c)
        cell.font = Font(bold=True, color='FFFFFF')
        cell.fill = PatternFill('solid', fgColor=RED_DARK)
        cell.alignment = Alignment(horizontal='center', vertical='center')
    # 数值列居中；说明行自动换行
    for r in range(2, 6):
        ws2.cell(row=r, column=2).alignment = Alignment(horizontal='center', vertical='center')
        ws2.cell(row=r, column=1).alignment = Alignment(vertical='center')
    ws2.cell(row=7, column=1).alignment = Alignment(vertical='top')
    ws2.cell(row=7, column=2).alignment = Alignment(wrap_text=True, vertical='top')
    ws2.row_dimensions[7].height = 34
    ws2.column_dimensions['A'].width = 22
    ws2.column_dimensions['B'].width = 62

    wb.save(DST)
    print('  题目 %d 道' % len(qs))
    print('  输出: %s  %d 字节' % (DST, os.path.getsize(DST)))


if __name__ == '__main__':
    main()
