import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { dress } from './cat'

export type CatName =
  | 'calico-bat'
  | 'kitten-climb'
  | 'black-lounge'
  | 'ginger-peek'
  | 'grey-push'
  | 'rat-peek'

/** How far each cat's head can follow the pointer, in radians. */
const LOOK = { side: 0.26, up: 0.14 }
const FADE_IN = 0.35
const FADE_OUT = 0.7

/**
 * A cat cut from a painting, given volume and a skeleton in Blender (scripts/cats). It idles,
 * blinks and watches the pointer. If it has tricks, it does one when `playEvery` seconds pass or
 * when it is tapped. If not, a tap makes it hurry.
 */
export default function PaintedCat({
  name,
  still,
  playEvery = 6,
  time,
  onPaw,
  ...group
}: {
  name: CatName
  still: boolean
  playEvery?: number
  /** Cats that share this keep the same time. `lead` sets it, the others follow. */
  time?: { ref: RefObject<number>; lead?: boolean }
  /** Told where the end of the reaching paw is, in the world, on every frame. */
  onPaw?: (tip: THREE.Vector3, delta: number) => void
} & ThreeElements['group']) {
  const { scene: original, animations } = useGLTF(`/models/cats/${name}.glb`)
  const map = useTexture(`/art/cats/${name}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace
    t.flipY = false
    t.anisotropy = 4
  })

  const cat = useMemo(() => {
    const scene = clone(original)
    const { bones } = dress(scene, map)
    const mixer = new THREE.AnimationMixer(scene)
    const actions = animations.map((a) => {
      // The page moves the eyelids itself.
      const clip = a.clone()
      clip.tracks = clip.tracks.filter((t) => !t.name.startsWith('lid_'))
      return mixer.clipAction(clip)
    })
    const idle = actions.find((a) => a.getClip().name === 'idle')!
    // "play" first, then the quieter tricks.
    const tricks = actions
      .filter((a) => a !== idle)
      .sort((a, b) => a.getClip().name.localeCompare(b.getClip().name))
    for (const t of tricks) {
      t.setLoop(THREE.LoopOnce, 1)
      t.clampWhenFinished = true
    }
    return { scene, bones, mixer, idle, tricks, lids: [bones.lid_l, bones.lid_r].filter(Boolean) }
  }, [original, animations, map])

  const state = useRef({
    next: 2,
    turn: 0,
    trick: null as THREE.AnimationAction | null,
    weight: 0,
    hurry: 0,
    blink: 2,
    shut: 0.12,
    lid: 0,
    side: 0,
    up: 0,
  })
  const work = useMemo(
    () => ({
      at: new THREE.Vector3(),
      tip: new THREE.Vector3(),
      turn: new THREE.Quaternion(),
      parent: new THREE.Quaternion(),
      e: new THREE.Euler(),
    }),
    [],
  )

  useEffect(() => {
    cat.idle.play()
    cat.mixer.update(0)
    return () => void cat.mixer.stopAllAction()
  }, [cat])

  const start = (index: number) => {
    const s = state.current
    if (still) return
    if (!cat.tricks.length) s.hurry = 1.6
    else if (!s.trick) {
      s.trick = cat.tricks[index % cat.tricks.length]
      s.trick.reset().setEffectiveWeight(0).play()
    }
  }

  useFrame(({ clock, pointer, camera }, frame) => {
    let seen: THREE.Object3D | null = cat.scene
    while (seen?.visible && seen.parent) seen = seen.parent
    if (!seen?.visible) return

    const t = clock.elapsedTime
    const delta = Math.min(frame, 0.05)
    const s = state.current
    if (!still) {
      if (t > s.next && !s.trick) {
        // Mostly the lively trick, sometimes a quiet one.
        if (cat.tricks.length) start(s.turn++ % 3 === 2 ? 1 : 0)
        s.next = t + playEvery * (0.8 + Math.random() * 0.5)
      }
      if (s.trick) {
        const left = s.trick.getClip().duration - s.trick.time
        s.weight = THREE.MathUtils.clamp(
          Math.min(s.weight + delta / FADE_IN, left / FADE_OUT),
          0,
          1,
        )
        const w = THREE.MathUtils.smootherstep(s.weight, 0, 1)
        s.trick.setEffectiveWeight(w)
        cat.idle.setEffectiveWeight(1 - w)
        if (left <= 0.001) {
          s.trick.stop()
          s.trick = null
          s.weight = 0
          s.next = t + playEvery * (0.8 + Math.random() * 0.5)
        }
      }
      s.hurry = Math.max(0, s.hurry - delta)
      cat.mixer.timeScale = THREE.MathUtils.damp(
        cat.mixer.timeScale,
        s.hurry > 0 ? 1.9 : 1,
        6,
        delta,
      )
      if (time && !time.lead) cat.idle.time = time.ref.current
      cat.mixer.update(time && !time.lead ? 0 : delta)
      if (time?.lead) time.ref.current = cat.idle.time
    }

    // Turn the head a little towards the pointer, on top of the animation.
    const head = cat.bones.head
    if (head && !still) {
      head.getWorldPosition(work.at).project(camera)
      const away = pointer.x === 0 && pointer.y === 0
      const x = away ? 0 : THREE.MathUtils.clamp(pointer.x - work.at.x, -1, 1)
      const y = away ? 0 : THREE.MathUtils.clamp(pointer.y - work.at.y, -1, 1)
      s.side = THREE.MathUtils.damp(s.side, x * LOOK.side, 4, delta)
      s.up = THREE.MathUtils.damp(s.up, -y * LOOK.up, 4, delta)
      head.parent!.getWorldQuaternion(work.parent)
      work.turn.setFromEuler(work.e.set(s.up, s.side, 0))
      head.quaternion
        .premultiply(work.parent)
        .premultiply(work.turn)
        .premultiply(work.parent.invert())
    }

    if (onPaw && cat.bones.arm3) {
      cat.bones.arm3.updateWorldMatrix(true, false)
      onPaw(cat.bones.arm3.localToWorld(work.tip.set(0, 0.105, 0)), delta)
    }

    // Eyelids rest closed in the model, so "open" is squashed flat. Now and then a slow blink.
    if (t > s.blink + s.shut) {
      const slow = Math.random() < 0.3
      s.blink = t + 1.6 + Math.random() * 4
      s.shut = slow ? 0.75 : 0.11
    }
    const shut = !still && t > s.blink
    s.lid = THREE.MathUtils.damp(s.lid, shut ? 1 : 0, s.shut > 0.5 ? 9 : 34, delta)
    for (const lid of cat.lids) lid.scale.y = Math.max(0.001, s.lid)
  })

  return (
    <group {...group}>
      <primitive object={cat.scene} onPointerDown={() => start(0)} />
    </group>
  )
}
