"""Small drawing helpers. Everything is plain SVG, so files stay tiny and sharp at any size."""
import math

class Pen:
    def __init__(self): self.defs, self.n = [], 0
    def g(self, light, dark, cx=.38, cy=.22, r=.95):
        "Soft light from the top left."
        self.n += 1
        self.defs.append(f'<radialGradient id="g{self.n}" cx="{cx}" cy="{cy}" r="{r}"><stop stop-color="{light}"/><stop offset="1" stop-color="{dark}"/></radialGradient>')
        return f'url(#g{self.n})'
    def v(self, *stops, x2=0, y2=1):
        self.n += 1
        s = ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in stops)
        self.defs.append(f'<linearGradient id="g{self.n}" x2="{x2}" y2="{y2}">{s}</linearGradient>')
        return f'url(#g{self.n})'
    def svg(self, body, w=256, h=256):
        return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>{"".join(self.defs)}</defs>{body}</svg>\n'

def E(cx, cy, rx, ry=None, fill='#000', a=0, x=''):
    t = f' transform="rotate({a} {cx} {cy})"' if a else ''
    return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry or rx}" fill="{fill}"{t} {x}/>'
def P(d, fill='none', x=''): return f'<path d="{d}" fill="{fill}" {x}/>'
def L(d, c, w=4, x=''): return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" {x}/>'
def R(x0, y0, w, h, r, fill, x=''): return f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" rx="{r}" fill="{fill}" {x}/>'
def M(s, w=256): return s + f'<g transform="matrix(-1 0 0 1 {w} 0)">{s}</g>'
def G(s, t='', x=''): return f'<g transform="{t}" {x}>{s}</g>'

def eye(x, y, r=11, c='#1B120C', lid=None):
    s = E(x, y, r, r * 1.18, c)
    if lid: s = E(x, y, r + 5, r * 1.18 + 5, lid) + s
    return s
def shine(x, y, r=11): return E(x - r * .3, y - r * .45, r * .36, fill='#fff') + E(x + r * .35, y + r * .4, r * .16, fill='#fff', x='opacity=".8"')
def eyes(x, y, r=11, c='#1B120C', lid=None): return M(eye(x, y, r, c, lid)) + shine(x, y, r) + shine(256 - x, y, r)
