import { useEffect, useMemo, useRef } from 'react'
import { useGLTF, useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CATS, type CatId } from '../lib/party'
import { dress } from './cat'
import Glow from './Glow'

const Z = -11
const SECONDS = 5.5
/** How far one stride of the animation carries a cat, in cat pictures. */
const STRIDE = 1.15

/**
 * Now and then one of the nine cats gallops across the sky with a lantern. When someone sends a
 * goal, the cat they chose runs at once.
 */
export default function SkyRunner({ send }: { send: { count: number; cat: CatId } | null }) {
  const lean = useGLTF('/models/cats/runner.glb')
  const fluffy = useGLTF('/models/cats/runner-fluffy.glb')
  const map = useTexture('/art/nine-stand.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace
    t.flipY = false
    t.repeat.set(1 / 3, 1 / 3)
  })
  const { camera, size } = useThree()
  const group = useRef<THREE.Group>(null!)
  const glow = useRef<THREE.Mesh>(null!)
  const run = useRef({ start: -100, next: 5, low: 0, high: 0, runner: 0 })
  const wanted = useRef<number | null>(null)

  const runners = useMemo(
    () =>
      [lean, fluffy].map(({ scene, animations }) => {
        const { bones } = dress(scene, map)
        const mixer = new THREE.AnimationMixer(scene)
        mixer.clipAction(animations[0]).play()
        return { scene, bones, mixer, seconds: animations[0].duration }
      }),
    [lean, fluffy, map],
  )

  useEffect(() => {
    if (send) wanted.current = CATS.findIndex((c) => c.id === send.cat)
  }, [send])

  useFrame(({ clock }, frame) => {
    const t = clock.elapsedTime
    const r = run.current
    if (wanted.current !== null || t > r.next) {
      const cell = wanted.current ?? Math.floor(Math.random() * 9)
      map.offset.set((cell % 3) / 3, Math.floor(cell / 3) / 3)
      r.runner = cell === 4 ? 1 : 0
      runners.forEach((one, i) => (one.scene.visible = i === r.runner))
      r.low = wanted.current === null ? 0.3 + Math.random() * 0.25 : -0.1
      r.high = r.low + 0.25 + Math.random() * 0.2
      r.start = t
      r.next = t + SECONDS + 8 + Math.random() * 8
      wanted.current = null
    }
    const k = (t - r.start) / SECONDS
    group.current.visible = k < 1
    if (k >= 1) return

    const h =
      Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) *
      (camera.position.z - Z)
    const w = h * (size.width / size.height)
    const scale = Math.min(2.7, w * 0.8)
    group.current.scale.setScalar(scale)
    group.current.position.set(
      THREE.MathUtils.lerp(-w - scale, w + scale, k),
      h * THREE.MathUtils.lerp(r.low, r.high, Math.sin((k * Math.PI) / 2)),
      Z,
    )
    group.current.rotation.z = 0.12 * Math.cos((k * Math.PI) / 2)

    // The legs keep pace with the ground they cover.
    const { mixer, seconds, bones } = runners[r.runner]
    const speed = (2 * (w + scale)) / SECONDS / scale
    mixer.timeScale = THREE.MathUtils.clamp((speed * seconds) / STRIDE, 0.8, 1.25)
    mixer.update(Math.min(frame, 0.05))
    bones.glow.updateWorldMatrix(true, false)
    group.current.worldToLocal(bones.glow.localToWorld(glow.current.position.set(0, 0.1, 0)))
    glow.current.position.z = -0.02
  })

  return (
    <group ref={group} visible={false}>
      <Glow ref={glow} scale={0.34} />
      {runners.map((r, i) => (
        <primitive key={i} object={r.scene} />
      ))}
    </group>
  )
}
