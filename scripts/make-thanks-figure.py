"""把 DeepSeek 娘 Q 版立绘的白底抠成透明，供「特别鸣谢」礼花动画用。

为什么不用 SVG 手绘：用户要求严格按原图形象，手绘版不够还原。
原图是白底 PNG（542x625），弹窗背景是米白，直接贴会留一块白方块，
所以按「离白色越近越透明」做软边抠图，避免硬边锯齿。

用法：python scripts/make-thanks-figure.py
输出：assets/thanks/deepseek-maid.png（透明底）
"""
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'thanks', 'deepseek-maid-src.png')
DST = os.path.join(ROOT, 'assets', 'thanks', 'deepseek-maid.png')

# 纯白阈值：差值 < LOW 全透明，LOW~HIGH 之间线性过渡，> HIGH 不透明
LOW = 10
HIGH = 46


def main():
    if not os.path.exists(SRC):
        raise SystemExit('缺少源图：' + SRC)

    im = Image.open(SRC).convert('RGBA')
    w, h = im.size
    px = im.load()

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # 距白色的「色差深度」：0 = 纯白
            d = max(255 - r, 255 - g, 255 - b)
            if d <= LOW:
                px[x, y] = (r, g, b, 0)
            elif d < HIGH:
                # 软边：按比例给 alpha，边缘不会出现白毛
                alpha = int(255 * (d - LOW) / float(HIGH - LOW))
                if a < alpha:
                    alpha = a
                px[x, y] = (r, g, b, alpha)

    im.save(DST, 'PNG', optimize=True)
    print('  源图: %dx%d  %d 字节' % (w, h, os.path.getsize(SRC)))
    print('  输出: %s  %d 字节' % (DST, os.path.getsize(DST)))


if __name__ == '__main__':
    main()
