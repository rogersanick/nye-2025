"""Step 2 of 2, run inside Blender: gives each shell its skeleton (cats.py), eyelids and
movement (motion.py), then writes public/models/cats/<name>.glb. Run through build.sh.
"""
import bpy, math, sys
import numpy as np
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/cats'))
from cats import CATS
from motion import CLIPS, FPS, solve

names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def build(name, cfg):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = FPS
    d = np.load(ROOT / f'art/build/{name}.npz')
    W, H = float(d['W']), float(d['H'])
    unit = 1 / H
    ox, oy = cfg['origin'][0] * W, cfg['origin'][1] * H
    # Painting to Blender: x right, z up, and y pointing away from the viewer.
    place = lambda x, y, z=0.0: Vector(((x - ox) * unit, -z * unit, (oy - y) * unit))

    verts = [place(x, y, z) for x, y, z in zip(d['px'], d['py'], d['z'])]
    uvs = [(x / W, 1 - y / H) for x, y in zip(d['px'], d['py'])]
    faces = [tuple(int(i) for i in f) for f in d['faces']]
    bones = list(cfg['bones'])
    weights = [{bones[j]['name']: float(v) for j, v in enumerate(row) if v > .003} for row in d['weights']]

    for i, lid in enumerate(cfg.get('lids', [])):
        bone = 'lid_' + 'lr'[i]
        cx, cy = lid['centre'][0] * W, lid['centre'][1] * H
        rx, ry = lid['radius'][0] * W, lid['radius'][1] * H
        fx, fy = (lid['fur'][0] - lid['centre'][0]) * W, (lid['fur'][1] - lid['centre'][1]) * H
        c, s = math.cos(math.radians(lid['tilt'])), -math.sin(math.radians(lid['tilt']))
        near = np.hypot(d['px'] - cx, d['py'] - cy) < max(rx, ry) * 1.5
        z = float(d['z'][near].max()) + .004 * H
        start = len(verts)
        rings, spokes = 5, 24
        for r in range(rings + 1):
            for k in range(spokes):
                t = 2 * math.pi * k / spokes
                x, y = rx * r / rings * math.cos(t), ry * r / rings * math.sin(t)
                x, y = c * x - s * y, s * x + c * y
                verts.append(place(cx + x, cy + y, z))
                # Squash the fur sample, so the lid never copies the eye itself.
                uvs.append(((cx + fx + x * .8) / W, 1 - (cy + fy + y * .35) / H))
                weights.append({bone: 1.0})
        for r in range(rings):
            for k in range(spokes):
                a, b = start + r * spokes + k, start + r * spokes + (k + 1) % spokes
                faces += [(a, a + spokes, b + spokes), (a, b + spokes, b)]
        top = (cx - s * -ry * -1, cy - c * ry)
        bones.append({'name': bone, 'parent': 'head',
                      'from': [top[0] / W, top[1] / H], 'to': [(2 * cx - top[0]) / W, (2 * cy - top[1]) / H], 'z': z})

    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    layer = mesh.uv_layers.new()
    for loop in mesh.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]
    for p in mesh.polygons:
        p.use_smooth = True
    body = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(body)

    clips = CLIPS[name]() if name in CLIPS else {}
    if clips:
        if any(hasattr(c, 'root') for c in clips.values()):
            # A bone that carries the whole cat, for clips that travel.
            bones = [{'name': 'root', 'from': [.5, .5], 'to': [.5, .4]}] + [
                b if b.get('parent') else {**b, 'parent': 'root'} for b in bones]
        armature = bpy.data.armatures.new('skeleton')
        rig = bpy.data.objects.new('rig', armature)
        scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        made = {}
        for b in bones:
            e = made[b['name']] = armature.edit_bones.new(b['name'])
            z = b.get('z', 0)
            e.head, e.tail = place(b['from'][0] * W, b['from'][1] * H, z), place(b['to'][0] * W, b['to'][1] * H, z)
            e.parent = made.get(b.get('parent'))
        bpy.ops.object.mode_set(mode='OBJECT')

        groups = {b['name']: body.vertex_groups.new(name=b['name']) for b in bones}
        for i, row in enumerate(weights):
            for bone, w in row.items():
                groups[bone].add([i], w, 'REPLACE')
        body.parent = rig
        body.modifiers.new('rig', 'ARMATURE').object = rig

        rig.animation_data_create()
        rest = {p.name: p.bone.matrix_local.to_3x3() for p in rig.pose.bones}
        for clip_name, clip in clips.items():
            action = bpy.data.actions.new(clip_name)
            action.use_fake_user = True
            rig.animation_data.action = action
            poses = solve(cfg, clip, W / H)
            if hasattr(clip, 'root'):
                poses['root'] = {'dy': -clip.root, 'dx': getattr(clip, 'across', 0.)}
            count = len(clip.t)
            for pose in rig.pose.bones:
                if pose.name.startswith('lid_'):
                    continue
                pose.rotation_mode = 'QUATERNION'
                own = poses.get(pose.name, {})
                get = lambda k: np.broadcast_to(own.get(k, 0.), count)
                r, back = rest[pose.name], rest[pose.name].inverted()
                turns, last = np.empty((count, 4)), None
                for i, (turn, nod, yaw) in enumerate(zip(get('turn'), get('nod'), get('yaw'))):
                    spin = (Matrix.Rotation(math.radians(-turn), 3, 'Y') @ Matrix.Rotation(math.radians(yaw), 3, 'Z')
                            @ Matrix.Rotation(math.radians(nod), 3, 'X'))
                    q = (back @ spin @ r).to_quaternion()
                    if last is not None:
                        q.make_compatible(last)
                    turns[i], last = q, q
                moves = np.array([get('dx'), -get('dz'), -get('dy')]).T @ np.array(back).T
                sizes = np.ones((count, 3))
                sizes[:, 1] += get('stretch')
                for path, values in (('rotation_quaternion', turns), ('location', moves), ('scale', sizes)):
                    for i in range(values.shape[1]):
                        curve = action.fcurves.new(f'pose.bones["{pose.name}"].{path}', index=i)
                        curve.keyframe_points.add(count)
                        curve.keyframe_points.foreach_set('co', np.stack([np.arange(count), values[:, i]], 1).ravel())
                        curve.keyframe_points.foreach_set('interpolation', [1] * count)   # straight lines
                        curve.update()
            for pose in rig.pose.bones:
                pose.matrix_basis.identity()

    out = ROOT / 'public/models/cats'
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(out / f'{name}.glb'), export_format='GLB', export_yup=True,
                              export_animation_mode='ACTIONS', export_materials='NONE', export_normals=False,
                              export_force_sampling=True, export_optimize_animation_size=True)
    print('RIGGED', name, len(verts), 'points,', list(clips))


for name in names or CATS:
    build(name, CATS[name])
