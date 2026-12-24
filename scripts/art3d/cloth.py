"""Original fabric patterns, drawn in the spirit of Kenyan cloth: shuka checks, kitenge, leso, kikoi, bead bands."""
from PIL import Image, ImageDraw
from pathlib import Path
import math
D = Path('/tmp/cloth'); D.mkdir(exist_ok=True)
S = 512
def save(n, i): i.save(D / f'{n}.png'); return str(D / f'{n}.png')
def shuka(n, base, dark, line, thin):
    i = Image.new('RGB', (S, S), base); d = ImageDraw.Draw(i, 'RGBA'); a = lambda c, o: (*bytes.fromhex(c[1:]), o)
    for k in range(2):
        o = k * 256
        for x0, w, c, al in ((20, 84, dark, 150), (48, 12, line, 230), (76, 8, line, 230), (160, 14, dark, 210), (184, 6, thin, 240), (206, 14, dark, 210)):
            d.rectangle((o+x0, 0, o+x0+w, S), fill=a(c, al)); d.rectangle((0, o+x0, S, o+x0+w), fill=a(c, al))
    return save(n, i)
def kitenge(n, bg, a, b, c, e):
    i = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(i)
    for cx, cy in ((128, 128), (384, 384), (384, 128), (128, 384), (0, 256), (512, 256), (256, 0), (256, 512)):
        big = (cx + cy) % 512 == 256 or cx in (0, 512) or cy in (0, 512)
        if not big or cx in (0, 256, 512): r = 62
        else: r = 118
        if (cx, cy) in ((128, 128), (384, 384)): r = 122
        for q, col in ((1, a), (.82, bg), (.72, b), (.5, c), (.3, bg), (.18, e)): d.ellipse((cx-r*q, cy-r*q, cx+r*q, cy+r*q), fill=col)
        for t in range(16):
            an = t / 16 * math.tau; x, y = cx + math.cos(an) * r * .91, cy + math.sin(an) * r * .91; d.ellipse((x-6, y-6, x+6, y+6), fill=e)
    return save(n, i)
def petals(n, bg, a, b, c):
    i = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(i)
    for cx, cy in ((0, 0), (256, 256), (512, 0), (0, 512), (512, 512)):
        for t in range(8):
            an = t / 8 * math.tau
            for L_, w, col in ((150, 44, a), (124, 26, b), (92, 10, c)):
                pts = [(cx + math.cos(an) * L_ * s + math.cos(an + 1.57) * w * math.sin(s * math.pi) * k, cy + math.sin(an) * L_ * s + math.sin(an + 1.57) * w * math.sin(s * math.pi) * k) for k, rng in ((1, range(0, 21)), (-1, range(20, -1, -1))) for s in (x / 20 for x in rng)]
                d.polygon(pts, fill=col)
        d.ellipse((cx-26, cy-26, cx+26, cy+26), fill=c)
    for cx, cy in ((256, 0), (0, 256), (512, 256), (256, 512)): d.ellipse((cx-40, cy-40, cx+40, cy+40), fill=b); d.ellipse((cx-22, cy-22, cx+22, cy+22), fill=bg)
    return save(n, i)
def leso(n, bg, a, b):
    i = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(i)
    for x in range(0, S, 64):
        for y in range(0, S, 64): o = 32 if (y // 64) % 2 else 0; d.ellipse((x+o-9, y-9, x+o+9, y+9), fill=a)
    for cx, cy, s in ((128, 150, 1), (384, 390, 1)):
        for q, col in ((1, a), (.72, b), (.42, bg)): d.ellipse((cx-78*q, cy-62*q, cx+58*q, cy+62*q), fill=col); d.polygon([(cx+20*q, cy-55*q), (cx+118*q, cy-86*q), (cx+56*q, cy+8*q)], fill=col)
    return save(n, i)
def stripes(n, bg, cols):
    i = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(i)
    for y, h, c in cols: d.rectangle((0, y, S, y+h), fill=c)
    return save(n, i)
def beads(n, rows):
    i = Image.new('RGB', (S, S), rows[0]); d = ImageDraw.Draw(i); h = S // len(rows)
    for k, c in enumerate(rows):
        d.rectangle((0, k*h, S, k*h+h), fill=c)
        if k % 3 == 1:
            for x in range(0, S, 64): d.polygon([(x, k*h+h), (x+32, k*h), (x+64, k*h+h)], fill=rows[(k+2) % len(rows)])
    return save(n, i)
def kofia(n, bg, c):
    i = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(i)
    for x in range(0, S, 128):
        d.polygon([(x+64, 150), (x+112, 256), (x+64, 362), (x+16, 256)], outline=c, width=12); d.ellipse((x+48, 240, x+80, 272), fill=c); d.ellipse((x-14, 242, x+14, 270), outline=c, width=8)
    for y in (70, 96, 416, 442): d.rectangle((0, y, S, y+10), fill=c)
    return save(n, i)
SHUKA = shuka('shuka', '#C9152B', '#5C0A1C', '#141018', '#2D4FC4'); SHUKAB = shuka('shukab', '#2A49B8', '#121F66', '#C9152B', '#E8E8F0')
KIT1 = kitenge('kit1', '#0B2A1B', '#7ED321', '#F26B21', '#FFFFFF', '#C6FF4A'); KIT2 = petals('kit2', '#0E1D4A', '#F0642A', '#FFFFFF', '#19B5A5'); KIT3 = kitenge('kit3', '#5A1040', '#FF7AB8', '#25C3B0', '#FFFFFF', '#FFB13D')
LESO = leso('leso', '#C4122F', '#FFFFFF', '#141018'); LESO2 = leso('leso2', '#0C6B4A', '#F4F7E8', '#F26B21')
KIKOI = stripes('kikoi', '#F3F1E8', [(30, 60, '#1C6FB8'), (100, 14, '#1C6FB8'), (126, 14, '#F26B21'), (300, 90, '#1C6FB8'), (402, 14, '#F26B21'), (428, 30, '#0C3D73')])
KIKOI2 = stripes('kikoi2', '#8E1230', [(30, 50, '#F2B632'), (96, 14, '#1B1B22'), (300, 70, '#1C7A4A'), (386, 14, '#FFFFFF'), (416, 30, '#1B1B22')])
BEADS = beads('beads', ['#C9152B', '#FFFFFF', '#1C4FC4', '#F26B21', '#1C8A4A', '#FFFFFF', '#141018', '#C9152B'])
KOFIA = kofia('kofia', '#F7F5EC', '#2B7A4B'); KOFIA2 = kofia('kofia2', '#15241C', '#A8F602')
def hide(n):
    "Cow hide: cream with soft brown patches."
    from PIL import ImageFilter; import random; random.seed(9)
    i = Image.new('RGB', (S, S), '#CDAA7C'); d = ImageDraw.Draw(i)
    for cx, cy, r, c in ((60, 60, 110, '#7A4A26'), (430, 110, 90, '#8E5A30'), (250, 470, 130, '#6B3E1F'), (480, 400, 80, '#E3CBA2'), (30, 330, 90, '#E6D2AE'), (260, 20, 70, '#EAD9B8')):
        for _ in range(26): x, y, q = cx+random.gauss(0, r*.45), cy+random.gauss(0, r*.45), r*random.uniform(.25, .6); d.ellipse((x-q, y-q, x+q, y+q), fill=c)
    i = i.filter(ImageFilter.GaussianBlur(9)); d = ImageDraw.Draw(i)
    for _ in range(5200): x, y = random.randrange(S), random.randrange(S); a, b, c = i.getpixel((x, y)); k = random.uniform(.8, 1.16); d.line((x, y, x+random.randint(-4, 4), y+random.randint(8, 20)), fill=tuple(min(255, int(v*k)) for v in (a, b, c)))
    return save(n, i)
def shield(n):
    "Painted face of a warrior's shield, in red, black and white earth colours. An original pattern, not a flag."
    K = 2; Z = S*K; i = Image.new('RGB', (Z, Z), '#A81E22'); d = ImageDraw.Draw(i); c = Z/2
    for s in (-1, 1):   # black half-moons on both sides, edged with white teeth
        d.ellipse((c+s*Z*.52-Z*.30, c-Z*.29, c+s*Z*.52+Z*.30, c+Z*.29), fill='#F4EEE0'); d.ellipse((c+s*Z*.55-Z*.28, c-Z*.25, c+s*Z*.55+Z*.28, c+Z*.25), fill='#17120F')
        for k in range(-7, 8): y = c+k*Z*.062; d.polygon([(c+s*Z*.115, y-Z*.026), (c+s*Z*.185, y), (c+s*Z*.115, y+Z*.026)], fill='#F4EEE0')
    d.rectangle((c-Z*.115, 0, c+Z*.115, Z), fill='#F4EEE0'); d.rectangle((c-Z*.075, 0, c+Z*.075, Z), fill='#17120F')
    for y in (.16, .5, .84): d.ellipse((c-Z*.135, y*Z-Z*.085, c+Z*.135, y*Z+Z*.085), fill='#F4EEE0'); d.ellipse((c-Z*.09, y*Z-Z*.055, c+Z*.09, y*Z+Z*.055), fill='#A81E22'); d.ellipse((c-Z*.035, y*Z-Z*.022, c+Z*.035, y*Z+Z*.022), fill='#F4EEE0')
    return save(n, i.resize((S, S), Image.LANCZOS))
HIDE = hide('hide'); SHIELD = shield('shield')
