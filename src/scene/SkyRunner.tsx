import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { MOVES, type Move } from '../lib/moves'
import { CATS, type CatId } from '../lib/party'
import Glow from './Glow'
import Relief from './Relief'
import { loadSheet, showFrame } from './sprite'

const Z = -11
/** How far one stride carries a cat, in pictures. */
const STRIDE = 1.5
/** Pictures a second. A real cat is faster still, but then you would miss it. */
const SPEED = 3.3

/**
 * Now and then one of the nine cats gallops across the sky with a lantern in its mouth. When
 * someone sends a goal, the cat they chose runs at once. The nine poses of the stride are painted
 * over Eadweard Muybridge's photographs of a galloping cat from 1887.
 */
export default function SkyRunner({ send }: { send: { count: number; cat: CatId } | null }) {
  const { camera, size } = useThree()
  const group = useRef<THREE.Group>(null!)
  const cat = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>(null!)
  const lantern = useRef<THREE.Group>(null!)
  const run = useRef({
    /** Seconds since the start, or null when no cat is out. */
    t: null as number | null,
    wait: 4,
    back: false,
    low: 0,
    high: 0,
    move: null as Move | null,
    angle: 0,
    turning: 0,
    lift: 0,
  })

  const start = useRef((id: CatId, hurry: boolean) => {
    const name = `run-${id}` as const
    loadSheet(name).then(
      (map) => {
        const r = run.current
        if (!cat.current || (r.t !== null && !hurry)) return
        r.t = 0
        r.move = MOVES[name]
        r.back = !hurry && Math.random() < 0.4
        r.low = hurry ? 0.1 : 0.45 + Math.random() * 0.2
        r.high = r.low + 0.2 + Math.random() * 0.2
        r.wait = 7 + Math.random() * 8
        cat.current.material.map = map
        cat.current.material.needsUpdate = true
      },
      () => undefined,
    )
  })

  useEffect(() => {
    if (send) start.current(send.cat, true)
  }, [send])

  useFrame((_, frame) => {
    const delta = Math.min(frame, 0.05)
    const r = run.current
    group.current.visible = r.t !== null
    if (r.t === null || !r.move) {
      r.wait -= delta
      if (r.wait < 0) {
        r.wait = 10
        start.current(CATS[Math.floor(Math.random() * CATS.length)].id, false)
      }
      return
    }
    r.t += delta

    const h =
      Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) *
      (camera.position.z - Z)
    const w = h * (size.width / size.height)
    const scale = Math.min(3.3, w * 0.95)
    const far = (2 * (w + scale)) / scale
    const seconds = Math.max(2, far / SPEED)
    const k = r.t / seconds
    if (k >= 1) {
      r.t = null
      return
    }
    const way = r.back ? -1 : 1
    group.current.scale.set(way * scale, scale, scale)
    group.current.position.set(
      way * THREE.MathUtils.lerp(-w - scale, w + scale, k),
      h * THREE.MathUtils.lerp(r.low, r.high, Math.sin((k * Math.PI) / 2)),
      Z,
    )
    group.current.rotation.z = way * 0.12 * Math.cos((k * Math.PI) / 2)

    const { move } = r
    const at = ((k * far) / STRIDE) * move.frames
    const f = Math.floor(at) % move.frames
    showFrame(cat.current.material.map!, move, f)
    const tall = move.height / move.width
    cat.current.scale.set(1, tall, 1)

    // The lantern hangs from the mouth. The wind pulls it back and every bound shakes it.
    const next = (f + 1) % move.frames
    const part = at % 1
    const mouth = (axis: number) =>
      THREE.MathUtils.lerp(move.mouths![f][axis], move.mouths![next][axis], part)
    const y = (0.5 - mouth(1)) * tall
    const fall = (y - r.lift) / delta
    r.lift = y
    r.turning += ((-0.55 - r.angle) * 90 - r.turning * 7 + fall * 14) * delta
    r.angle += r.turning * delta
    lantern.current.position.set(mouth(0) - 0.5 - 0.012, y, 0.01)
    lantern.current.rotation.z = r.angle
  })

  return (
    <group ref={group} visible={false}>
      <mesh ref={cat}>
        <planeGeometry />
        <meshBasicMaterial transparent toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <group ref={lantern}>
        <Glow position={[0, -0.17, -0.02]} scale={0.3} />
        <Relief name="lantern" scale={0.27} />
      </group>
    </group>
  )
}
