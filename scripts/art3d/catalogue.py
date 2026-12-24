"""Writes shared/wardrobe-items.js, so the site and the pictures always agree."""
import json, os
import wardrobe as W
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
names = ['Deep', 'Dark', 'Brown', 'Warm', 'Light']
out = {'skin': [[str(i), n] for i, n in enumerate(names)]}
for k in ('face', 'hair', 'beard', 'top', 'bottom', 'shoes', 'wrap', 'neck', 'eyes', 'head', 'prop'): out[k] = [[i, l] for i, l, _ in W.SLOTS[k]]
with open(f'{R}/shared/wardrobe-items.js', 'w') as f:
    f.write('// Made by scripts/art3d/catalogue.py. Look codes store positions: add new things at the end of a list only.\nexport const ITEMS = {\n' + ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in out.items()) + '};\n')
    for n, v in (('LONG', sorted(W.LONG)), ('COVERS', sorted(W.COVERS)), ('HIDES', sorted(W.HIDES))): f.write(f'export const {n} = {json.dumps(v)};\n')
print({k: len(v) for k, v in out.items()}, sum(map(len, out.values())))
