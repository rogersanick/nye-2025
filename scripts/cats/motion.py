"""How the cats move. Every clip is worked out here as one pose per frame, then rig.py copies it
onto the Blender skeleton.

What makes it read as a cat:
  - feet that touch something stay where they are; the body moves over them
  - the head turns in quick steps and then holds, it does not sway
  - a strike is slow to load, very fast to land and slow to settle
  - the tail is a wave that runs from the root to the tip, with a tip that flicks by itself
  - loose parts (ears, head, paws) follow on springs, so nothing stops dead

Positions are in painting heights: x to the right, y down. Turns are in degrees, anticlockwise.
"""
import math
import numpy as np

FPS = 60


# ---- curves ----------------------------------------------------------------------------------

def blur(v, seconds, loop=False):
    n = max(1, int(seconds * FPS * 3))
    k = np.exp(-.5 * (np.arange(-n, n + 1) / (seconds * FPS)) ** 2)
    k /= k.sum()
    if loop:
        core = v[:-1]
        out = np.convolve(np.concatenate([core[-n:], core, core[:n]]), k, 'valid')
        return np.append(out, out[0])
    return np.convolve(np.concatenate([np.full(n, v[0]), v, np.full(n, v[-1])]), k, 'valid')


def spring(v, hz, damping=.7, loop=False):
    """Follow v like something hanging on a spring."""
    w, dt, steps = 2 * math.pi * hz, 1 / FPS / 4, 4
    out, x, s = np.empty_like(v), v[0], 0.
    for lap in range(2 if loop else 1):
        for i, goal in enumerate(v):
            for _ in range(steps):
                s += (w * w * (goal - x) - 2 * damping * w * s) * dt
                x += s * dt
            out[i] = x
    return out


class Clip:
    def __init__(self, seconds, loop=False, seed=1):
        self.T, self.loop = seconds, loop
        self.t = np.arange(round(seconds * FPS) + 1) / FPS
        self.random = np.random.default_rng(seed)
        self.pose = {}
        self.reach = {}      # limb -> (world x, world y, paw turn), all arrays

    def zero(self):
        return np.zeros_like(self.t)

    def path(self, keys, smooth=.04):
        """A flowing line through [time, value] keys."""
        x, y = np.array(keys, float).T
        h, d = np.diff(x), np.diff(y) / np.diff(x)
        m = np.zeros_like(y)
        for i in range(1, len(y) - 1):
            if d[i - 1] * d[i] > 0:
                a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
                m[i] = (a + b) / (a / d[i - 1] + b / d[i])
        i = np.clip(np.searchsorted(x, self.t, 'right') - 1, 0, len(h) - 1)
        s = np.clip((self.t - x[i]) / h[i], 0, 1)
        v = ((1 + 2 * s) * (1 - s) ** 2 * y[i] + s * (1 - s) ** 2 * h[i] * m[i]
             + s * s * (3 - 2 * s) * y[i + 1] - s * s * (1 - s) * h[i] * m[i + 1])
        return blur(v, smooth, self.loop) if smooth else v

    def holds(self, keys, move=.22, hz=3.6, damping=.62):
        """Hold still, then turn quickly to the next value at each [time, value, move?]."""
        v = np.full_like(self.t, keys[-1][1] if self.loop else keys[0][1])
        for i, (at, to, *own) in enumerate(keys):
            s = np.clip((self.t - at) / (own[0] if own else move), 0, 1)
            s = s ** 3 * (s * (6 * s - 15) + 10)
            v = v + (to - v) * s
        return spring(v, hz, damping, self.loop)

    def drift(self, size, slowest=1, seed=None):
        """Small living noise that never quite repeats within the clip."""
        r = np.random.default_rng(seed) if seed is not None else self.random
        v = self.zero()
        for k, a in ((slowest, 1), (slowest * 2 + 1, .5), (slowest * 3 + 2, .3)):
            v += a * np.sin(2 * math.pi * (k * self.t / self.T + r.random()))
        return size * v / 1.5

    def twitch(self, times, size, length=.13):
        """Ear and paw flicks: out at once, back a little slower."""
        v = self.zero()
        for at in times:
            s = (self.t - at) / length
            v += size * np.where(s > 0, np.clip(s, 0, None) * np.exp(1 - np.clip(s, 0, None) * 2.4) * 2.4, 0)
        return v

    def set(self, bone, **channels):
        """turn, nod, yaw in degrees; dx, dy, dz (towards the viewer) in painting heights."""
        into = self.pose.setdefault(bone, {})
        for k, v in channels.items():
            into[k] = into.get(k, 0) + v
        return self

    def tail(self, count, size, laps=2, lag=.13, grow=1.3, bend=0, flicks=(), swish=None):
        """A wave from root to tip. `swish` is a curve that makes it larger; `flicks` are times
        at which the tip whips."""
        t, louder = self.t, 1 if swish is None else swish
        for i in range(count):
            k = i / max(1, count - 1)
            p = 2 * math.pi * laps * t / self.T
            v = np.sin(p - i * lag * 2 * math.pi) + .35 * np.sin(2 * p - i * lag * 9 + 1.3)
            v = size * grow ** i * v * louder + bend * k
            for at in flicks:
                s = t - at - .06 * i
                v += k ** 1.5 * 30 * np.sin(s * 2 * math.pi * 2.1) * np.exp(-((s - .3) / .22) ** 2)
            self.set(f'tail{i + 1}', turn=v)

    def ears(self, left=(), right=(), back=0):
        self.set('ear_l', turn=self.twitch(left, 15) + back, yaw=self.twitch(left, 18))
        self.set('ear_r', turn=self.twitch(right, -15) + back, yaw=self.twitch(right, -18))

    def paw(self, limb, x, y, turn=0):
        self.reach[limb] = (x + self.zero(), y + self.zero(), turn + self.zero())


# ---- skeleton --------------------------------------------------------------------------------

def rotate(turn, v):
    """Turn a vector (or one per frame) anticlockwise on the page, where y points down."""
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    v = np.asarray(v, float)
    return np.stack([v[..., 0] * c + v[..., 1] * s, -v[..., 0] * s + v[..., 1] * c], -1)


def angle(v):
    return np.degrees(np.arctan2(-v[..., 1], v[..., 0]))


def solve(cfg, clip, aspect):
    """Fill in the bones that depend on others: planted feet, and limbs that reach for a point."""
    n = len(clip.t)
    unit = np.array([aspect, 1.])
    bones = {b['name']: b for b in cfg['bones']}
    rest = {k: (np.array(b['from']) * unit, np.array(b['to']) * unit) for k, b in bones.items()}
    get = lambda name, key: np.broadcast_to(clip.pose.get(name, {}).get(key, 0.), n).astype(float)
    done = {}

    def place(name):
        """World turn and position of a bone's root."""
        if name not in done:
            head, parent = rest[name][0], bones[name].get('parent')
            move = np.stack([get(name, 'dx'), get(name, 'dy')], -1)
            if parent:
                turn, at = place(parent)
                done[name] = (turn + get(name, 'turn'), at + rotate(turn, head - rest[parent][0] + move))
            else:
                done[name] = (get(name, 'turn'), head + move)
        return done[name]

    for limb, (x, y, paw_turn) in clip.reach.items():
        a, b, c = f'{limb}1', f'{limb}2', f'{limb}3'
        base, shoulder = place(a)
        base = base - get(a, 'turn')
        va, vb = rest[b][0] - rest[a][0], rest[b][1] - rest[b][0]
        la, lb = np.hypot(*va), np.hypot(*vb)
        bend = np.sign(va[0] * vb[1] - va[1] * vb[0])          # keep the elbow on its painted side
        to = np.stack([x, y], -1) - shoulder
        far = np.hypot(to[:, 0], to[:, 1])
        # Near full reach the limb eases out instead of snapping straight.
        most, soft = (la + lb) * .999, (la + lb) * .06
        d = np.where(far > most - soft, most - soft * np.exp(-(far - (most - soft)) / soft), far)
        d = np.maximum(d, abs(la - lb) * 1.05 + .15 * min(la, lb))
        inner = np.degrees(np.arccos(np.clip((la * la + d * d - lb * lb) / (2 * la * d), -1, 1)))
        outer = np.degrees(np.arccos(np.clip((la * la + lb * lb - d * d) / (2 * la * lb), -1, 1)))
        first = angle(to) + bend * inner
        second = first - bend * (180 - outer)
        t1 = first - angle(va) - base
        t2 = second - angle(vb) - (first - angle(va))
        wrap = lambda v: np.degrees(np.unwrap(np.radians((v + 180) % 360 - 180)))
        clip.set(a, turn=wrap(t1) - get(a, 'turn'))
        clip.set(b, turn=wrap(t2))
        if c in bones:
            clip.set(c, turn=wrap(paw_turn - (second - angle(vb))))
        done.clear()

    for name, b in bones.items():
        if b.get('plant'):
            foot, top = rest[name]
            turn, at = place(b['plant'])
            now = at + rotate(turn, top - rest[b['plant']][0]) - foot
            clip.set(name, turn=angle(now) - angle(top - foot),
                     stretch=np.hypot(now[:, 0], now[:, 1]) / np.hypot(*(top - foot)) - 1)
    return clip.pose


# ---- the cats --------------------------------------------------------------------------------

def calico():
    """She sits with one paw up, watching the lantern. Then she hits it. Now and then she washes."""
    rest = (.802, .262)

    def breath(c, laps):
        v = np.sin(2 * math.pi * laps * c.t / c.T)
        c.set('chest', dy=-.0028 * v, turn=.35 * v)

    idle = Clip(12, loop=True, seed=3)
    breath(idle, 5)
    lean = idle.path([[0, 0], [2.6, .6], [5, -1], [8, .8], [10.4, -.4], [12, 0]], .3)
    idle.set('hips', turn=lean * .6, dx=.002 * lean)
    idle.set('chest', turn=lean)
    idle.set('head', turn=idle.holds([[1.5, 4], [3.6, -5], [5.4, -4], [6.8, 6], [9.3, 1], [11.2, 0]]) - 1,
             yaw=idle.holds([[1.5, -4], [3.6, 9], [6.8, -10], [9.3, 3], [11.2, 0]]),
             nod=idle.holds([[3.6, 5], [6.8, -3], [9.3, 0]]))
    idle.ears([2.1, 2.32, 8.4], [4.7, 10.2, 10.4])
    # The raised paw hangs loose and opens and closes a little.
    idle.paw('arm', rest[0] + idle.drift(.008, 2) , rest[1] + idle.drift(.011, 3)
             + idle.path([[0, 0], [6.6, 0], [7.4, -.035], [8.8, -.03], [9.8, 0], [12, 0]], .12),
             -24 + idle.drift(5, 3) + idle.twitch([7.5, 7.8], 18, .16))
    idle.tail(4, 4.2, laps=2, grow=1.45, flicks=[3.4, 8.9])

    play = Clip(3.8, seed=5)
    p = play.path
    x = p([[0, 0], [.25, .0], [.62, -.08], [.72, .03], [.80, .014], [.95, -.05], [1.10, -.066], [1.18, .034], [1.27, -.006],
           [1.37, -.05], [1.45, .028], [1.6, -.036], [2.0, -.04], [2.6, -.01], [3.4, 0], [3.8, 0]], .014)
    y = p([[0, 0], [.25, .0], [.62, .034], [.72, -.076], [.80, -.07], [.95, -.02], [1.10, -.012], [1.18, -.08], [1.27, -.06],
           [1.37, -.02], [1.45, -.07], [1.6, -.03], [2.0, -.02], [2.6, -.01], [3.4, 0], [3.8, 0]], .014)
    paw = p([[0, -24], [.3, -20], [.62, 26], [.73, -20], [.85, -32], [1.08, 20], [1.19, -22], [1.27, -28], [1.37, 14],
             [1.46, -24], [1.6, -34], [2.0, -14], [2.4, -30], [3.3, -24], [3.8, -24]], .016)
    play.paw('arm', rest[0] + x, rest[1] + y, spring(paw, 7, .6))
    # Sink and lean back to load, then rise into the hit.
    load = spring(p([[0, 0], [.55, 1], [.66, 1], [.76, -.9], [1.0, .1], [1.12, .3], [1.22, -.7], [1.5, -.5], [1.9, -.1], [2.6, 0], [3.8, 0]], .02), 5, .7)
    play.set('hips', turn=1.6 * load, dy=.007 * load, dx=-.006 * load)
    play.set('chest', turn=4.2 * load, dy=.008 * load)
    play.set('head', turn=-3.2 * load + play.holds([[.1, 3], [1.6, -4], [1.95, 5], [2.35, -3], [3.1, 0]], .16) - 1,
             yaw=play.holds([[.1, 5], [1.65, 12], [2.05, -6], [2.45, 8], [3.1, 0]], .2),
             nod=-3 * load)
    play.ears([2.0], [1.7, 2.7], )
    play.tail(4, 6, laps=2.5, grow=1.4, flicks=[.1, 1.5, 2.2])
    breath(play, 2)

    wash = Clip(6.4, seed=8)
    p = wash.path
    down = p([[0, 0], [.7, 1], [4.9, 1], [5.8, 0], [6.4, 0]], .08)
    lick = np.where((wash.t > .85) & (wash.t < 4.75), 1., 0.)
    lick[(wash.t > 2.75) & (wash.t < 3.35)] = 0      # she stops to look up
    lick = blur(lick, .08) * np.sin(2 * math.pi * 2.15 * wash.t)
    look = p([[0, 0], [2.7, 0], [2.9, 1], [3.2, 1], [3.45, 0], [6.4, 0]], .05)
    wash.set('chest', turn=-1.5 * down, nod=2 * down)
    wash.set('head', turn=-15 * down + 3.2 * lick + 12 * look - 1, nod=9 * down + 6 * lick - 9 * look,
             yaw=4 * down - 10 * look, dy=.012 * down)
    wash.paw('arm', rest[0] - .069 * down + .004 * lick, rest[1] + .045 * down - .012 * lick, -24 + 66 * down - 5 * lick)
    wash.set('arm1', dz=.10 * down)
    wash.ears([3.0], [3.05, 5.2])
    wash.tail(4, 4.2, laps=2, grow=1.45, flicks=[4.1])
    breath(wash, 3)
    return dict(idle=idle, play=play, wash=wash)


def kitten():
    """One long loop at the edge of a cloth: hang on, climb paw over paw, look over the top, lose
    her grip, slide, and get going again. Her claws stay where they took hold of the cloth."""
    A = 1024 / 1536
    T, STEP, STRIDE, STEPS = 18., .46, .132, 7
    c = Clip(T, loop=True, seed=11)
    t = c.t
    start, stop = 2.6, 2.6 + STEP * STEPS
    top = STRIDE * STEPS
    # Two pulls in every step, one for each pair of paws.
    k = np.clip((t - start) / STEP, 0, STEPS)
    climb = STRIDE * (k - .72 * np.sin(4 * math.pi * k) / (4 * math.pi))
    climb = np.where(t < start, 0, np.where(t > stop, top, climb))
    # Then the claws slip: three jerks, a long slide and a stop.
    slide = c.path([[0, 0], [11.4, 0], [11.62, .05], [11.95, .055], [12.12, .125], [12.5, .135], [13.7, top + .012], [14.1, top], [T, top]], .035)
    up = climb - slide
    c.root = up
    going = c.path([[0, 0], [start - .25, 0], [start + .1, 1], [stop - .1, 1], [stop + .35, 0], [T, 0]], .06)
    slip = c.path([[0, 0], [11.3, 0], [11.6, .7], [12.4, .8], [12.7, 1], [13.6, 1], [14.2, 0], [T, 0]], .06)
    beat = 2 * math.pi * k
    # Shoulders and hips swing against each other as she pulls.
    c.set('hips', turn=going * 5 * np.sin(beat) + c.drift(.8, 1), dx=.006 * going * np.cos(2 * beat))
    c.set('chest', turn=-going * 8 * np.sin(beat + .4) + c.drift(1, 2))

    limbs = {'arm': (.82, .10, 0.), 'low': (.87, .28, .5), 'leg': (.83, .60, .5), 'hind': (.40, .87, 0.)}
    middle = {'arm': .045, 'low': .045, 'leg': .0, 'hind': -.03}
    for limb, (fx, fy, phase) in limbs.items():
        x, y = fx * A, fy
        # In each step a paw holds for two thirds, then lets go, swings and takes a new hold.
        q = k + phase
        n, f = np.floor(q), q % 1
        s = np.clip((f - .62) / .38, 0, 1)
        s = s ** 3 * (s * (6 * s - 15) + 10)
        hold = STRIDE * (n + s - phase)                      # how far up the cloth its claws are
        hold = np.where(k <= 0, 0, np.where(k >= STEPS, top, hold))
        # Come and go gently: at both ends every paw is back in its painted place.
        ease = c.path([[0, 0], [start, 0], [start + STEP * .8, 1], [stop - STEP * .8, 1], [stop, 0], [T, 0]], .05)
        px = x + 0 * t
        py = y - (hold - climb) * ease + middle[limb] * ease
        lift = np.sin(math.pi * np.clip((f - .62) / .38, 0, 1)) * ease * going
        px = px - .035 * lift
        # Sliding: the paws are dragged up and out, and the back feet run to find a hold.
        run = 2 * math.pi * 3.4 * t + phase * 2 * math.pi
        if limb in ('leg', 'hind'):
            fast = c.path([[0, 0], [11.7, 0], [12.6, 1], [13.7, 1], [14.1, 0], [T, 0]], .06)
            py = py + slip * .02 + fast * .045 * np.sin(run)
            px = px - fast * .03 * (1 + np.cos(run))
        else:
            py = py + slip * (.02 if limb == 'arm' else -.045) + slip * .006 * np.sin(run * 2.3)
        if limb == 'low':
            # At the top she lets go with one paw and reaches for whoever is up there.
            r = c.path([[0, 0], [7.35, 0], [7.7, .75], [7.9, .35], [8.08, 1], [8.25, .3], [8.42, 1], [8.7, .4], [9.3, 0], [T, 0]], .03)
            py = py - .085 * r
            px = px + .02 * r - .03 * np.sin(math.pi * np.clip(r, 0, 1))
        c.paw(limb, px, py)
    c.set('head',
          turn=c.holds([[.5, 5], [1.7, 9], [2.6, 6], [stop, 9], [7.3, 14], [9.5, -4], [10.6, -9], [11.5, 6], [12.6, -6], [14.5, 3], [16.3, -5], [17.6, 0]])
          + going * 3 * np.sin(beat + .9),
          yaw=c.holds([[.5, -10], [1.7, 6], [stop, 4], [9.5, -14], [10.6, -5], [11.5, 6], [14.5, -10], [16.3, 8], [17.6, 0]]),
          nod=c.holds([[1.7, -6], [7.3, -10], [9.5, 4], [10.6, 10], [11.5, 0], [14.5, 3], [17.6, 0]]))
    c.ears([1.2, 7.4, 9.9, 15.4, 15.6], [6.4, 10.3, 16.9], back=14 * slip)
    lively = 1 + 1.4 * going + 2 * slip
    c.tail(4, 6, laps=7, lag=.12, grow=1.25, flicks=[7.6, 9.7, 16], swish=lively)
    return dict(idle=c)


def black():
    """He lies along the top of the scroll. The tail and one arm hang down."""
    rest = (.3225 * 1.5, .752)

    def breathe(c, laps):
        v = np.sin(2 * math.pi * laps * c.t / c.T)
        c.set('ribs', dy=-.0045 * v, stretch=.022 * v)
        c.set('head', dy=-.0016 * np.sin(2 * math.pi * laps * c.t / c.T - .8))

    idle = Clip(14, loop=True, seed=21)
    breathe(idle, 4)
    idle.set('head', turn=idle.holds([[2.4, -2.2], [5.2, 1.6], [6, 1.2], [9.7, -1.2], [12.6, 0]], .5, 1.6, .9),
             yaw=idle.holds([[2.4, -4], [5.2, 6], [9.7, -3], [12.6, 0]], .5, 1.6, .9))
    idle.paw('arm', rest[0] + .004 + idle.drift(.005, 2), rest[1] - .012 + idle.drift(.004, 3), idle.drift(4, 3) + idle.twitch([7.2, 7.45], 14, .2))
    idle.ears([3.3, 3.5, 9.4], [6.7, 11.5])
    slow = idle.path([[0, 1], [4, .5], [7, 1.2], [10, .7], [14, 1]], .5)
    idle.tail(5, 3.4, laps=3, lag=.1, grow=1.42, flicks=[4.6, 8.1, 12.2], swish=slow)

    play = Clip(4.6, seed=23)
    p = play.path
    up = spring(p([[0, 0], [.5, 1], [2.9, 1], [3.9, 0], [4.6, 0]], .08), 2.4, .75)
    # Three lazy swipes at something below: far back, quick through, hang.
    sx = p([[0, 0], [.55, 0], [.95, .085], [1.10, -.13], [1.35, -.06], [1.55, .05], [1.68, -.125], [1.95, -.05], [2.25, .06], [2.4, -.10], [2.8, -.02], [3.4, .012], [4.0, 0], [4.6, 0]], .025)
    sy = p([[0, 0], [.55, -.02], [.95, -.075], [1.10, -.055], [1.35, -.03], [1.55, -.05], [1.68, -.05], [1.95, -.03], [2.25, -.05], [2.4, -.04], [2.8, -.015], [3.6, 0], [4.6, 0]], .03)
    curl = p([[0, 0], [.95, 38], [1.12, -34], [1.4, -8], [1.56, 32], [1.70, -30], [2.0, -6], [2.26, 28], [2.43, -24], [3, 0], [4.6, 0]], .02)
    play.paw('arm', rest[0] + .004 + sx, rest[1] - .012 + sy, spring(curl, 6, .55))
    play.set('body', turn=-1.6 * up, dy=-.004 * up)
    play.set('head', turn=-9 * up + play.holds([[1.0, 5], [1.5, -2], [2.3, 5], [2.9, 0]], .14), dy=-.03 * up, dx=.012 * up,
             nod=6 * up, yaw=play.holds([[.1, 10], [1.2, -4], [1.7, 9], [2.5, -3], [3.2, 0]], .2))
    play.ears([.2, 3.6], [.35, 2.7])
    breathe(play, 2)
    play.tail(5, 6, laps=2, lag=.1, grow=1.4, flicks=[.1, 1.6, 2.6])

    # A long stretch: head down, arm out to the last toe, a shiver, and flat again.
    out = Clip(4.2, seed=25)
    p = out.path
    s = p([[0, 0], [1.3, 1], [2.4, 1], [3.5, 0], [4.2, 0]], .12)
    shiver = blur(np.where((out.t > 1.45) & (out.t < 2.3), 1., 0.), .12) * np.sin(2 * math.pi * 11 * out.t)
    out.paw('arm', rest[0] + .004 - .02 * s + .0022 * shiver, rest[1] - .012 + .06 * s, -16 * s + 2 * shiver)
    out.set('arm1', dy=.018 * s)
    out.set('body', turn=1.5 * s, dy=.004 * s)
    out.set('rump', dy=-.014 * s, turn=-1.5 * s)
    out.set('head', turn=7 * s + .5 * shiver, nod=-9 * s, yaw=-4 * s, dy=-.008 * s)
    out.ears([3.2], [3.3], back=0)
    out.set('ear_l', turn=10 * s).set('ear_r', turn=12 * s)
    breathe(out, 1)
    out.tail(5, 3.4, laps=1, lag=.1, grow=1.42, flicks=[2.3])
    return dict(idle=idle, play=play, stretch=out)


def ginger():
    """He looks round the edge of a cloth and kneads it."""
    idle = Clip(11, loop=True, seed=31)
    v = np.sin(2 * math.pi * 4 * idle.t / 11)
    idle.set('body', dy=-.002 * v, turn=.3 * v)
    idle.set('head', turn=idle.holds([[1.2, 5], [2.9, -4], [4.4, -5], [6.1, 7], [8.0, 2], [10, 0]]),
             yaw=idle.holds([[1.2, -7], [2.9, 9], [6.1, 3], [8.0, -9], [10, 0]]),
             nod=idle.holds([[2.9, 5], [4.4, -4], [6.1, 0]]))
    idle.ears([1.0, 5.2, 5.45], [3.6, 7.4, 7.62, 9.5])
    # Making biscuits: one paw presses while the other opens.
    on = idle.path([[0, 0], [3.6, 0], [4.2, 1], [8.8, 1], [9.5, 0], [11, 0]], .15)
    press = on * np.sin(2 * math.pi * 11 * idle.t / 11 * 1.0)
    knead(idle, press)

    play = Clip(2.6, seed=33)
    p = play.path
    # Something moved. Down, wiggle, pat pat, up.
    low = spring(p([[0, 0], [.35, 1], [1.0, 1], [1.2, -.4], [1.7, 0], [2.6, 0]], .03), 3.6, .65)
    wiggle = blur(np.where((play.t > .4) & (play.t < 1.0), 1., 0.), .06) * np.sin(2 * math.pi * 4.6 * play.t)
    play.set('body', dy=.018 * low, dx=.004 * wiggle, turn=1.2 * wiggle)
    play.set('head', turn=-5 * low + 1.8 * wiggle + play.holds([[1.6, 6], [2.1, 0]]), nod=8 * low, yaw=play.holds([[.1, 9], [1.6, -5], [2.1, 0]]))
    hit = p([[0, 0], [.95, .5], [1.08, -1], [1.25, .6], [1.36, -1], [1.6, .2], [2.0, 0], [2.6, 0]], .018)
    play.set('paw_a1', turn=16 * hit, dx=-.02 * hit).set('paw_a2', turn=spring(20 * hit, 6, .5))
    play.set('paw_b1', turn=-3 * hit)
    play.ears([.15], [.25, 1.9])
    return dict(idle=idle, play=play)


def knead(c, press):
    for name, s in (('paw_a', press), ('paw_b', -press)):
        c.set(f'{name}1', dx=.016 * s, turn=5 * s)
        c.set(f'{name}2', turn=-13 * s, dx=.004 * s)
    c.set('body', dy=.004 * abs(press), turn=.6 * press)
    c.set('head', dy=.002 * abs(press), turn=-.5 * press)


def grey():
    """She lies in wait beside a lantern, pushes it to the edge while looking at you, and pushes
    it off."""
    A = 1.5
    rest = (.868 * A, .722)   # drawn back a little from the painted pose

    def breathe(c, laps):
        v = np.sin(2 * math.pi * laps * c.t / c.T)
        c.set('hips', dy=-.003 * v)
        c.set('chest', dy=-.0025 * np.sin(2 * math.pi * laps * c.t / c.T - .5))

    idle = Clip(12, loop=True, seed=41)
    breathe(idle, 5)
    lean = idle.path([[0, 0], [3, .8], [6, -.6], [9, 1], [12, 0]], .3)
    idle.set('hips', dx=.004 * lean - .012).set('chest', turn=.8 * lean, dx=-.03)
    idle.set('head', turn=idle.holds([[1.3, -7], [3.2, 4], [5.3, 3], [6.9, -8], [8.9, 5], [11, 0]]),
             yaw=idle.holds([[1.3, 17], [3.2, -5], [5.3, 3], [6.9, 16], [8.9, -8], [11, 0]]),
             nod=idle.holds([[1.3, 6], [3.2, -2], [6.9, 6], [8.9, 0]]))
    idle.paw('arm', rest[0] + 0 * lean, rest[1] + idle.twitch([4.4, 4.65], -.02, .15), idle.twitch([4.4, 4.65], 14, .15))
    idle.ears([2.2, 6.4, 6.6], [4.1, 9.8, 10.0])
    idle.tail(4, 4.6, laps=3, grow=1.4, flicks=[2.0, 7.7, 10.4])

    push = Clip(6.4, seed=43)
    p = push.path
    reach = p([[0, 0], [.6, 0], [.95, .010], [1.05, .022], [1.7, .070], [2.75, .072], [2.95, .062], [3.11, .20], [3.35, .16], [4.0, .12], [4.8, .02], [5.3, 0], [6.4, 0]], .022)
    lift = p([[0, 0], [.55, 0], [.78, -.05], [1.0, -.022], [1.6, -.018], [2.75, -.018], [2.95, -.05], [3.09, -.02], [3.4, -.035], [4.0, -.05], [4.7, -.03], [5.3, 0], [6.4, 0]], .025)
    flat = p([[0, 0], [.6, 0], [.8, 24], [1.0, 10], [1.7, 4], [2.75, 5], [2.95, 24], [3.13, 2], [3.4, -26], [4.1, -18], [4.9, 0], [6.4, 0]], .025)
    push.paw('arm', rest[0] + reach, rest[1] + lift, spring(flat, 7, .65))
    over = spring(p([[0, 0], [.6, .1], [1.7, .5], [2.8, .4], [3.1, 1], [3.5, 1.25], [4.3, 1.1], [5.1, 0], [6.4, 0]], .05), 3, .8)
    push.set('hips', dx=-.012 + .055 * over, dy=-.004 * over).set('chest', turn=-2.6 * over, dx=-.03 + .056 * over)
    # Look at the lantern. Look at you. Shove. Lean out and watch it go.
    push.set('head', turn=push.holds([[.1, -8], [1.75, 5], [3.12, -18, .3], [4.5, 2], [5.3, 0]]),
             yaw=push.holds([[.1, 18], [1.75, -5], [3.12, 15, .3], [4.5, -6], [5.3, 0]]),
             nod=push.holds([[.1, 7], [1.75, -3], [3.12, 13, .3], [4.5, 0]]), dx=.018 * over)
    push.ears([2.2, 4.7], [2.35, 3.2])
    breathe(push, 3)
    push.tail(4, 5.5, laps=2, grow=1.4, flicks=[1.9, 2.4, 4.8])
    return dict(idle=idle, play=push)


def rat():
    """The rat above the kitten. One loop, as long as hers (kitten): he watches her climb, ducks when
    she gets there, turns up further along and watches her slide down."""
    c = Clip(18., loop=True, seed=51)
    t = c.t
    HIDE = .66
    down = c.path([[0, 0], [1.6, 0], [1.75, .3], [2.4, .3], [2.55, 0], [6.0, 0], [6.16, 1], [9.7, 1], [10.0, .42], [10.5, .42],
                   [10.68, 0], [15.6, 0], [15.8, 1], [17.2, 1], [17.5, .3], [17.8, 0], [18, 0]], .035)
    along = np.where((t > 7.5) & (t < 16.5), 1.75, 0)
    c.root, c.across = -spring(down, 5, .62, True) * HIDE, along
    sniff = np.where(((t > .3) & (t < 1.3)) | ((t > 3.4) & (t < 4.3)) | ((t > 14) & (t < 15)), 1., 0.)
    sniff = blur(sniff, .1) * np.sin(2 * math.pi * 7 * t)
    v = np.sin(2 * math.pi * 22 * t / 18)
    c.set('body', dy=-.003 * v)
    c.set('head', dy=.004 * sniff - .003 * v, nod=2.2 * sniff + c.holds([[2.6, 8], [5.2, 13], [10.6, 5], [12.4, 12], [17, 0]], .16, 5),
          turn=c.holds([[.8, 5], [2.7, -6], [4.4, 3], [5.6, -8], [10.8, 9], [11.8, 4], [13.3, 11], [14.8, -4], [17.4, 0]], .14, 5),
          yaw=c.holds([[.8, 9], [2.7, -12], [4.4, 4], [5.6, -14], [10.8, -16], [13.3, -8], [14.8, 8], [17.4, 0]], .14, 5))
    for ear, side, times in (('ear_l', 1, [.5, 3.1, 5.5, 11.6, 14.2]), ('ear_r', -1, [1.2, 3.3, 5.6, 11.7, 13.0])):
        c.set(ear, turn=side * c.twitch(times, 13, .1), yaw=side * c.twitch(times, 25, .1))
    return dict(idle=c)


def gallop():
    """One stride. Hind feet land under her, she stretches out, front feet land, she folds up."""
    c = Clip(.52, loop=True)
    p = 2 * math.pi * c.t / c.T

    def leg(name, phase, hind, dz):
        a = p + phase
        swing = (.5 + .5 * np.cos(a - .25)) ** 1.4         # folded while it travels forwards
        push = np.clip(-np.sin(a), 0, 1) ** 2               # straight as it leaves the ground
        if hind:
            c.set(f'{name}1', turn=6 + 40 * np.sin(a), dz=dz)
            c.set(f'{name}2', turn=-62 * swing - 16 * push)
            c.set(f'{name}3', turn=50 * swing - 34 * push)
        else:
            c.set(f'{name}1', turn=2 + 42 * np.sin(a) + 8 * swing, dz=dz)
            c.set(f'{name}2', turn=-78 * swing + 4)
            c.set(f'{name}3', turn=-34 * swing - 30 * push)

    leg('nh', .35, True, .015)
    leg('fh', -.35, True, -.09)
    leg('nf', math.pi - .3, False, .015)
    leg('ff', math.pi + .4, False, -.09)
    fold = np.sin(p)
    c.set('body', turn=4 * np.cos(p), dy=.022 * np.sin(2 * p + .4))
    c.set('rump', turn=15 * fold, dx=.012 * fold)
    c.set('chest', turn=-11 * fold)
    c.set('head', turn=9 * np.sin(p - .15) - 4 * np.cos(p) - 7)
    c.set('cord', turn=9 + 13 * np.sin(p - 1.5)).set('glow', turn=6 + 9 * np.sin(p - 2.2))
    for i in range(3):
        c.set(f'tail{i + 1}', turn=(16, 4, -6)[i] + (12, 13, 15)[i] * np.sin(p - 1.1 - .75 * i))
    return dict(run=c)


CLIPS = {'rat-peek': rat, 'runner': gallop, 'runner-fluffy': gallop, 'calico-bat': calico, 'kitten-climb': kitten, 'black-lounge': black, 'ginger-peek': ginger, 'grey-push': grey}
