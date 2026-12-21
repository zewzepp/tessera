# Builds Android launcher icons and a plain splash from assets/icon-only.png
import os
from PIL import Image, ImageDraw

SRC = 'assets/icon-only.png'
OUT = 'resources/android/res'
img = Image.open(SRC).convert('RGBA')
INK = (10, 14, 23, 255)
ink = lambda s: Image.new('RGBA', (s, s), INK)

legacy = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
fore = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}

for d in legacy:
    folder = f'{OUT}/mipmap-{d}'
    os.makedirs(folder, exist_ok=True)
    s = legacy[d]
    sq = ink(s); sq.alpha_composite(img.resize((s, s), Image.LANCZOS))
    sq.convert('RGBA').save(f'{folder}/ic_launcher.png')
    big = s * 4
    rd = ink(big); rd.alpha_composite(img.resize((big, big), Image.LANCZOS))
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, big - 1, big - 1), fill=255)
    rd.putalpha(mask)
    rd.resize((s, s), Image.LANCZOS).save(f'{folder}/ic_launcher_round.png')
    f = fore[d]
    inner = int(f * 0.72)
    fg = Image.new('RGBA', (f, f), (0, 0, 0, 0))
    fg.alpha_composite(img.resize((inner, inner), Image.LANCZOS), ((f - inner) // 2, (f - inner) // 2))
    fg.save(f'{folder}/ic_launcher_foreground.png')

os.makedirs(f'{OUT}/mipmap-anydpi-v26', exist_ok=True)
xml = '''<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
'''
for n in ('ic_launcher', 'ic_launcher_round'):
    open(f'{OUT}/mipmap-anydpi-v26/{n}.xml', 'w').write(xml)
os.makedirs(f'{OUT}/values', exist_ok=True)
open(f'{OUT}/values/ic_launcher_background.xml', 'w').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0A0E17</color>\n</resources>\n')
Image.new('RGB', (480, 320), (10, 14, 23)).save('resources/splash.png')
