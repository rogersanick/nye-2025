import { Suspense, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, PerformanceMonitor, useTexture } from '@react-three/drei'
import * as THREE from 'three'
import type { CatId } from '../lib/party'
import Lanterns from './Lanterns'
import MoonGate from './MoonGate'
import PaintedCat from './PaintedCat'
import Relief from './Relief'
import { ShaderFireworks, type ShaderFireworksRef } from './ShaderFireworks'
import SkyRunner from './SkyRunner'
import { useSlot } from './slots'
import Tapestry from './Tapestry'

const CAMERA_Z = 12
const BACKDROP_Z = -22

/** The painted mountains. They fill any screen and drift slowly as the page scrolls. */
function Backdrop({ still }: { still: boolean }) {
  const map = useTexture('/art/backdrop.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace
  })
  const mesh = useRef<THREE.Mesh>(null!)
  const { size, camera } = useThree()

  useFrame(({ pointer }, delta) => {
    const h =
      2 *
      (CAMERA_Z - BACKDROP_Z) *
      Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2))
    const w = (h * size.width) / size.height
    const height = Math.max(h * 1.16, (w * 1.05) / 1.5)
    mesh.current.scale.set(height * 1.5, height, 1)

    const max = document.documentElement.scrollHeight - window.innerHeight
    const scrolled = max > 0 ? THREE.MathUtils.clamp(window.scrollY / max, 0, 1) : 0
    const spare = (height - h) / 2
    const y = spare - scrolled * spare * 2
    const x = still ? 0 : -pointer.x * Math.min(0.4, (height * 1.5 - w) / 2)
    mesh.current.position.y = THREE.MathUtils.damp(mesh.current.position.y, y, 4, delta)
    mesh.current.position.x = THREE.MathUtils.damp(mesh.current.position.x, x, 1.5, delta)
  })

  return (
    <mesh ref={mesh} position={[0, 0, BACKDROP_Z]} renderOrder={-1}>
      <planeGeometry />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  )
}

/** On top of the form, the grey cat pats a lantern until it falls off, then finds another. */
function PushingCat({ still }: { still: boolean }) {
  const find = useSlot('form-cat')
  const group = useRef<THREE.Group>(null!)
  const lantern = useRef<THREE.Group>(null!)
  const fall = useRef({ pushed: Infinity, now: 0 })

  useFrame(({ clock }) => {
    const at = find()
    group.current.visible = Boolean(at?.visible)
    const f = fall.current
    f.now = clock.elapsedTime
    if (!at?.visible) return
    const scale = Math.min(at.width / 1.62, at.height / 0.68)
    group.current.scale.setScalar(scale)
    group.current.position.set(at.x + at.width / 2 - 0.86 * scale, at.bottom, 0)

    // Two pats slide it to the edge, then it tips over.
    const t = Math.max(0, f.now - f.pushed)
    const slide =
      Math.min(1, Math.max(0, (t - 0.42) / 0.12)) * 0.035 +
      Math.min(1, Math.max(0, (t - 0.98) / 0.16)) * 0.07
    const drop = Math.max(0, t - 1.16)
    lantern.current.position.set(0.76 + slide + drop * 0.22, 0.225 - 1.9 * drop * drop, 0.02)
    lantern.current.rotation.z = -drop * 4
    const back = THREE.MathUtils.clamp((t - 3.4) / 0.5, 0, 1)
    if (back > 0) {
      lantern.current.position.set(0.76, 0.225 + (1 - back) ** 2 * 0.5, 0.02)
      lantern.current.rotation.z = 0
      if (back === 1) f.pushed = Infinity
    }
  })

  return (
    <group ref={group} visible={false}>
      <PaintedCat
        name="grey-push"
        still={still}
        playEvery={6}
        scale={1}
        onPlay={() => {
          fall.current.pushed = fall.current.now
        }}
      />
      <group ref={lantern}>
        <Relief name="lantern" scale={0.27} />
      </group>
    </group>
  )
}

const FIRE = ['#ffcf6b', '#ff8a4c', '#e8503a', '#5fd3a8', '#6fa8ff', '#fff0cf']

/** A quiet show in the sky, and a loud one when `celebrate` changes. */
function Fireworks({ celebrate }: { celebrate: number }) {
  const ref = useRef<ShaderFireworksRef>(null)
  const wait = useRef(1.5)
  const queue = useRef(0)
  const { camera, size } = useThree()

  useEffect(() => {
    if (celebrate) queue.current = 9
  }, [celebrate])

  useFrame((_, delta) => {
    wait.current -= delta
    if (wait.current > 0 || !ref.current) return
    const loud = queue.current > 0
    if (loud) queue.current--
    wait.current = loud ? 0.22 : 2.6 + Math.random() * 2.4

    const z = -9 - Math.random() * 9
    const h =
      Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) *
      (CAMERA_Z - z)
    const at = new THREE.Vector3(
      (Math.random() * 2 - 1) * h * (size.width / size.height),
      h * (0.15 + Math.random() * 0.75),
      z,
    )
    ref.current.spawn(at, {
      count: Math.round(260 + Math.random() * 320),
      radius: 1.3 + Math.random() * 1.7,
      size: 0.15 + Math.random() * 0.09,
      duration: 3.4 + Math.random() * 2,
      color: new THREE.Color(FIRE[Math.floor(Math.random() * FIRE.length)]),
      texture: Math.random() < 0.5 ? 'soft' : 'spark',
    })
  })

  return <ShaderFireworks ref={ref} />
}

export default function Scene({
  goalIds,
  sent,
  still,
}: {
  goalIds: string[]
  /** The goal just sent from this page, if any. */
  sent: { count: number; cat: CatId } | null
  still: boolean
}) {
  // Slower phones get a softer picture instead of a stuttering one.
  const [sharpness, setSharpness] = useState(1.75)

  return (
    <Canvas
      className="scene-canvas"
      dpr={[1, sharpness]}
      camera={{ position: [0, 0, CAMERA_Z], fov: 30, near: 1, far: 60 }}
      eventSource={document.documentElement}
      eventPrefix="client"
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <PerformanceMonitor onDecline={() => setSharpness(1)} />
      <ambientLight intensity={0.55} color="#bcd7e6" />
      <directionalLight position={[-5, 6, 8]} intensity={1.7} color="#ffe2b8" />
      <directionalLight position={[6, 2, 3]} intensity={0.6} color="#7fc4d8" />
      <Environment resolution={128} frames={1}>
        <color attach="background" args={['#0a2b38']} />
        <Lightformer intensity={3} color="#ffd9a0" position={[-4, 3, 5]} scale={[4, 5, 1]} />
        <Lightformer intensity={1.4} color="#8fd3e0" position={[5, 1, 4]} scale={[2, 6, 1]} />
        <Lightformer intensity={2} color="#ff9a55" position={[0, 2, -5]} scale={[8, 3, 1]} />
      </Environment>

      <Suspense fallback={null}>
        <Backdrop still={still} />
      </Suspense>
      <Suspense fallback={null}>
        <Lanterns ids={goalIds} still={still} />
        {still ? null : <SkyRunner send={sent} />}
      </Suspense>
      {still ? null : <Fireworks celebrate={sent?.count ?? 0} />}
      <Suspense fallback={null}>
        <MoonGate still={still} />
        <PushingCat still={still} />
      </Suspense>
      <Suspense fallback={null}>
        <Tapestry
          slot="tapestry-0"
          image="/art/tapestry-race.webp"
          tilt={0.16}
          cat="climbs"
          still={still}
        />
        <Tapestry
          slot="tapestry-1"
          image="/art/tapestry-gate.webp"
          tilt={-0.16}
          cat="lounges"
          still={still}
        />
        <Tapestry
          slot="tapestry-2"
          image="/art/tapestry-nine.webp"
          tilt={0.16}
          cat="peeks"
          still={still}
        />
      </Suspense>
    </Canvas>
  )
}
