"""Step 2 of 2, run inside Blender: gives each shell a skeleton, eyelids and animations, then
writes public/models/cats/<name>.glb. Run through scripts/cats/build.sh.

rigs.json, per cat:
  bones  name, from, to, parent, reach. Fractions of the painting from the top left.
  lids   bone names lid_l and lid_r are added here from: centre, radius, tilt, fur (where to
         copy fur from). They rest closed. The page opens them and makes the cat blink.
  clips  (none for things that do not move)
         name -> per bone, keys of [time, turn, nod?, yaw?] in degrees.
         turn: in the picture plane, anticlockwise. nod and yaw: in depth.
"""
import bpy, json, math, sys
import numpy as np
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
RIGS = json.loads((ROOT / 'scripts/cats/rigs.json').read_text())
FPS = 30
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

    if cfg['clips']:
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
        for clip, spec in cfg['clips'].items():
            action = bpy.data.actions.new(clip)
            action.use_fake_user = True
            rig.animation_data.action = action
            for bone, keys in spec['keys'].items():
                pose = rig.pose.bones[bone]
                pose.rotation_mode = 'QUATERNION'
                rest = pose.bone.matrix_local.to_3x3()
                for t, turn, *depth in keys:
                    nod, yaw = (list(depth) + [0, 0])[:2]
                    spin = (Matrix.Rotation(math.radians(-turn), 3, 'Y') @ Matrix.Rotation(math.radians(yaw), 3, 'Z')
                            @ Matrix.Rotation(math.radians(nod), 3, 'X'))
                    pose.rotation_quaternion = (rest.inverted() @ spin @ rest).to_quaternion()
                    pose.keyframe_insert('rotation_quaternion', frame=round(t * FPS))
            # Bones that a clip leaves alone still need a key, or they keep the last clip's pose.
            for pose in rig.pose.bones:
                if pose.name not in spec['keys'] and not pose.name.startswith('lid_'):
                    pose.rotation_mode = 'QUATERNION'
                    pose.rotation_quaternion = (1, 0, 0, 0)
                    pose.keyframe_insert('rotation_quaternion', frame=0)
            for pose in rig.pose.bones:
                pose.rotation_quaternion = (1, 0, 0, 0)

    out = ROOT / 'public/models/cats'
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(out / f'{name}.glb'), export_format='GLB', export_yup=True,
                              export_animation_mode='ACTIONS', export_materials='NONE', export_normals=False,
                              export_force_sampling=True, export_optimize_animation_size=True)
    print('RIGGED', name, len(verts), 'points,', list(cfg['clips']))


for name in names or RIGS:
    build(name, RIGS[name])
