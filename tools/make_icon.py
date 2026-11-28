"""Draw the app icon: a dark tile with candles, a rising MA line and a dashed level."""
from PIL import Image, ImageDraw

SIZE = 1024
BG = (15, 23, 42)          # slate-900
GRID = (30, 41, 59)        # slate-800
UP = (229, 72, 77)         # the app's up red
DOWN = (47, 158, 119)      # the app's down green
MA = (218, 91, 18)         # MA10 orange
LEVEL = (148, 163, 184)    # dashed level

image = Image.new("RGB", (SIZE, SIZE), BG)
draw = ImageDraw.Draw(image)

# faint grid
for y in range(256, SIZE, 256):
    draw.line([(0, y), (SIZE, y)], fill=GRID, width=3)

# candles: (center x, high, low, open, close)
candles = [
    (210, 700, 470, 520, 660),
    (330, 660, 430, 640, 470),
    (450, 610, 380, 400, 540),
    (570, 560, 330, 520, 350),
    (690, 470, 240, 300, 260),
    (810, 420, 190, 250, 210),
]
for cx, high, low, open_, close in candles:
    color = UP if close < open_ else DOWN   # y axis points down: close higher = smaller y
    draw.line([(cx, high), (cx, low)], fill=color, width=16)
    top, bottom = min(open_, close), max(open_, close)
    draw.rounded_rectangle([cx - 34, top, cx + 34, bottom], radius=10, fill=color)

# the MA line
ma_points = [(150, 690), (330, 590), (510, 520), (690, 400), (870, 300)]
draw.line(ma_points, fill=MA, width=20, joint="curve")
for point in ma_points:
    draw.ellipse([point[0] - 12, point[1] - 12, point[0] + 12, point[1] + 12], fill=MA)

# the dashed level that a close has to break
y = 470
x = 120
while x < SIZE - 100:
    draw.rounded_rectangle([x, y - 5, x + 42, y + 5], radius=5, fill=LEVEL)
    x += 74

# the confirmation diamond on the last candle
dx, dy = 810, 210
draw.polygon([(dx, dy - 46), (dx + 46, dy), (dx, dy + 46), (dx - 46, dy)], fill=UP)

image.save("icon.png")
print("wrote icon.png", image.size)
