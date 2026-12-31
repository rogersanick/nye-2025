# /// script
# dependencies = ["numpy", "scipy", "pillow"]
# ///
"""Lines up the nine standing cats of art/nine-stand.png, so that one skeleton fits them all.

Writes public/art/nine-stand.webp (3x3, for the page) and two outlines that become the shells:
art/runner.png (eight cats on top of each other) and art/runner-fluffy.png (the longhair). Run once before build.sh when the painting changes.
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parents[2]
W, H = 384, 288
full = np.asarray(Image.open(ROOT / 'art/nine-stand.png').convert('RGBA')).astype(float)
cell = full.shape[0] // 3
sheet = np.zeros((3 * H, 3 * W, 4))
tops = {'runner': np.zeros((H, W, 4)), 'runner-fluffy': np.zeros((H, W, 4))}
for i in range(9):
    # Neighbours may reach over the grid line, so look at a wider window and keep one cat.
    y0, x0 = i // 3 * cell, i % 3 * cell
    pad = 40
    window = np.pad(full, ((pad, pad), (pad, pad), (0, 0)))[y0:y0 + cell + 2 * pad, x0:x0 + cell + 2 * pad].copy()
    label, n = nd.label(window[..., 3] > 60)
    size = nd.sum(np.ones(label.shape), label, range(1, n + 1))
    cat = nd.binary_dilation(label == 1 + int(np.argmax(size)), iterations=4)
    window[..., 3] *= cat
    ys, xs = np.nonzero(window[..., 3] > 60)
    # Same floor, and the same place for the lantern.
    right, bottom = xs.max() + 13, ys.max() + 12
    crop = np.pad(window, ((H, H), (W, W), (0, 0)))[bottom:bottom + H, right:right + W]
    # Colour under the soft edge, so it never looks dark.
    idx = nd.distance_transform_edt(crop[..., 3] < 230, return_distances=False, return_indices=True)
    solid = crop[..., :3][idx[0], idx[1]]
    k = np.clip(crop[..., 3:] / 255, 0, 1)
    crop[..., :3] = crop[..., :3] * k + solid * (1 - k)
    sheet[i // 3 * H:(i // 3 + 1) * H, i % 3 * W:(i % 3 + 1) * W] = crop
    top = tops['runner-fluffy' if i == 4 else 'runner']
    more = crop[..., 3] > top[..., 3]
    top[more] = crop[more]
    print(i, 'cat box', xs.min() - right + W, ys.min() - bottom + H, 'to', xs.max() - right + W, ys.max() - bottom + H)
Image.fromarray(sheet.clip(0, 255).astype(np.uint8), 'RGBA').save(ROOT / 'public/art/nine-stand.webp', quality=90, method=6)
for name, top in tops.items():
    image = Image.fromarray(top.clip(0, 255).astype(np.uint8), 'RGBA')
    image.resize((W * 4, H * 4), Image.LANCZOS).save(ROOT / f'art/{name}.png')
