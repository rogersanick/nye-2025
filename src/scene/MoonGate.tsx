import { useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import PaintedCat from './PaintedCat'
import Relief from './Relief'
import { useSlot } from './slots'
import SwingingLantern, { type LanternHandle } from './SwingingLantern'

/** Where the lantern hangs, how far below that its middle is, and how close counts as a touch. */
const LANTERN = { x: 0.2, y: 0.64, drop: 0.14, reach: 0.085 }

/**
 * The gate between the years, with the new year's dawn behind it and the thirteenth cat hitting a
 * lantern. The painting is one unit high, and y = 0 is the ledge she sits on.
 */
export default function MoonGate({ still }: { still: boolean }) {
  const find = useSlot('gate')
  const group = useRef<THREE.Group>(null!)
  const lantern = useRef<LanternHandle>(null)
  const paw = useRef({ at: new THREE.Vector3(), before: new THREE.Vector3(), touching: false })
  const dawn = useTexture('/art/dawn.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace
    t.repeat.set(0.84, 0.84)
    t.offset.set(0.08, 0.1)
  })

  useFrame(({ pointer }, delta) => {
    const at = find()
    group.current.visible = Boolean(at?.visible)
    if (!at?.visible) return
    const scale = Math.min(at.height, at.width * 1.04)
    group.current.scale.setScalar(scale)
    group.current.position.set(at.x, at.top - (at.height - scale) / 2 - 0.865 * scale, 0)
    if (still) return

    // Looking through the gate: the far side moves less than the stones.
    const damp = THREE.MathUtils.damp
    group.current.rotation.y = damp(group.current.rotation.y, pointer.x * 0.13, 2.5, delta)
    group.current.rotation.x = damp(group.current.rotation.x, -pointer.y * 0.05, 2.5, delta)
    dawn.offset.x = damp(dawn.offset.x, 0.08 + pointer.x * 0.05, 2.5, delta)
    dawn.offset.y = 0.1 + Math.min(0.06, window.scrollY * 0.00008)
  })

  /** The lantern swings when the paw really touches it, as hard as the paw was moving. */
  const onPaw = (tip: THREE.Vector3, delta: number) => {
    const p = paw.current
    group.current.worldToLocal(p.at.copy(tip))
    const speed = (p.at.x - p.before.x) / Math.max(delta, 0.001)
    p.before.copy(p.at)
    const angle = lantern.current?.angle() ?? 0
    const touching =
      Math.hypot(
        p.at.x - (LANTERN.x + LANTERN.drop * Math.sin(angle)),
        p.at.y - (LANTERN.y - LANTERN.drop * Math.cos(angle)),
      ) < LANTERN.reach
    if (touching && !p.touching && speed > 0.12) lantern.current?.hit(Math.min(3.4, speed * 5))
    p.touching = touching
  }

  return (
    <group ref={group} visible={false}>
      <mesh position={[0, 0.335, -0.12]}>
        <circleGeometry args={[0.325, 72]} />
        <meshBasicMaterial map={dawn} toneMapped={false} />
      </mesh>
      <Relief name="gate" />
      <SwingingLantern
        handle={lantern}
        cord={0.16}
        still={still}
        position={[LANTERN.x, LANTERN.y, 0.07]}
        scale={0.25}
      />
      <PaintedCat
        name="calico-bat"
        still={still}
        playEvery={5}
        position={[-0.045, -0.004, 0.09]}
        scale={0.56}
        onPaw={onPaw}
      />
    </group>
  )
}
