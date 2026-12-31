import { useEffect, useMemo, useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const MAX = 300

function hash(text: string, salt: number) {
  let h = 2166136261 ^ salt
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

type Lantern = { x: number; z: number; y0: number; speed: number; phase: number; size: number }

/** One lantern in the sky for every goal. A new goal's lantern starts at the bottom and rises. */
export default function Lanterns({ ids, still }: { ids: string[]; still: boolean }) {
  const bodies = useRef<THREE.InstancedMesh>(null!)
  const glows = useRef<THREE.InstancedMesh>(null!)
  const lanterns = useRef(new Map<string, Lantern>())
  const loaded = useRef(false)
  const now = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  const map = useTexture('/art/cats/lantern.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace
  })

  const glow = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vUv; void main() { float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.42, 0.12) * pow(max(0.0, 1.0 - d), 2.6) * 0.42, 1.0); }`,
      }),
    [],
  )

  useEffect(() => {
    for (const id of ids) {
      if (lanterns.current.has(id)) continue
      // Even steps, because random places leave bunches and gaps.
      const n = lanterns.current.size + 1
      const spread = (step: number) => (n * step) % 1
      const z = -4 - hash(id, 3) * 14
      const speed = 0.1 + hash(id, 4) * 0.12
      lanterns.current.set(id, {
        x: loaded.current ? (hash(id, 1) - 0.5) * 0.5 : spread(0.618034) * 1.9 - 0.95,
        z,
        y0: loaded.current ? -now.current * speed : spread(0.754878) * 24,
        speed,
        phase: hash(id, 5) * 6.28,
        size: 0.42 + hash(id, 6) * 0.3,
      })
    }
    if (ids.length) loaded.current = true
  }, [ids])

  useFrame(({ clock, camera, size }) => {
    const t = still ? 0 : clock.elapsedTime
    now.current = t
    const half = Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))
    let i = 0
    for (const l of lanterns.current.values()) {
      if (i >= MAX) break
      const h = half * (camera.position.z - l.z)
      const span = 2 * h + 2
      const y = ((((l.y0 + t * l.speed) % span) + span) % span) - h - 1
      dummy.position.set(
        l.x * h * (size.width / size.height) + Math.sin(t * 0.3 + l.phase) * 0.35,
        y,
        l.z,
      )
      dummy.rotation.set(0, 0, Math.sin(t * 0.6 + l.phase) * 0.09)
      dummy.scale.setScalar(l.size * 1.7)
      dummy.updateMatrix()
      bodies.current.setMatrixAt(i, dummy.matrix)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(l.size * 4.2)
      dummy.updateMatrix()
      glows.current.setMatrixAt(i, dummy.matrix)
      i++
    }
    for (const mesh of [bodies.current, glows.current]) {
      mesh.count = i
      mesh.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      <instancedMesh ref={glows} args={[undefined, glow, MAX]} frustumCulled={false}>
        <planeGeometry />
      </instancedMesh>
      <instancedMesh ref={bodies} args={[undefined, undefined, MAX]} frustumCulled={false}>
        <planeGeometry args={[2 / 3, 1]} />
        <meshBasicMaterial map={map} transparent alphaTest={0.3} toneMapped={false} />
      </instancedMesh>
    </>
  )
}
