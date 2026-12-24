from kit import *
import animals as A
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from pathlib import Path

_f = TTFont(Path(__file__).with_name('Barlow-Black-Italic.ttf')); _gs = _f.getGlyphSet(); _cm = _f.getBestCmap(); _cap = _f['OS/2'].sCapHeight
def words(s, cx, base, size, maxw=999, slant=.08, stretch=1.08):
    "Lettering as outlines, centred on cx, so no font is needed to show it."
    k = size / _cap
    w = sum(_gs[_cm[ord(c)]].width for c in s) * k * stretch
    if w > maxw: k *= maxw / w; w = maxw
    x, out = cx - w / 2, ''
    for c in s:
        g = _gs[_cm[ord(c)]]; sp = SVGPathPen(_gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.'))
        g.draw(TransformPen(sp, (k*stretch, 0, slant*k, -k, x, base))); out += sp.getCommands(); x += g.width * k * stretch
    return out

# ---------- things the animals hold ----------
def camera(p):
    b, d = p.g('#5A6072', '#22252F'), p.g('#3E4352', '#14161D')
    return R(150, 104, 40, 12, 6, d) + L('M140 122V104H198V122', '#2B2F3B', 9) + R(118, 118, 104, 66, 14, b) + R(126, 126, 88, 50, 9, '#2B2F3B', 'opacity=".55"') + R(82, 130, 40, 42, 8, d) + E(80, 151, 13, 27, d) + E(77, 151, 9, 20, p.g('#7DF3FF', '#1384B8')) + E(74, 142, 3, 6, '#fff', x='opacity=".8"') + E(196, 142, 9, fill='#FF3B30') + E(193, 139, 3, fill='#FFC1BC') + L('M140 142h30M140 156h42', '#A8F602', 4)
def mortar(p, c='#23315E'): return P('M70 78L128 96L186 78V100C168 118 88 118 70 100Z', p.g(c, '#0E1530')) + P('M128 34L222 68L128 102L34 68Z', p.g('#4A5FA8', '#1A2550')) + L('M128 68L204 78V112', '#FACC15', 5) + P('M196 108h16l4 24h-24z', '#FACC15')
def pencil(p): return G(R(-9, -56, 18, 84, 3, p.v((0, '#FFD54A'), (.5, '#F5A800'), (1, '#D98600'), x2=1, y2=0)) + P('M-9 28L0 52L9 28Z', '#F6DDB5') + P('M-3.500 42L0 52L3.500 42Z', '#22242C') + R(-9, -66, 18, 14, 4, '#F28AA0') + R(-9, -56, 18, 7, 0, '#B9C0CC'), 'translate(200 158) rotate(24) scale(1.150)')
def headset(p):
    c = p.g('#A8F602', '#4E8E00')
    return L('M58 134C52 36 204 36 198 134', '#1D212B', 16) + L('M62 118C64 50 192 50 194 118', '#A8F602', 4) + M(R(40, 112, 34, 56, 15, c) + R(62, 118, 14, 44, 6, '#1D212B')) + L('M52 164C56 200 84 208 104 204', '#1D212B', 6) + E(108, 203, 9, 7, '#A8F602')
def ball(p, x=128, y=128, r=54):
    s = E(0, 0, 54, fill=p.g('#FFFFFF', '#AEB6C4'))
    pent = lambda a, d, k: G(P('M0 -17L16 -5L10 14H-10L-16 -5Z', '#1A1D26'), f'rotate({a}) translate(0 {-d}) scale({k})')
    s += P('M0 -17L16 -5L10 14H-10L-16 -5Z', '#1A1D26') + ''.join(L(f'M0 0L0 0', '#1A1D26') + G(L('M0 -17V-34', '#1A1D26', 3.5) + P('M0 -54C10 -54 20 -51 24 -48L14 -36H-14L-24 -48C-20 -51 -10 -54 0 -54Z', '#1A1D26'), f'rotate({i*72})') for i in range(5))
    return G(s + E(-18, -24, 13, 8, '#fff', -35, 'opacity=".8"'), f'translate({x} {y}) scale({r/54:.3f})')
def specs(p, y=130, dx=30): return M(E(128 - dx, y, 25, 23, '#8BE9FF', x='opacity=".28"') + f'<ellipse cx="{128-dx}" cy="{y}" rx="25" ry="23" fill="none" stroke="#1D212B" stroke-width="7"/>') + L(f'M{128-dx+24} {y-3}Q128 {y-11} {128+dx-24} {y-3}', '#1D212B', 7)
def laptop(p): return R(140, 126, 92, 62, 8, p.g('#5A6072', '#22252F')) + R(147, 133, 78, 48, 4, '#0E1A12') + L('M160 146l-9 10 9 10M212 146l9 10-9 10M192 143l-10 26', '#A8F602', 5) + P('M130 190H242L250 202H122Z', p.g('#AEB6C4', '#6C7484'))
def palette(p): return P('M196 118C232 118 250 142 246 166C243 184 226 180 218 176C206 170 198 180 204 190C210 204 192 208 178 204C150 196 140 168 148 146C156 126 174 118 196 118Z', p.g('#F1C88F', '#B97B3C')) + E(178, 142, 9, fill='#FF4D4D') + E(204, 136, 9, fill='#FFD43B') + E(226, 150, 9, fill='#3BA7FF') + E(164, 164, 9, fill='#A8F602') + E(174, 186, 8, fill='#B65CFF')
def beret(p): return P('M62 82C52 38 122 20 164 34C206 46 214 80 186 86C150 76 100 76 62 82Z', p.g('#FF6A5E', '#A81D2B')) + L('M126 30L122 16', '#A81D2B', 7)
def cans(p):
    c = p.g('#FF7AB8', '#B01E6A')
    return L('M56 136C48 30 208 30 200 136', '#1D212B', 17) + L('M66 106C74 52 182 52 190 106', '#FF7AB8', 5) + M(R(34, 110, 40, 62, 18, c) + E(50, 141, 9, 15, '#fff', x='opacity=".3"')) + ''.join(G(L('M0 0V-34L22 -40V-6', '#FACC15', 6) + E(-7, 1, 9, 7, '#FACC15', -20) + E(15, -5, 9, 7, '#FACC15', -20), t) for t in ('translate(214 84)', 'translate(24 98) scale(.8)'))
def book(p): return P('M128 158C104 142 62 142 30 152V220C62 210 104 212 128 226C152 212 194 210 226 220V152C194 142 152 142 128 158Z', p.g('#4F8CFF', '#1B3FA8')) + M(P('M128 164C106 150 70 150 42 158V210C70 202 106 206 128 218Z', p.g('#FFFFFF', '#D8DEE9')) + L('M58 170Q88 164 114 174M58 184Q88 178 114 188M58 198Q88 192 114 202', '#A9B3C4', 3.5))
def strawhat(p): return E(128, 86, 104, 24, p.g('#F7D57E', '#C48A2C')) + P('M76 84C76 34 180 34 180 84Q128 98 76 84Z', p.g('#FFE39A', '#D19A38')) + P('M76 76Q128 92 180 76V86Q128 102 76 86Z', '#B3261E') + L('M96 52Q128 40 160 52M90 64Q128 52 166 64', '#C48A2C', 3)
def maize(p): return G(L('M0 60V10', '#4E8E00', 8) + P('M0 62C-32 40 -28 4 -16 -10C-8 10 -4 34 0 62Z', '#6FC400') + P('M0 62C32 40 28 4 16 -10C8 10 4 34 0 62Z', '#4E8E00') + E(0, -4, 15, 36, p.g('#FFE37A', '#E0A100')) + ''.join(E(x, y, 3.2, fill='#C98700', x='opacity=".55"') for y in range(-30, 24, 10) for x in (-7, 0, 7)), 'translate(212 164) rotate(14)')
def globe(p):
    return E(198, 162, 44, fill=p.g('#7FD8FF', '#1261A0')) + P('M176 130C196 126 206 134 200 146C190 150 192 162 184 168C172 166 166 148 176 130ZM206 160C222 154 236 164 232 180C222 194 208 192 206 180Z', '#A8F602') + f'<circle cx="198" cy="162" r="53" fill="none" stroke="#FACC15" stroke-width="6" stroke-dasharray="118 215" transform="rotate(-70 198 162)"/>' + E(184, 146, 9, 6, '#fff', -30, 'opacity=".5"')
def cap(p): return P('M66 88C62 34 194 34 190 88Q128 74 66 88Z', p.g('#FF8A3C', '#C2410C')) + P('M56 92C96 70 168 72 224 98C214 106 196 102 180 98C140 88 96 90 62 100Z', '#8F2D08') + E(128, 44, 6, fill='#8F2D08')
def band(p): return P('M60 98Q128 74 196 98V118Q128 94 60 118Z', p.v((0, '#A8F602'), (1, '#5FB000'))) + L('M62 108Q128 84 194 108', '#fff', 4)
def medal(p): return P('M172 120L192 168L212 120Z', '#B3261E') + P('M180 120L192 150L204 120Z', '#fff') + E(192, 184, 27, fill=p.g('#FFE98A', '#D99A00')) + f'<circle cx="192" cy="184" r="20" fill="none" stroke="#A86F00" stroke-width="3"/>' + P('M192 170l4.500 9 10 1.500-7 7 1.600 10-9.100-4.700-9.100 4.700 1.600-10-7-7 10-1.500z', '#8A5A00')
def flask(p): return P('M184 112H214V142L240 190C244 200 238 208 228 208H170C160 208 154 200 158 190L184 142Z', '#DDF6FF', 'opacity=".55"') + P('M172 168H226L240 192C243 200 238 206 228 206H170C160 206 155 200 158 192Z', p.g('#C6FF4A', '#5FB000')) + R(178, 106, 42, 10, 5, '#EAF7FF') + E(188, 184, 6, fill='#fff', x='opacity=".7"') + E(208, 192, 4, fill='#fff', x='opacity=".7"') + E(200, 98, 6, fill='#A8F602', x='opacity=".8"') + E(212, 84, 4, fill='#A8F602', x='opacity=".6"')
def goggles(p): return P('M58 74Q128 52 198 74V94Q128 72 58 94Z', '#2B2F3B') + M(E(100, 78, 26, 21, '#C0C7D4') + E(100, 78, 19, 15, p.g('#7DF3FF', '#1384B8')) + E(94, 72, 6, 4, '#fff', -20, 'opacity=".8"'))
def scarf(p): return P('M62 186Q128 224 194 186L200 212Q128 250 56 212Z', '#B3261E') + ''.join(P(f'M{x} {y}l16 5 0 26-16-5z', '#fff') for x, y in ((74, 196), (106, 206))) + P('M136 211l16-2 0 26-16 2zM168 202l16-7 3 25-17 8z', '#fff')

# key: (line 1, line 2, animal, props in front, props behind, disc colours, lettering colour)
ROLES = {
    'content-creator': ('CONTENT', 'CREATOR', 'lion', [(camera, 'translate(70 44) scale(.95)')], '#8B5CF6', '#3B1D8F', '#A8F602'),
    'teacher': ('', 'TEACHER', 'elephant', [(mortar, 'translate(30 -22) scale(.77)')], '#F4B740', '#A85A0C', '#FFD43B'),
    'student': ('', 'STUDENT', 'cheetah', [(mortar, 'translate(52 -6) scale(.6)'), (pencil, 'translate(18 10)')], '#4FB3FF', '#0F4C99', '#7DE3FF'),
    'gamer': ('', 'GAMER', 'crocodile', [(headset, 'translate(-6 -30) scale(1.05)')], '#FF5C8A', '#8E1245', '#A8F602'),
    'football-fan': ('FOOTBALL', 'FAN', 'leopard', [(scarf, 'translate(0 -4)'), (lambda p: ball(p, 212, 176, 42), 'translate(8 0)')], '#6FC400', '#1F5C0A', '#FFD43B'),
    'techie': ('', 'TECHIE', 'colobus', [(specs, 'translate(0 5)'), (laptop, 'translate(16 14)')], '#22D3C5', '#0B5C6B', '#7DF3FF'),
    'artist': ('', 'ARTIST', 'giraffe', [(beret, 'translate(26 8) scale(.8)'), (palette, 'translate(16 6)')], '#FF8A5C', '#A1300F', '#FFD43B'),
    'music-lover': ('MUSIC', 'LOVER', 'zebra', [(cans, 'translate(8 0) scale(.94)')], '#C084FC', '#6B21A8', '#FF9AD0'),
    'bookworm': ('', 'BOOKWORM', 'rhino', [(specs, 'translate(-13 0) scale(1.1)'), (book, 'translate(26 44) scale(.8)')], '#FFD166', '#B4690E', '#8FD0FF'),
    'farmer': ('', 'FARMER', 'buffalo', [(strawhat, 'translate(12 -30) scale(.9)'), (maize, 'translate(10 0)')], '#A3E635', '#3F6212', '#FFE37A'),
    'traveller': ('', 'TRAVELLER', 'warthog', [(cap, 'translate(0 -14)'), (globe, 'translate(22 12)')], '#60CDF5', '#0E5C8A', '#A8F602'),
    'runner': ('', 'RUNNER', 'wildebeest', [(band, 'translate(24 14) scale(.81)'), (medal, 'translate(18 8)')], '#FF7A45', '#9A2B08', '#FFD43B'),
    'scientist': ('', 'SCIENTIST', 'hippo', [(goggles, 'translate(13 -22) scale(.9)'), (flask, 'translate(18 0)')], '#34D399', '#065F46', '#C6FF4A'),
}
def role(key):
    a, b, animal, props, c1, c2, ink = ROLES[key]
    p = Pen()
    s = E(160, 132, 118, fill=p.g(c1, c2, .4, .2)) + '<circle cx="160" cy="132" r="108" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="11 8" stroke-linecap="round"/>'
    s += G(A.ANIMALS[animal][1](p) + ''.join(G(f(p), t) for f, t in props), 'translate(48 22) scale(.875)')
    top = words(a, 160, 236, 25, 190) if a else ''
    big = words(b, 160, 288 if a else 281, 42, 262)
    sticker = lambda d, w1, w2, fill: f'<path d="{d}" fill="#0B0F16" stroke="#0B0F16" stroke-width="{w1}" stroke-linejoin="round"/>', lambda d, w2, fill: f'<path d="{d}" fill="{fill}" stroke="#fff" stroke-width="{w2}" stroke-linejoin="round" paint-order="stroke"/>'
    back, front = sticker
    t = (back(top, 22, 0, 0) if a else '') + back(big, 26, 0, 0) + (front(top, 0, '#FFFFFF') if a else '') + front(big, 7, '#101722') + f'<path d="{big}" fill="{ink}"/>'
    return p.svg(s + G(t, 'rotate(-5 160 270)'), 320, 320)

# ---------- trophies ----------
#          light      mid        dark       plinth     glow
TIERS = {
    'bronze': ('#F0B27A', '#B4682F', '#6A3512', '#3B2416', None), 'silver': ('#FFFFFF', '#AEB8C8', '#5E6A7E', '#2C3350', '#CFE3FF'),
    'gold': ('#FFF3A0', '#F2B200', '#8F5A00', '#4A1D33', '#FFD43B'), 'platinum': ('#D9FFF6', '#41C9B4', '#0E6B63', '#123B45', '#5FF2DC'),
    'diamond': ('#E3F6FF', '#4AA8FF', '#1546A8', '#141F52', '#6FC3FF'), 'champion': ('#F3FFC2', '#A8F602', '#3F7F00', '#2A0F4F', '#B65CFF'),
}
def t_star(p, c): return P('M0 -40L11 -14L39 -12L17 6L25 33L0 18L-25 33L-17 6L-39 -12L-11 -14Z', c)
def t_bulb(p, c): return P('M0 -40C-22 -40 -34 -24 -32 -6C-30 8 -18 12 -16 26H16C18 12 30 8 32 -6C34 -24 22 -40 0 -40Z', p.g('#FFFBD1', '#FFD43B')) + R(-15, 26, 30, 7, 3, c) + R(-11, 35, 22, 6, 3, c) + L('M-8 24L-10 2L0 8L10 2L8 24', '#C98700', 3.5)
def t_math(p, c): return ''.join(G(R(-19, -19, 38, 38, 8, c) + L(d, '#12161F', 6), f'translate({x} {y})') for x, y, d in ((-21, -21, 'M-9 0H9M0 -9V9'), (21, -21, 'M-9 0H9'), (-21, 21, 'M-7 -7L7 7M7 -7L-7 7'), (21, 21, 'M-9 -4H9M-9 5H9')))
def t_chip(p, c): return ''.join(G(R(-4, -42, 8, 14, 2, c) + R(-20, -42, 8, 14, 2, c) + R(12, -42, 8, 14, 2, c), f'rotate({a})') for a in (0, 90, 180, 270)) + R(-31, -31, 62, 62, 10, c) + R(-20, -20, 40, 40, 6, '#12161F') + L('M-9 -7L-15 0L-9 7M9 -7L15 0L9 7', '#A8F602', 4.5)
def t_flask(p, c): return P('M-12 -38H12V-12L34 26C37 34 32 40 24 40H-24C-32 40 -37 34 -34 26L-12 -12Z', '#E6F9FF', 'opacity=".75"') + P('M-22 8H22L33 27C36 34 31 39 24 39H-24C-31 39 -36 34 -33 27Z', c) + R(-17, -43, 34, 8, 4, '#EAF7FF') + E(-8, 22, 5, fill='#fff', x='opacity=".7"') + E(10, 28, 3.5, fill='#fff', x='opacity=".7"')
def t_globe(p, c): return E(0, 0, 38, fill=p.g('#8FE0FF', '#1261A0')) + P('M-20 -28C-2 -34 8 -26 2 -14C-8 -10 -4 2 -12 8C-26 4 -32 -14 -20 -28ZM8 -2C22 -8 34 2 30 16C20 30 8 26 8 16Z', '#8BDC3F') + E(-13, -17, 9, 6, '#fff', -30, 'opacity=".55"')
def t_ball(p, c): return ball(p, 0, 0, 40)
TOPS = {'overall': t_star, 'general': t_bulb, 'math': t_math, 'technology': t_chip, 'science': t_flask, 'geography': t_globe, 'football': t_ball}

def trophy(scope, tier):
    lo, mid, dk, base, glow = TIERS[tier]
    p = Pen(); rank = list(TIERS).index(tier)
    metal = p.v((0, dk), (.16, mid), (.36, lo), (.6, mid), (1, dk), x2=1, y2=0); c = p.g(lo, mid)
    s = ''
    if glow:
        p.defs.append(f'<radialGradient id="glow"><stop stop-color="{glow}" stop-opacity=".6"/><stop offset="1" stop-color="{glow}" stop-opacity="0"/></radialGradient>')
        s += E(128, 128, 126, 126, 'url(#glow)')
    if rank >= 3: s += M(P('M92 150C44 150 14 120 8 74C28 92 44 94 58 92C40 86 28 70 26 52C46 70 66 74 86 80Z', p.g(lo, mid)) + L('M86 138C56 132 34 116 24 98M86 118C66 112 52 104 44 92', dk, 3, 'opacity=".55"'))
    s += M(L('M86 104C44 98 42 156 94 162', p.v((0, lo), (1, dk)), 12))
    # bowl, stem, plinth
    s += P('M72 92H184C186 146 164 184 138 190H118C92 184 70 146 72 92Z', metal) + E(128, 92, 56, 13, dk) + E(128, 90, 56, 12, p.v((0, lo), (1, mid), x2=1, y2=0)) + E(128, 91, 46, 8, dk)
    s += P('M118 186H138L144 214H112Z', metal) + E(128, 188, 17, 6, c) + R(94, 210, 68, 13, 6, metal)
    s += P('M86 222H170L180 236V262H76V236Z', p.v((0, base), (.5, '#000'), (1, base), x2=1, y2=0)) + P('M86 222H170L180 236V262H76V236Z', base, 'opacity=".72"') + R(100, 237, 56, 17, 4, c) + f'<path d="{words(tier.upper(), 127, 250, 9, 48)}" fill="#1A1206"/>'
    s += E(100, 128, 7, 26, '#fff', 8, 'opacity=".45"')
    if rank >= 2: s += P('M128 116l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z', '#fff', 'opacity=".85"')
    if rank >= 4: s += M(P('M70 214l9-11 9 11-9 13z', '#fff', 'opacity=".9"')) + P('M128 170l7-7 7 7-7 9z', '#fff', 'transform="translate(-7 0)" opacity=".9"')
    s += G(TOPS[scope](p, c if scope not in ('science',) else p.g(lo, mid)), f'translate(128 54) scale({1.05 if rank < 5 else 1.0})')
    if rank == 5: s += ''.join(P(f'M{x} {y}l{r} {r*2.4} {r*2.4} {r} -{r*2.4} {r} -{r} {r*2.4} -{r} -{r*2.4} -{r*2.4} -{r} {r*2.4} -{r}z', '#fff') for x, y, r in ((40, 34, 4), (214, 26, 5), (226, 150, 3.5), (30, 158, 3)))
    return p.svg(s, 256, 272)

# ---------- streak medals ----------
MEDALS = [('warming-up', 3, '#FDBA74', '#9A3412'), ('on-fire', 5, '#FB923C', '#B91C1C'), ('brain-warrior', 10, '#67E8F9', '#155E75'), ('unstoppable', 15, '#86EFAC', '#166534'), ('county-genius', 25, '#C4B5FD', '#5B21B6'),
          ('county-legend', 50, '#FDE047', '#A16207'), ('national-legend', 100, '#F9A8D4', '#9D174D'), ('immortal', 250, '#E2E8F0', '#334155'), ('brain-goat', 500, '#D9F99D', '#1A2E05')]
def medallion(i):
    key, n, a, b = MEDALS[i]; p = Pen()
    hexa = lambda k: 'M' + 'L'.join(f'{128+k*math.sin(math.radians(60*j)):.1f} {120-k*math.cos(math.radians(60*j)):.1f}' for j in range(6)) + 'Z'
    s = M(P('M88 190L64 262L92 246L112 266L122 200Z', p.g(a, b)) + P('M96 196L84 238L98 230L108 238L116 200Z', '#fff', 'opacity=".22"'))
    if i >= 3: s += M(P('M60 150C20 138 4 104 10 62C28 84 46 88 64 86Z', p.g(a, b)) + L('M54 136C34 124 24 108 20 90', '#fff', 3, 'opacity=".4"'))
    s += f'<path d="{hexa(104)}" fill="{b}" stroke="{b}" stroke-width="14" stroke-linejoin="round"/><path d="{hexa(96)}" fill="{p.g(a, b)}" stroke="{a}" stroke-width="6" stroke-linejoin="round"/><path d="{hexa(82)}" fill="{p.g("#1B2430", "#0A0E15")}" stroke="#fff" stroke-opacity=".6" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round" stroke-linejoin="round"/>'
    s += P('M128 44C134 66 158 74 158 102C158 120 145 131 128 131C111 131 98 120 98 102C98 90 104 82 110 76C112 84 116 88 120 88C116 72 120 56 128 44Z', p.v((0, '#FFE37A'), (.55, '#FF8A1F'), (1, '#E11D2E'))) + P('M128 90C132 100 142 104 142 114C142 122 136 127 128 127C120 127 114 122 114 114C114 104 124 102 128 90Z', '#FFF3B0')
    d = words(str(n), 126, 184, 40 if n < 100 else 36)
    s += f'<path d="{d}" fill="#fff" stroke="#0A0E15" stroke-width="8" stroke-linejoin="round" paint-order="stroke"/>'
    if i >= 5: s += P('M92 26L100 2L114 16L128 -6L142 16L156 2L164 26Z', p.g('#FFF3A0', '#D99A00'), 'transform="translate(0 6)"') + M(E(100, 7, 4, fill='#FF4D6D')) + E(128, 1, 4.5, fill='#3BA7FF', x='transform="translate(0 2)"')
    return key, p.svg(s, 256, 272)
