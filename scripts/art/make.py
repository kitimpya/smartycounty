"""Draws every animal, badge, trophy and medal into public/art.  Usage: python3 scripts/art/make.py   (needs fonttools)"""
from pathlib import Path
from animals import ANIMALS, avatar
from badges import ROLES, TIERS, TOPS, MEDALS, role, trophy, medallion

out = Path(__file__).resolve().parents[2] / 'public' / 'art'
def put(name, svg):
    f = out / f'{name}.svg'; f.parent.mkdir(parents=True, exist_ok=True); f.write_text(svg)
for k in ANIMALS: put(f'animal/{k}', avatar(k))
for k in ROLES: put(f'role/{k}', role(k))
for s in TOPS:
    for t in TIERS: put(f'trophy/{s}-{t}', trophy(s, t))
for i in range(len(MEDALS)): put('medal/' + medallion(i)[0], medallion(i)[1])
print(len(list(out.rglob('*.svg'))), 'drawings')
