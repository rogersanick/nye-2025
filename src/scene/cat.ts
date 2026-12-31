import * as THREE from 'three'

/**
 * A painted cat is one see-through sheet, so what is drawn later must be in front: far legs and
 * tail first, then the body, then the near limbs, then the eyelids.
 */
const LAYERS: [RegExp, number][] = [
  [/^(tail|f[hf]\d)/, 0],
  [/^(arm|low|leg|hind|front|n[hf]\d|paw)/, 2],
  [/^(cord|glow|lid)/, 3],
]

function sortFaces(mesh: THREE.SkinnedMesh) {
  const { index, attributes } = mesh.geometry
  if (!index || mesh.geometry.userData.sorted) return
  const layer = mesh.skeleton.bones.map((b) => LAYERS.find(([name]) => name.test(b.name))?.[1] ?? 1)
  const { skinIndex, skinWeight } = attributes
  const at = (v: number) => {
    let best = 0
    for (let i = 1; i < 4; i++)
      if (skinWeight.getComponent(v, i) > skinWeight.getComponent(v, best)) best = i
    return layer[skinIndex.getComponent(v, best)]
  }
  const faces: number[][] = [[], [], [], []]
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i)
    faces[at(a)].push(a, index.getX(i + 1), index.getX(i + 2))
  }
  mesh.geometry.setIndex(faces.flat())
  mesh.geometry.userData.sorted = true
}

/** Dresses a model from scripts/cats in its painting, and finds its bones. */
export function dress(scene: THREE.Object3D, map: THREE.Texture) {
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    alphaTest: 0.03,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  const bones: Record<string, THREE.Bone> = {}
  scene.traverse((o) => {
    if (o instanceof THREE.Bone) bones[o.name] = o
    if (o instanceof THREE.SkinnedMesh) {
      o.material = material
      o.frustumCulled = false
    }
  })
  scene.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) sortFaces(o)
  })
  return { bones, material }
}
