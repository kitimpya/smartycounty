"""Renders every layer into art3d-out/<slot>/<id>[-back].png.  Usage: python3 render_people.py OUT [slot[/id] ...]"""
import sys, os, time
from wardrobe import *
import wardrobe as W
def main(out, only, w=600, h=900, samples=28):
    s = studio(w, h, samples); parts = [baked(o) for o in body(SKINS[0])]; bpy.context.view_layer.update(); HEAD['tree'] = tree_of(parts[1])
    base = set(bpy.data.objects); want = lambda slot, i: not only or slot in only or f'{slot}/{i}' in only
    def go(path): os.makedirs(os.path.dirname(path), exist_ok=True); t = time.time(); render(path); print('LAYER', path.split('/')[-2:], round(time.time()-t, 1), flush=True)
    if want('skin', 0):
        for k, c in enumerate(SKINS):
            for o, m in zip(parts, ('s', 's', 's', 0, 0, 'e', 'e')):
                if m: o.data.materials.clear(); o.data.materials.append(mat(c, .42 if m == 's' else .6, sss=.1 if m == 's' else 0, coat=.28))
            go(f'{out}/skin/{k}.png')
    for o in parts: o.is_holdout = True
    for slot, items in W.SLOTS.items():
        for i, label, make in items:
            if not make or not want(slot, i): continue
            if os.path.exists(f'{out}/{slot}/{i}.png') and not only: continue
            r = make(); front, back = r if isinstance(r, tuple) else (r, [])
            for o in back: o.hide_render = True
            go(f'{out}/{slot}/{i}.png')
            if back:
                for o in front: o.hide_render = True
                for o in parts: o.hide_render = True
                for o in back: o.hide_render = False
                go(f'{out}/{slot}/{i}-back.png')
                for o in parts: o.hide_render = False
            for o in set(bpy.data.objects) - base: bpy.data.objects.remove(o, do_unlink=True)
if __name__ == '__main__': main(sys.argv[1], sys.argv[2:])
