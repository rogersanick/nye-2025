import { useEffect, useMemo, useRef } from 'react'
import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'

export type CatName = 'calico-bat' | 'kitten-climb' | 'black-lounge' | 'ginger-peek' | 'grey-push'

/** How far each cat's head can follow the pointer, in radians. */
const LOOK = { side: 0.3, up: 0.16 }

/**
 * A cat cut from a painting, given volume and a skeleton in Blender (scripts/cats). It idles,
 * blinks, watches the pointer, and does its trick when `playEvery` seconds pass or it is tapped.
 */
export default function PaintedCat({
  name,
  still,
  playEvery = 6,
  onPlay,
  ...group
}: {
  name: CatName
  still: boolean
  playEvery?: number
  /** Called when a trick starts. */
  onPlay?: () => void
} & ThreeElements['group']) {
  const { scene, animations } = useGLTF(`/models/cats/${name}.glb`)
  const map = useTexture(`/art/cats/${name}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace
    t.flipY = false
    t.anisotropy = 4
  })

  const cat = useMemo(() => {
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
      if (o instanceof THREE.Mesh) {
        o.material = material
        o.frustumCulled = false
      }
    })
    const mixer = new THREE.AnimationMixer(scene)
    const clip = (n: string) => mixer.clipAction(animations.find((a) => a.name === n)!)
    const idle = clip('idle')
    const play = clip('play')
    play.setLoop(THREE.LoopOnce, 1)
    return { bones, mixer, idle, play, lids: [bones.lid_l, bones.lid_r].filter(Boolean) }
  }, [scene, animations, map])

  const state = useRef({ next: 1.5, blink: 2, side: 0, up: 0 })
  const work = useMemo(
    () => ({
      at: new THREE.Vector3(),
      turn: new THREE.Quaternion(),
      parent: new THREE.Quaternion(),
      e: new THREE.Euler(),
    }),
    [],
  )

  useEffect(() => {
    cat.idle.play()
    return () => void cat.mixer.stopAllAction()
  }, [cat])

  const trick = () => {
    if (still || cat.play.isRunning()) return
    cat.play.reset().fadeIn(0.18).play()
    cat.idle.crossFadeTo(cat.play, 0.18, false)
    onPlay?.()
  }

  useFrame(({ clock, pointer, camera }, delta) => {
    const t = clock.elapsedTime
    const s = state.current
    if (!still) {
      if (t > s.next) {
        if (s.next > 1.6) trick()
        s.next = t + playEvery * (0.75 + Math.random() * 0.5)
      }
      const { play, idle } = cat
      if (play.isRunning() && play.time > play.getClip().duration - 0.3 && !idle.isRunning())
        idle.play()
      if (play.isRunning() && play.time > play.getClip().duration - 0.3) idle.enabled = true
      if (!play.isRunning() && idle.getEffectiveWeight() < 1)
        idle.reset().setEffectiveWeight(1).play()
      cat.mixer.update(Math.min(delta, 0.05))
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

    // Eyelids rest closed in the model, so "open" is squashed flat.
    if (t > s.blink + 0.16) s.blink = t + 2 + Math.random() * 4
    const shut = !still && t > s.blink
    for (const lid of cat.lids)
      lid.scale.y = THREE.MathUtils.damp(lid.scale.y, shut ? 1 : 0.001, 40, delta)
  })

  return (
    <group {...group}>
      <primitive object={scene} onPointerDown={trick} />
    </group>
  )
}
