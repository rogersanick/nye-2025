import { useImperativeHandle, useRef, type Ref } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import Relief from './Relief'

export type LanternHandle = { hit: (force: number) => void }

/** A paper lantern on a red cord. It swings like a pendulum when a cat hits it. */
export default function SwingingLantern({
  handle,
  cord,
  still,
  ...group
}: { handle: Ref<LanternHandle>; cord: number; still: boolean } & Omit<
  ThreeElements['group'],
  'ref'
>) {
  const pivot = useRef<THREE.Group>(null!)
  const motion = useRef({ angle: 0.05, speed: 0 })
  useImperativeHandle(handle, () => ({ hit: (force) => void (motion.current.speed += force) }), [])

  useFrame((_, delta) => {
    if (still) return
    const m = motion.current
    const dt = Math.min(delta, 0.04)
    m.speed += (-16 * Math.sin(m.angle) - 0.75 * m.speed) * dt
    m.angle = THREE.MathUtils.clamp(m.angle + m.speed * dt, -1.1, 1.1)
    pivot.current.rotation.z = m.angle
    pivot.current.rotation.y = Math.sin(m.angle * 1.7) * 0.5
  })

  return (
    <group {...group}>
      <group ref={pivot}>
        <mesh position={[0, -cord / 2, 0]}>
          <cylinderGeometry args={[0.009, 0.009, cord, 6]} />
          <meshBasicMaterial color="#8f2418" />
        </mesh>
        <mesh position={[0, -cord - 0.33, -0.05]}>
          <planeGeometry args={[2.2, 2.2]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            vertexShader="varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
            fragmentShader="varying vec2 vUv; void main() { float d = max(0.0, 1.0 - length(vUv - 0.5) * 2.0); gl_FragColor = vec4(vec3(1.0, 0.45, 0.12) * d * d * d * 0.55, 1.0); }"
          />
        </mesh>
        <Relief name="lantern" position={[0, -cord, 0]} />
      </group>
    </group>
  )
}
