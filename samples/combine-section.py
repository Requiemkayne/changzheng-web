"""把某个栏目的左屏（网站）与右屏（代码）拼成 1920×1080

用法：python samples/combine-section.py <route|map|tl|profile>

性能：分隔线预生成成一张 4×1080 的图（带上下渐隐），每帧只 paste 一次，
      不要每帧重画上千条线——那样 400 多帧会慢到不可接受。
"""
import os
import sys

from PIL import Image, ImageDraw

SECTION = sys.argv[1] if len(sys.argv) > 1 else 'route'

ROOT = r'C:\Users\韩贝台木公\Desktop\changzheng\video-src\out'
BASE = os.path.join(ROOT, SECTION)
LEFT = os.path.join(BASE, 'left')
RIGHT = os.path.join(BASE, 'right')
COMB = os.path.join(BASE, 'combined')

W, H = 1920, 1080
HW = W // 2
BG = (12, 8, 9)
GOLD = (198, 163, 67)

# 预生成分隔线：宽 4px，纵向上下淡出
div_h = H
divider = Image.new('RGB', (4, div_h), BG)
dd = ImageDraw.Draw(divider)
for y in range(div_h):
    k = 1.0 - abs(y - div_h / 2) / (div_h / 2)
    k = max(0.0, min(1.0, k * 1.7))
    if k <= 0.02:
        continue
    col = tuple(int(BG[i] + (GOLD[i] - BG[i]) * k) for i in range(3))
    dd.line([(1, y), (2, y)], fill=col)

files = sorted(f for f in os.listdir(LEFT) if f.startswith('L') and f.endswith('.jpg'))
print('  左屏帧 %d' % len(files))

n = 0
for fn in files:
    rf = os.path.join(RIGHT, 'R' + fn[1:])
    if not os.path.exists(rf):
        break
    canvas = Image.new('RGB', (W, H), BG)
    L = Image.open(os.path.join(LEFT, fn)).convert('RGB').resize((HW, H), Image.LANCZOS)
    R = Image.open(rf).convert('RGB').resize((HW, H), Image.LANCZOS)
    canvas.paste(L, (0, 0))
    canvas.paste(R, (HW, 0))
    canvas.paste(divider, (HW - 2, 0))
    canvas.save(os.path.join(COMB, 'C' + fn[1:]), 'JPEG', quality=93, optimize=True)
    n += 1
    if n % 96 == 0:
        print('   拼接 %d/%d' % (n, len(files)))

print('  拼接完成 %d 帧' % n)
