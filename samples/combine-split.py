import os
import sys
from PIL import Image, ImageDraw

ROOT = r'C:\Users\韩贝台木公\Desktop\changzheng\video-src'
LEFT = os.path.join(ROOT, 'left')
RIGHT = os.path.join(ROOT, 'right')
OUT = os.path.join(ROOT, 'combined')
os.makedirs(OUT, exist_ok=True)

W, H = 1920, 1080
HW = W // 2          # 960

# 中间分隔线
def draw_divider(im):
    d = ImageDraw.Draw(im)
    x = HW
    d.line([(x, 0), (x, H)], fill=(198, 163, 67, 90), width=2)
    # 顶部一小段金色渐隐
    for i in range(60):
        a = int(90 * (1 - i / 60))
        d.line([(x, i * H // 60), (x, (i + 1) * H // 60)], fill=(198, 163, 67, a), width=2)
    return im

frames = sorted(f for f in os.listdir(LEFT) if f.startswith('L') and f.endswith('.jpg'))
print('  左屏帧: %d' % len(frames))

t0 = len(frames)
for idx, fn in enumerate(frames):
    lf = os.path.join(LEFT, fn)
    rf = os.path.join(RIGHT, 'R' + fn[1:])
    if not os.path.exists(rf):
        print('  缺右屏帧: ' + rf)
        break
    canvas = Image.new('RGB', (W, H), (12, 8, 9))
    L = Image.open(lf).convert('RGB').resize((HW, H), Image.LANCZOS)
    R = Image.open(rf).convert('RGB').resize((HW, H), Image.LANCZOS)
    canvas.paste(L, (0, 0))
    canvas.paste(R, (HW, 0))
    draw_divider(canvas)
    canvas.save(os.path.join(OUT, 'C' + fn[1:].replace('.jpg', '.jpg')), 'JPEG', quality=93, optimize=True)
    if idx % 180 == 0 or idx == len(frames) - 1:
        print('   拼接 %d/%d' % (idx + 1, len(frames)))
print('  完成，输出目录:', OUT)
