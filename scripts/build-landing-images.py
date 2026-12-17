"""Crop and convert the captures from capture-landing-shots.cjs into the
front page's WebP images (frontend/public/landing/).

  python scripts/build-landing-images.py <shotsDir> [name ...]

Crop boxes are in CSS pixels of the 1440x900 desktop capture (images are 2x).
Phone captures (m-*) are 390x844 @3x and are kept whole.
"""
import os
import sys
from PIL import Image

SRC = sys.argv[1]
ONLY = set(sys.argv[2:])  # optional: only these output names
OUT = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'public', 'landing')
os.makedirs(OUT, exist_ok=True)

MAIN = (256, 37, 1440, 900)  # app content without the sidebar and top bar

# name -> (source capture, css crop box, output width in px, also make -bn?)
JOBS = {
    'hero-dashboard': ('dashboard', (0, 0, 1440, 900), 2400, True),
    'dash-payments': ('dashboard', (664, 132, 1030, 508), 760, True),
    'tile-attendance': ('attendance', (256, 37, 1440, 760), 1600, False),
    'tile-trxid': ('fees-trxid', (256, 37, 1440, 900), 1400, False),
    'tile-result': ('result', (256, 312, 1440, 900), 1300, False),
    'tile-hifz': ('hifz', (256, 37, 1440, 900), 1300, True),
    'ai-risk': ('ai-risk', MAIN, 1800, True),
    'crm-board': ('admissions', (256, 128, 1440, 900), 1800, False),
    'site-home': ('website', (0, 0, 1440, 780), 1800, False),
    'chat': ('messages', (256, 72, 1440, 790), 1800, False),
    'analytics': ('analytics', MAIN, 1800, True),
    'students': ('students', (256, 37, 1440, 900), 1800, False),  # Bangla page half translated
    'fees-overview': ('fees', (256, 37, 1440, 760), 1800, False),
    'site-builder': ('website-builder', (256, 37, 1440, 900), 1800, False),
}
PHONES = {'phone-today': 'm-today', 'phone-portal': 'm-portal', 'phone-fees': 'm-portal-fees'}


def save(im, name, width, quality=82):
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp')
    im.save(p, 'WEBP', quality=quality, method=6)
    print(f'{name}.webp {im.size} {os.path.getsize(p) // 1024} KB')


for name, (src, box, width, bn) in JOBS.items():
    if ONLY and name not in ONLY:
        continue
    for suffix in ([''] + (['-bn'] if bn else [])):
        f = os.path.join(SRC, src + suffix + '.png')
        if not os.path.exists(f):
            continue
        im = Image.open(f).convert('RGB').crop(tuple(v * 2 for v in box))
        save(im, name + suffix, width)

for name, src in PHONES.items():
    if ONLY and name not in ONLY:
        continue
    for suffix in ('', '-bn'):
        f = os.path.join(SRC, src + suffix + '.png')
        if os.path.exists(f):
            save(Image.open(f).convert('RGB'), name + suffix, 780)
