# /// script
# dependencies = ["numpy", "scipy", "pillow"]
# ///
"""Step 1 of 2: turns each painted cut-out in art/ into a rounded 3D shell with bone weights.

Run through scripts/cats/build.sh. Writes public/art/cats/<name>.webp and art/build/<name>.npz,
which rig.py opens in Blender. The bones are in cats.py.
"""
import sys
import numpy as np
from pathlib import Path
from PIL import Image
from scipy import ndimage as nd
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import dijkstra
from cats import CATS

ROOT = Path(__file__).resolve().parents[2]


def cut_out(path):
    """RGB and alpha as floats, with a flat magenta background removed if there is one."""
    im = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255
    rgb, a = im[..., :3].copy(), im[..., 3].copy()
    if a.min() > .5:
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
        key = np.clip(np.minimum(r, b) - g, 0, 1)               # 1 on pure magenta
        a = 1 - np.clip((key - .12) / .55, 0, 1)
        spill = np.clip(np.minimum(r, b) - g - .02, 0, 1) * (a < .995)
        rgb[..., 0] -= spill
        rgb[..., 2] -= spill
    # Generated cut-outs can be slightly see-through in the middle. Only the edges should be soft.
    a = np.clip(a / .8, 0, 1)
    inside = nd.binary_erosion(a > .3, iterations=6)
    a = np.where(inside, 1, a)
    # Keep the big pieces, drop specks.
    label, n = nd.label(a > .3)
    if n > 1:
        sizes = nd.sum(a > .3, label, range(1, n + 1))
        keep = np.isin(label, 1 + np.flatnonzero(sizes > .01 * sizes.max()))
        a *= nd.binary_dilation(keep, iterations=4)
    # Bleed solid colour outwards, so soft edges never show the old background.
    solid = a > .9
    idx = nd.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    fill = rgb[idx[0], idx[1]]
    k = np.clip((a - .3) / .6, 0, 1)[..., None]
    return np.clip(rgb * k + fill * (1 - k), 0, 1), a


def inflate(mask, step):
    """Height of a soft balloon over the mask: thick bodies are deep, thin legs are shallow."""
    small = mask[::step, ::step].astype(np.float32)
    h = np.zeros_like(small)
    for _ in range(2600):
        avg = (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1)) / 4
        h = (avg + .25) * small
    return np.sqrt(h) * step


def save(rgb, a, path, size):
    tex = Image.fromarray((np.dstack([rgb, a]) * 255).astype(np.uint8), 'RGBA')
    tex.thumbnail((size, size), Image.LANCZOS)
    tex.save(path, quality=88, method=6, exact=True)


def build(name, cfg):
    rgb, a = cut_out(ROOT / f'art/{name}.png')
    H, W = a.shape
    out = ROOT / 'public/art/cats'
    out.mkdir(parents=True, exist_ok=True)
    if cfg.get('picture', True):
        save(rgb, a, out / f'{name}.webp', cfg.get('texture', 1024))

    step = max(4, round(max(W, H) / cfg['grid']))
    height = inflate(nd.binary_erosion(a > .5, iterations=3), 4)
    height = nd.zoom(height, (H / height.shape[0], W / height.shape[1]), order=1)[:H, :W]
    height = nd.gaussian_filter(height, step * .8) * cfg.get('depth', .8)

    ys, xs = np.mgrid[0:H:step, 0:W:step]
    # A cell belongs to the shell if any fur is in it.
    cover = nd.maximum_filter(a, step * 3)[ys, xs] > .05
    index = -np.ones(ys.shape, int)
    index[cover] = np.arange(cover.sum())
    px, py = xs[cover].astype(float), ys[cover].astype(float)
    tl, tr, bl, br = index[:-1, :-1], index[:-1, 1:], index[1:, :-1], index[1:, 1:]
    faces = np.concatenate([
        np.stack([t.ravel() for t in tri], 1)[np.all([t.ravel() >= 0 for t in tri], 0)]
        for tri in ((tl, bl, br), (tl, br, tr))])

    # Weights: distance to each bone measured through the body, so a tail lying close to a leg
    # does not pull on it.
    joints = {b['name']: np.array([b['from'], b['to']]) * [W, H] for b in cfg['bones']}
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    for (ax, ay), (bx, by) in cfg.get('cuts', []):
        side = lambda x0, y0, x1, y1, x, y: (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)
        x0, y0, x1, y1 = px[edges[:, 0]] / W, py[edges[:, 0]] / H, px[edges[:, 1]] / W, py[edges[:, 1]] / H
        crossed = ((side(ax, ay, bx, by, x0, y0) * side(ax, ay, bx, by, x1, y1) <= 0)
                   & (side(x0, y0, x1, y1, ax, ay) * side(x0, y0, x1, y1, bx, by) <= 0))
        edges = edges[~crossed]
    solid = a[py.astype(int), px.astype(int)]
    length = np.hypot(px[edges[:, 0]] - px[edges[:, 1]], py[edges[:, 0]] - py[edges[:, 1]])
    length *= 1 + 5 * (np.minimum(solid[edges[:, 0]], solid[edges[:, 1]]) < .4)   # see-through costs more
    graph = coo_matrix((length, (edges[:, 0], edges[:, 1])), (len(px), len(px))).tocsr()
    dist = []
    for b in cfg['bones']:
        p, q = joints[b['name']]
        samples = p + np.linspace(0, 1, 14)[:, None] * (q - p)
        seeds = np.unique([np.argmin((px - s[0])**2 + (py - s[1])**2) for s in samples])
        d = dijkstra(graph, directed=False, indices=seeds, min_only=True)
        dist.append(np.where(np.isfinite(d), d, 1e5) / b.get('reach', 1))
    dist = np.array(dist).T
    w = 1 / (dist + .012 * max(W, H)) ** cfg.get('stiff', 4)
    if w.shape[1] > 4:   # glTF allows four bones per point
        w[w < np.sort(w, 1)[:, [-4]]] = 0
    w /= w.sum(1, keepdims=True)
    # Smooth the weights over the skin, so joints bend like flesh and not like a hinge.
    both = np.concatenate([edges, edges[:, ::-1]])
    near = coo_matrix((np.ones(len(both)), (both[:, 0], both[:, 1])), (len(px), len(px))).tocsr()
    near.data[:] = 1
    count = np.asarray(near.sum(1)).ravel()
    near = diags(1 / np.maximum(count, 1)) @ near + diags((count == 0).astype(float))
    for _ in range(cfg.get('soften', 10)):
        w = .4 * w + .6 * (near @ w)
    if w.shape[1] > 4:
        w[w < np.sort(w, 1)[:, [-4]]] = 0
    w /= w.sum(1, keepdims=True)

    z = height[py.astype(int), px.astype(int)]
    np.savez(ROOT / f'art/build/{name}.npz', px=px, py=py, z=z, faces=faces, weights=w, W=W, H=H)
    print(name, f'{W}x{H}', len(px), 'points', len(faces), 'faces')


for name in sys.argv[1:] or CATS:
    build(name, CATS[name])
