# /// script
# dependencies = ["numpy", "scipy", "pillow"]
# ///
"""Cuts the hand-painted animation sheets in art/sheets/ into evenly placed frames.

Every pose was painted over a photograph or film frame of a real cat, so these play like drawn
animation: no bones. Usage: uv run scripts/cats/sheets.py [name ...]

Writes public/art/moves/<name>.webp, and src/lib/moves.json with the grid of each sheet. For the
gallop it also stores where the mouth is in each frame, so that a lantern can hang from it.
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
NINE = ['ember', 'inkwell', 'barley', 'drift', 'pearl', 'copper', 'moss', 'thunder', 'moth']
# grid: columns and rows of the painting. frames: the ones to keep, in order.
# hold: what stays in place. 'mass' = the body (it flies), 'floor' = the lowest part,
# 'top' = the highest part, 'cell' = as painted.
# match: part of the height, from the held side, that is the same in every frame. The frames are
# shifted until it lines up exactly.
# nudge: moves the held point of a frame by this many pixels.
# size: width of one frame in the result.
SHEETS = {f'run-{n}': dict(grid=(2, 5), frames=range(1, 10), hold='mass', size=460) for n in NINE}
SHEETS |= {
    'silly-box': dict(grid=(4, 3), hold='floor', match=.3),
    'silly-wash': dict(grid=(4, 3), hold='floor', match=.1),
    'silly-flop': dict(grid=(4, 3), hold='floor'),
    'silly-pounce': dict(grid=(4, 3), hold='floor'),
    'silly-tail': dict(grid=(4, 3), hold='floor'),
    # He lies over the bar in the last four, so there it is lower than the top of his back.
    'silly-hang': dict(grid=(3, 3), hold='top', nudge={3: (55, 0), 5: (0, 87), 6: (0, 122), 7: (0, 86), 8: (0, 87)}),
}


def cut_out(path):
    im = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)
    rgb, a = im[..., :3], im[..., 3] / 255
    # Painted cut-outs come with a faint glow around them and a slightly clear middle.
    a = np.clip((a - .35) / .5, 0, 1)
    a = np.where(nd.binary_erosion(a > .5, iterations=5), 1, a)
    solid = nd.binary_erosion(a > .95, iterations=1)
    i = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    k = np.where(solid, 1, np.clip((a - .6) / .4, 0, 1) * .5)[..., None]
    return rgb * k + rgb[i[0], i[1]] * (1 - k), a


def cells(a, columns, rows):
    """One mask for each cell: everything whose middle is in it, even if a tail reaches out."""
    h, w = a.shape
    label, n = nd.label(a > .1)
    size = nd.sum(a > .1, label, range(1, n + 1))
    middle = nd.center_of_mass(a > .1, label, range(1, n + 1))
    owner = np.full(n + 1, -1)
    for i, ((y, x), s) in enumerate(zip(middle, size)):
        if s > .004 * size.max():
            owner[i + 1] = int(y * rows // h) * columns + int(x * columns // w)
    return [np.where(owner[label] == c, a, 0) for c in range(columns * rows)]


def middle(m, part):
    ys, xs = np.nonzero(m > .5)
    y0, y1 = ys.min(), ys.max()
    if part == 'floor':
        near = ys > y1 - .16 * (y1 - y0)
        return (xs[near].min() + xs[near].max()) / 2, y1
    if part == 'top':
        near = ys < y0 + .1 * (y1 - y0)
        return xs[near].mean(), y0
    # The tail and legs are thin; what is left after shrinking is the trunk.
    trunk = nd.distance_transform_edt(m > .5)
    trunk = trunk > .45 * trunk.max()
    return np.nonzero(trunk)[1].mean(), None


def mouth(m):
    """The nose sticks out in front of the face, above the reaching paws."""
    ys, xs = np.nonzero(m > .5)
    front = xs > xs.max() - .3 * np.ptp(xs)
    top = ys[front].min()
    face = front & (ys < top + .15 * np.ptp(xs))
    x = xs[face].max()
    return x, ys[face & (xs > x - 6)].mean()


def line_up(rgb, shots, hold, part):
    """Shift each frame a few pixels, until the part that never moves is on top of the last one."""
    tall = max(s['box'][3] - s['box'][1] for s in shots)
    wide = max(max(-s['box'][0], s['box'][2]) for s in shots)
    n, r = int(tall * part), 12
    image = np.pad(np.dstack([rgb / 255, np.ones(rgb.shape[:2])]), ((99, 99), (wide + 99, wide + 99), (0, 0)))

    def look(s, dx=0, dy=0):
        m = np.pad(s['m'], ((99, 99), (wide + 99, wide + 99)))
        y = s['y'] + 99 + dy + (-n if hold == 'floor' else 0)
        area = np.s_[y:y + n, s['x'] + 99 + dx:s['x'] + 99 + dx + 2 * wide]
        return image[area][..., :3] * m[area][..., None]

    last = look(shots[0])
    for s in shots[1:]:
        best = min(((np.abs(look(s, dx, dy) - last).mean() + 1e-5 * (abs(dx) + abs(dy)), dx, dy)
                    for dx in range(-r, r + 1) for dy in range(-4, 5)))
        _, dx, dy = best
        s['x'] += dx
        s['y'] += dy
        b = s['box']
        s['box'] = (b[0] - dx, b[1] - dy, b[2] - dx, b[3] - dy)
        last = look(s)


def build(name, columns, rows, frames=None, hold='cell', size=None, match=0, nudge={}):
    rgb, a = cut_out(ROOT / f'art/sheets/{name}.webp')
    h, w = a.shape
    ch, cw = h / rows, w / columns
    masks = cells(a, columns, rows)
    shots = []
    for f in frames or range(columns * rows):
        m = masks[f]
        x, y = middle(m, hold)
        ys, xs = np.nonzero(m > .02)
        y = y if y is not None else (f // columns + 1) * ch
        x, y = (round(v + n) for v, n in zip((x, y), nudge.get(f, (0, 0))))
        shots.append(dict(m=m, x=x, y=y, box=(xs.min() - x, ys.min() - y, xs.max() + 1 - x, ys.max() + 1 - y)))
    if match:
        line_up(rgb, shots, hold, match)
    b = np.array([s['box'] for s in shots])
    x0, y0, x1, y1 = b[:, 0].min() - 3, b[:, 1].min() - 3, b[:, 2].max() + 3, b[:, 3].max() + 3
    if hold == 'floor':
        y1 = 1
    fw, fh = x1 - x0, y1 - y0
    k = min(1, (size or 10_000) / fw)
    tw, th = round(fw * k), round(fh * k)
    across = int(np.ceil(np.sqrt(len(shots) * th / tw)))
    down = -(-len(shots) // across)
    sheet = Image.new('RGBA', (across * tw, down * th))
    mouths = []
    pad = 400
    big = np.pad(rgb, ((pad, pad), (pad, pad), (0, 0)), 'edge')
    for i, s in enumerate(shots):
        area = np.s_[s['y'] + y0 + pad:s['y'] + y1 + pad, s['x'] + x0 + pad:s['x'] + x1 + pad]
        one = np.dstack([big[area], np.pad(s['m'], pad)[area] * 255])
        one = Image.fromarray(one.clip(0, 255).astype(np.uint8), 'RGBA').resize((tw, th), Image.LANCZOS)
        sheet.paste(one, (i % across * tw, i // across * th))
        if hold == 'mass':
            mx, my = mouth(s['m'])
            mouths.append([round((mx - s['x'] - x0) / fw, 3), round((my - s['y'] - y0) / fh, 3)])
    out = ROOT / f'public/art/moves/{name}.webp'
    sheet.save(out, quality=86, method=6)
    print(name, f'{len(shots)} frames {tw}x{th}, {out.stat().st_size // 1024} KB')
    # anchor, top: where the held point is, as a part of the frame, from the top left.
    return dict(columns=across, rows=down, frames=len(shots), width=tw, height=th,
                anchor=round(-x0 / fw, 3), top=round(-y0 / fh, 3)) | (dict(mouths=mouths) if mouths else {})


index = ROOT / 'src/lib/moves.json'
known = json.loads(index.read_text()) if index.exists() else {}
for name in sys.argv[1:] or SHEETS:
    options = dict(SHEETS[name])
    known[name] = build(name, *options.pop('grid'), **options)
index.write_text(json.dumps(known, indent=2) + '\n')
