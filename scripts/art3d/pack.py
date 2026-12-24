"""Turns the renders into the small WebP files the site uses.  Usage: python3 pack.py RENDERS"""
import sys, os, shutil
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SRC = Path(sys.argv[1]); PUB = Path(__file__).resolve().parents[2] / 'public'
WEAR, ART = PUB / 'wear', PUB / 'art'
SLOTS = ('skin', 'face', 'hair', 'beard', 'top', 'bottom', 'shoes', 'wrap', 'neck', 'eyes', 'head', 'prop')
load = lambda s, i: Image.open(SRC / s / f'{i}.png').convert('RGBA')
def save(im, p, q=88): p.parent.mkdir(parents=True, exist_ok=True); im.save(p, 'WEBP', quality=q, method=6, alpha_quality=95)
def stack(looks, cover=()):
    c = Image.new('RGBA', (600, 900))
    for s, i in looks:
        if (SRC / s / f'{i}-back.png').exists(): c.alpha_composite(load(s, f'{i}-back'))
    for s, i in looks: c.alpha_composite(load(s, i))
    return c
def fit(im, size=192, pad=8):
    b = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox(); im = im.crop(b); k = (size - 2*pad) / max(im.size); im = im.resize((max(1, round(im.width*k)), max(1, round(im.height*k))), Image.LANCZOS)
    o = Image.new('RGBA', (size, size)); o.alpha_composite(im, ((size-im.width)//2, (size-im.height)//2)); return o

def wear():
    shutil.rmtree(WEAR, ignore_errors=True)
    for s in SLOTS:
        for f in sorted((SRC / s).glob('*.png')):
            im = Image.open(f).convert('RGBA'); save(im, WEAR / s / f'{f.stem}.webp'); save(im.crop((78, 58, 522, 502)).resize((160, 160), Image.LANCZOS), WEAR / 'face-size' / s / f'{f.stem}.webp')
            if f.stem.endswith('-back'): continue
            i = f.stem; bust = (84, 44, 516, 476)
            if s == 'skin': t = stack([('skin', i), ('face', 'smile')]).crop(bust).resize((192, 192), Image.LANCZOS)
            elif s in ('face', 'eyes', 'beard'): t = stack([('skin', '2')] + ([('face', 'smile')] if s != 'face' else []) + [(s, i)]).crop((130, 150, 470, 490)).resize((192, 192), Image.LANCZOS)
            elif s in ('hair', 'head'): t = stack([('skin', '2'), ('face', 'smile'), (s, i)]).crop(bust).resize((192, 192), Image.LANCZOS)
            elif s in ('neck', 'wrap'): t = stack([('skin', '2'), ('top', 'tee-white'), (s, i)]).crop((120, 420, 480, 780)).resize((192, 192), Image.LANCZOS)
            else: t = fit(im)
            save(t, WEAR / 'thumb' / s / f'{i}.webp', 84)

FONT = Path(__file__).with_name('Barlow-Black-Italic.ttf')
LIME, GREEN, INK = '#A8F602', '#0E7A3B', '#0B100D'
ROLES = {
    'content-creator': ('CONTENT', 'CREATOR', GREEN, [('skin', '4'), ('face', 'wink'), ('top', 'tee-lime'), ('neck', 'headphones'), ('hair', 'puffs'), ('prop', 'camera')]),
    'teacher': ('', 'TEACHER', LIME, [('skin', '2'), ('face', 'lashes'), ('top', 'kitenge-dress-2'), ('neck', 'strands'), ('hair', 'bun'), ('eyes', 'round'), ('prop', 'book')]),
    'student': ('', 'STUDENT', GREEN, [('skin', '1'), ('face', 'grin'), ('top', 'tee-white'), ('wrap', 'backpack'), ('hair', 'fade'), ('head', 'mortarboard'), ('prop', 'book')]),
    'gamer': ('', 'GAMER', LIME, [('skin', '3'), ('face', 'cool'), ('top', 'hoodie'), ('hair', 'cornrows'), ('head', 'headphones')]),
    'football-fan': ('FOOTBALL', 'FAN', GREEN, [('skin', '0'), ('face', 'laugh'), ('top', 'jersey'), ('wrap', 'scarf'), ('hair', 'fade'), ('prop', 'football')]),
    'techie': ('', 'TECHIE', LIME, [('skin', '2'), ('face', 'smile'), ('beard', 'goatee'), ('top', 'tee-black'), ('hair', 'hightop'), ('eyes', 'square'), ('prop', 'laptop')]),
    'artist': ('', 'ARTIST', GREEN, [('skin', '3'), ('face', 'lipstick'), ('top', 'kitenge-shirt'), ('neck', 'cowries'), ('head', 'headwrap-pink'), ('prop', 'palette')]),
    'music-lover': ('MUSIC', 'LOVER', LIME, [('skin', '1'), ('face', 'laughlash'), ('top', 'shuka-jacket'), ('hair', 'bigafro'), ('eyes', 'lime-shades'), ('prop', 'mic')]),
    'bookworm': ('', 'BOOKWORM', GREEN, [('skin', '4'), ('face', 'smile'), ('top', 'kitenge-shirt-2'), ('hair', 'honey'), ('eyes', 'round'), ('prop', 'book')]),
    'farmer': ('', 'FARMER', LIME, [('skin', '0'), ('face', 'grin'), ('beard', 'full'), ('top', 'safari'), ('hair', 'fade'), ('head', 'straw'), ('prop', 'maize')]),
    'traveller': ('', 'TRAVELLER', GREEN, [('skin', '3'), ('face', 'grin'), ('top', 'safari'), ('wrap', 'backpack'), ('hair', 'locs'), ('head', 'safari'), ('prop', 'globe')]),
    'runner': ('', 'RUNNER', LIME, [('skin', '1'), ('face', 'grin'), ('top', 'singlet'), ('neck', 'medal'), ('hair', 'fade')]),
    'scientist': ('', 'SCIENTIST', GREEN, [('skin', '2'), ('face', 'lashes'), ('top', 'labcoat'), ('hair', 'knots'), ('head', 'goggles'), ('prop', 'flask')]),
}
def role(a, b, disc, look):
    S = 800; im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im); dark = disc == GREEN
    d.ellipse((90, 96, 710, 716), fill=INK); d.ellipse((104, 110, 696, 702), fill=disc)
    g = Image.new('L', (S, S)); ImageDraw.Draw(g).ellipse((150, 70, 560, 470), fill=70); g = g.filter(ImageFilter.GaussianBlur(70)); w = Image.new('RGBA', (S, S), '#FFFFFF'); w.putalpha(Image.composite(g, Image.new('L', (S, S)), im.getchannel('A'))); im.alpha_composite(w)
    from math import sin, cos, tau
    for k in range(60): t = k/60*tau; t2 = t+.055; d.line([(400+276*cos(t), 406+276*sin(t)), (400+276*cos(t2), 406+276*sin(t2))], fill=LIME if dark else INK, width=6)
    p = stack(look); k = 1.13; p = p.resize((round(600*k), round(900*k)), Image.LANCZOS); x, y = (S-p.width)//2, -34
    m = Image.new('L', (S, S)); md = ImageDraw.Draw(m); md.rectangle((0, 0, S, 470), fill=255); md.ellipse((104, 110, 696, 702), fill=255); md.rectangle((560, 380, 740, 600), fill=255)
    layer = Image.new('RGBA', (S, S)); layer.alpha_composite(p.crop((0, -y, p.width, min(p.height, S-y))), (x, 0)); layer.putalpha(Image.composite(layer.getchannel('A'), Image.new('L', (S, S)), m)); im.alpha_composite(layer)
    for s_, i in look:
        if s_ == 'prop':
            q = fit(load(s_, i), 250, 4); sh = Image.new('RGBA', (S, S)); sh.paste(INK, (550, 356), q.getchannel('A').point(lambda v: v*3//5)); im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(9))); im.alpha_composite(q, (546, 344))
    t = Image.new('RGBA', (S, S)); td = ImageDraw.Draw(t)
    def word(s, size, y, width, fill):
        f = ImageFont.truetype(str(FONT), size)
        while td.textlength(s, font=f) > width: size -= 2; f = ImageFont.truetype(str(FONT), size)
        td.text((400, y), s, font=f, fill=INK, stroke_width=26, stroke_fill=INK, anchor='ms'); return lambda: (td.text((400, y), s, font=f, fill='#FFFFFF', stroke_width=9, stroke_fill='#FFFFFF', anchor='ms') if fill else None, td.text((400, y), s, font=f, fill=INK if fill else '#FFFFFF', anchor='ms'))
    late = ([word(a, 84, 590, 480, False)] if a else []) + [word(b, 150, 722 if a else 706, 660, False)]
    for f in late: f()
    f = None
    im.alpha_composite(t.rotate(4, Image.BICUBIC, center=(400, 660)))
    return im.resize((400, 400), Image.LANCZOS)
def main():
    wear(); shutil.rmtree(ART, ignore_errors=True)
    for k, (a, b, c, l) in ROLES.items(): save(role(a, b, c, l), ART / 'role' / f'{k}.webp')
    for kind in ('trophy', 'medal'):
        for f in sorted((SRC / kind).glob('*.png')): save(Image.open(f).convert('RGBA').resize((352, 400), Image.LANCZOS), ART / kind / f'{f.stem}.webp', 90)
if __name__ == '__main__': main()
