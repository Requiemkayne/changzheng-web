"""后处理 pandoc 生成的 docx：
  1. 表格改固定布局并按首列/末列分配宽度，避免中文列被挤成竖排
  2. 代码块（等宽字体段落）字号缩到 9pt，长命令少断行
用法：python fix-docx.py <docx路径>
"""
import io
import sys

import docx
from docx.shared import Pt, Cm
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement


def set_table_fixed(table, widths_cm):
    """固定布局 + 明确列宽，Word 才会按我们给的宽度排"""
    tbl = table._tbl
    tblPr = tbl.tblPr
    # 固定布局
    for el in tblPr.findall(qn('w:tblLayout')):
        tblPr.remove(el)
    layout = OxmlElement('w:tblLayout')
    layout.set(qn('w:type'), 'fixed')
    tblPr.append(layout)
    # 总宽度
    for el in tblPr.findall(qn('w:tblW')):
        tblPr.remove(el)
    tblW = OxmlElement('w:tblW')
    tblW.set(qn('w:type'), 'dxa')
    tblW.set(qn('w:w'), str(int(sum(widths_cm) * 567)))
    tblPr.append(tblW)
    # 每列
    for i, col in enumerate(table.columns):
        if i >= len(widths_cm):
            break
        w = Cm(widths_cm[i])
        for cell in col.cells:
            cell.width = w


def shrink_code(paragraphs):
    """等宽字体的段落当代码处理，缩到 9pt"""
    n = 0
    for p in paragraphs:
        runs = p.runs
        if not runs:
            continue
        name = (runs[0].font.name or '').lower()
        if 'consolas' in name or 'courier' in name or 'mono' in name:
            for r in runs:
                r.font.size = Pt(9)
            n += 1
    return n


def main(path):
    d = docx.Document(path)
    total_w = 16.0  # A4 去掉页边距后大约 16cm

    fixed = 0
    for t in d.tables:
        cols = len(t.columns)
        if cols == 0:
            continue
        if cols == 2:
            set_table_fixed(t, [4.2, total_w - 4.2])
            fixed += 1
        elif cols == 3:
            set_table_fixed(t, [3.6, 6.2, total_w - 9.8])
            fixed += 1
        elif cols == 4:
            set_table_fixed(t, [3.2, 4.6, 4.6, total_w - 12.4])
            fixed += 1
        else:
            # 其它列数平均分
            w = [total_w / cols] * cols
            set_table_fixed(t, w)
            fixed += 1

    n = shrink_code(d.paragraphs)

    d.save(path)
    print('  %s' % path)
    print('    表格固定列宽: %d 个' % fixed)
    print('    代码段落缩到 9pt: %d 段' % n)


if __name__ == '__main__':
    main(sys.argv[1])
