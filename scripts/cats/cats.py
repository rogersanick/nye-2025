"""The bones and eyelids of every painted cat. Positions are fractions of the painting's width and
height, from the top left.

bones  name, from, to, parent, reach (how far its pull goes).
       plant: a foot that never slides. The bone runs from the foot up to a point on `plant`, and
       turns and stretches to stay attached to it.
cuts   lines that no bone pulls across.
lids   centre, radius, tilt, fur (where to copy fur from). They rest closed; the page opens them.
"""


def bone(name, a, b, parent=None, **more):
    return {'name': name, 'from': a, 'to': b, 'parent': parent, **more}


def chain(prefix, points, parent, **more):
    bones = []
    for i, (a, b) in enumerate(zip(points, points[1:])):
        bones.append(bone(f'{prefix}{i + 1}', a, b, parent, **more))
        parent = f'{prefix}{i + 1}'
    return bones


def ears(left, right):
    return [bone('ear_l', *left, 'head', reach=.6), bone('ear_r', *right, 'head', reach=.6)]


def runner():
    """The skeleton that all nine lantern cats share when they gallop. n is near, f is far."""
    return dict(
        origin=[.5, .6], grid=130, depth=.55, soften=6, picture=False,
        # The lantern hangs close to the chest, but neither may pull on the other.
        cuts=[[[.818, .78], [.818, .46]], [[.818, .46], [.862, .42]], [[.862, .42], [.88, .36]]],
        bones=[
            bone('body', [.47, .50], [.55, .50]), bone('chest', [.55, .50], [.70, .50], 'body'),
            bone('rump', [.42, .50], [.28, .52], 'body'), bone('head', [.71, .42], [.87, .29], 'chest'),
            bone('cord', [.892, .35], [.89, .46], 'head', reach=.5), bone('glow', [.89, .47], [.89, .67], 'cord', reach=.6),
            *chain('tail', [[.28, .44], [.21, .38], [.15, .31], [.09, .24]], 'rump'),
            *chain('nh', [[.30, .58], [.25, .72], [.22, .86], [.28, .93]], 'rump'),
            *chain('fh', [[.38, .60], [.385, .73], [.40, .86], [.47, .93]], 'rump'),
            *chain('nf', [[.665, .58], [.655, .73], [.635, .87], [.68, .93]], 'chest'),
            *chain('ff', [[.735, .58], [.755, .73], [.785, .87], [.84, .93]], 'chest')])


CATS = {
    'calico-bat': dict(
        origin=[.46, .915], grid=170, soften=24,
        bones=[
            bone('hips', [.40, .87], [.40, .62]), bone('chest', [.42, .60], [.50, .40], 'hips'),
            bone('head', [.50, .35], [.47, .10], 'chest'),
            *ears(([.415, .17], [.40, .08]), ([.525, .11], [.53, .05])),
            *chain('arm', [[.66, .40], [.77, .28], [.83, .19], [.86, .10]], 'chest'),
            bone('leg', [.57, .905], [.53, .62], plant='chest'),
            bone('haunch', [.42, .89], [.31, .80], reach=.8), bone('far', [.645, .885], [.64, .78], reach=.8),
            *chain('tail', [[.24, .845], [.15, .77], [.10, .66], [.13, .555], [.22, .56]], 'hips')],
        lids=[dict(centre=[.547, .1645], radius=[.0235, .0165], tilt=4, fur=[.560, .128]),
              dict(centre=[.601, .147], radius=[.009, .014], tilt=-20, fur=[.592, .125])]),
    'kitten-climb': dict(
        origin=[.5, .45], grid=170,
        bones=[
            bone('hips', [.40, .70], [.44, .52]), bone('chest', [.45, .50], [.52, .32], 'hips'),
            bone('head', [.50, .255], [.47, .08], 'chest'),
            *ears(([.385, .19], [.345, .135]), ([.505, .115], [.505, .05])),
            *chain('arm', [[.67, .265], [.74, .20], [.82, .10]], 'chest'),
            *chain('low', [[.66, .39], [.77, .34], [.87, .28]], 'chest'),
            *chain('leg', [[.56, .57], [.68, .63], [.83, .60]], 'hips'),
            *chain('hind', [[.37, .72], [.31, .80], [.40, .87]], 'hips'),
            *chain('tail', [[.31, .625], [.18, .62], [.07, .56], [.075, .48], [.15, .465]], 'hips')],
        lids=[dict(centre=[.508, .2005], radius=[.031, .0155], tilt=6, fur=[.500, .165]),
              dict(centre=[.585, .1655], radius=[.021, .0175], tilt=-50, fur=[.560, .135])]),
    'black-lounge': dict(
        origin=[.52, .465], grid=180,
        bones=[
            bone('body', [.60, .42], [.38, .40]), bone('ribs', [.52, .40], [.50, .28], 'body'),
            bone('rump', [.66, .42], [.84, .40]), bone('front', [.30, .43], [.10, .43], reach=.8),
            bone('fist', [.17, .38], [.21, .42], reach=.6),
            bone('head', [.29, .29], [.17, .21], 'body'),
            *ears(([.12, .23], [.085, .155]), ([.228, .14], [.223, .055])),
            *chain('arm', [[.335, .47], [.325, .64], [.322, .75], [.32, .82]], 'body'),
            *chain('tail', [[.895, .42], [.90, .53], [.90, .64], [.90, .75], [.90, .85], [.898, .95]], 'rump')],
        lids=[dict(centre=[.1795, .303], radius=[.0185, .0145], tilt=0, fur=[.176, .262]),
              dict(centre=[.2475, .2555], radius=[.0135, .0265], tilt=-22, fur=[.225, .205])]),
    'ginger-peek': dict(
        origin=[.27, .5], grid=150, texture=900,
        bones=[
            bone('body', [.29, .62], [.36, .47]), bone('head', [.34, .44], [.46, .16], 'body'),
            *ears(([.35, .17], [.35, .03]), ([.69, .21], [.80, .08])),
            *chain('paw_a', [[.28, .74], [.45, .75], [.60, .76]], None),
            *chain('paw_b', [[.28, .86], [.42, .895], [.55, .92]], None)],
        lids=[dict(centre=[.4625, .285], radius=[.066, .0285], tilt=-32, fur=[.470, .222]),
              dict(centre=[.683, .341], radius=[.042, .0275], tilt=14, fur=[.665, .285])]),
    'grey-push': dict(
        origin=[.5, .762], grid=180,
        bones=[
            bone('hips', [.30, .64], [.38, .42]), bone('chest', [.45, .40], [.62, .47], 'hips'),
            bone('hind', [.35, .745], [.25, .70], reach=.8), bone('hind_b', [.43, .74], [.40, .69], reach=.8),
            bone('front', [.555, .745], [.49, .52], plant='chest'),
            bone('head', [.68, .48], [.75, .28], 'chest'),
            *ears(([.665, .30], [.655, .225]), ([.808, .255], [.81, .18])),
            *chain('arm', [[.67, .60], [.80, .675], [.90, .72], [.98, .74]], 'chest'),
            *chain('tail', [[.185, .675], [.10, .67], [.035, .56], [.045, .43], [.13, .375]], 'hips')],
        lids=[dict(centre=[.7365, .397], radius=[.0205, .0245], tilt=0, fur=[.738, .350]),
              dict(centre=[.8095, .3715], radius=[.0155, .0245], tilt=0, fur=[.803, .325])]),
    'rat-peek': dict(
        origin=[.49, .80], grid=110, texture=640,
        bones=[
            bone('body', [.49, .80], [.49, .68]), bone('head', [.49, .64], [.49, .32], 'body'),
            *ears(([.345, .35], [.28, .24]), ([.635, .35], [.70, .24])),
            bone('paw_l', [.355, .82], [.355, .76]), bone('paw_r', [.65, .82], [.65, .76])],
        lids=[dict(centre=[.408, .497], radius=[.031, .019], tilt=-34, fur=[.40, .44]),
              dict(centre=[.596, .497], radius=[.031, .019], tilt=34, fur=[.60, .44])]),
    'runner': runner(),
    'runner-fluffy': runner(),
    # Things that do not move.
    'gate': dict(origin=[.493, .865], grid=150, depth=.32, texture=1254, bones=[bone('root', [.5, .9], [.5, .2])]),
    'lantern': dict(origin=[.5, .105], grid=60, depth=1.1, texture=640, bones=[bone('root', [.5, .1], [.5, .9])]),
}
