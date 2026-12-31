import { useMemo, useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import PaintedCat from './PaintedCat'
import { useSlot } from './slots'

// Cloth size in its own units: a 2:3 painting inside a woven border.
const W = 2.3
const H = 3.4
const BORDER = 0.15

/** The same sway in the shader and here, so the bottom roller stays on the cloth. */
const sway = (y: number, t: number) => {
  const hang = -y / H
  return hang * (0.1 * Math.sin(t * 0.8 + hang * 2.4) + 0.045 * Math.sin(t * 1.7 + hang * 5))
}

const vertexShader = /* glsl */ `
  uniform float uTime, uOpen;
  varying vec2 vUv;
  varying vec3 vPos;
  void main() {
    vUv = uv;
    vec3 p = position;
    float hang = -p.y / ${H.toFixed(2)};
    p.z += hang * (0.10 * sin(uTime * 0.8 + hang * 2.4) + 0.045 * sin(uTime * 1.7 + hang * 5.0));
    p.z += 0.035 * hang * sin(p.x * 3.2 + uTime * 0.9);
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    vPos = view.xyz;
    gl_Position = projectionMatrix * view;
  }`

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uOpen;
  varying vec2 vUv;
  varying vec3 vPos;

  // Overlapping circles, an old brocade pattern.
  float coins(vec2 p) {
    vec2 a = abs(fract(p) - 0.5);
    float d1 = abs(length(a) - 0.5);
    float d2 = abs(length(a - 0.5) - 0.5);
    return min(d1, d2);
  }

  void main() {
    vec2 size = vec2(${W.toFixed(2)}, ${H.toFixed(2)});
    vec2 p = vUv * size;
    if (size.y - p.y > uOpen * size.y) discard;

    float b = ${BORDER.toFixed(2)};
    vec2 edge = min(p, size - p);
    float inside = min(edge.x, edge.y);
    vec3 painting = texture2D(uMap, (p - b) / (size - 2.0 * b)).rgb;

    vec3 silk = vec3(0.012, 0.055, 0.115);
    vec3 gold = vec3(0.62, 0.36, 0.09);
    float pattern = coins(p / 0.15);
    float aa = fwidth(p.x / 0.15) + 0.02;
    vec3 brocade = mix(gold * 0.75, silk, smoothstep(0.03, 0.03 + aa, pattern));

    vec3 col = inside > b ? painting : brocade;
    float line = min(abs(inside - b), abs(inside - 0.014));
    col = mix(gold * 1.25, col, smoothstep(0.008, 0.013, line));

    // Woven threads, and light falling on the folds.
    col *= 0.95 + 0.05 * sin(p.x * 420.0) * sin(p.y * 420.0);
    vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
    float light = dot(n, normalize(vec3(-0.55, 0.45, 0.8)));
    col *= 0.52 + 0.72 * clamp(light, 0.0, 1.0);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`

function Roller({ radius, width }: { radius: number; width: number }) {
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh>
        <cylinderGeometry args={[radius, radius, width, 24]} />
        <meshStandardMaterial color="#3a1c12" roughness={0.45} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, (side * width) / 2, 0]}>
          <cylinderGeometry args={[radius * 1.3, radius * 1.3, 0.1, 24]} />
          <meshStandardMaterial color="#d9a23b" metalness={1} roughness={0.28} />
        </mesh>
      ))}
    </group>
  )
}

function Tassel({ x }: { x: number }) {
  return (
    <group position={[x, -0.1, 0]}>
      <mesh position={[0, -0.05, 0]}>
        <sphereGeometry args={[0.045, 16, 12]} />
        <meshStandardMaterial color="#d9a23b" metalness={1} roughness={0.3} />
      </mesh>
      <mesh position={[0, -0.24, 0]}>
        <cylinderGeometry args={[0.032, 0.062, 0.3, 18]} />
        <meshStandardMaterial color="#a8241c" roughness={0.9} />
      </mesh>
    </group>
  )
}

/** The kitten climbs up the edge of the cloth and slides back down. */
function ClimbingKitten({ still }: { still: boolean }) {
  const group = useRef<THREE.Group>(null!)
  const motion = useRef({ y: -1.9, goal: -1.9 })
  useFrame((_, delta) => {
    const m = motion.current
    // Slowly losing her grip.
    if (!still) m.goal = Math.max(-2.45, m.goal - delta * 0.07)
    m.y = THREE.MathUtils.damp(m.y, m.goal, 2.6, delta)
    group.current.position.y = m.y
  })
  return (
    <group ref={group} position={[-W / 2 - 0.02, -1.9, 0.2]}>
      <PaintedCat
        name="kitten-climb"
        still={still}
        playEvery={5}
        scale={1.3}
        onPlay={() => {
          motion.current.goal = Math.min(-0.95, motion.current.goal + 0.75)
        }}
      />
    </group>
  )
}

/** The ginger cat leans out from behind the cloth, then hides again. */
function PeekingCat({ still }: { still: boolean }) {
  const group = useRef<THREE.Group>(null!)
  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime % 11
    const out = still || (t > 1.2 && t < 8.6)
    const x = W / 2 + (out ? -0.05 : -0.95)
    group.current.position.x = THREE.MathUtils.damp(
      group.current.position.x,
      x,
      out ? 3.2 : 7,
      delta,
    )
  })
  return (
    <group ref={group} position={[W / 2 - 0.95, -1.35, -0.16]}>
      <PaintedCat name="ginger-peek" still={still} playEvery={4} scale={1.5} />
    </group>
  )
}

export type TapestryCat = 'climbs' | 'lounges' | 'peeks'

/** Room for the cat beside or above the cloth, in cloth units, so phones do not crop it. */
const ROOM = {
  climbs: { left: 0.62, right: 0.16, top: 0.3 },
  lounges: { left: 0.16, right: 0.16, top: 0.62 },
  peeks: { left: 0.16, right: 0.72, top: 0.3 },
}

export default function Tapestry({
  slot,
  image,
  tilt,
  cat,
  still,
}: {
  slot: string
  image: string
  /** Which way it turns to face the text beside it. */
  tilt: number
  cat: TapestryCat
  still: boolean
}) {
  const map = useTexture(image, (t) => {
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
  })
  const find = useSlot(slot)
  const group = useRef<THREE.Group>(null!)
  const roller = useRef<THREE.Group>(null!)
  const friends = useRef<THREE.Group>(null!)
  const open = useRef(still ? 1 : 0)

  const geometry = useMemo(() => new THREE.PlaneGeometry(W, H, 24, 60).translate(0, -H / 2, 0), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uMap: { value: map }, uTime: { value: 0 }, uOpen: { value: 0 } },
        vertexShader,
        fragmentShader,
        side: THREE.DoubleSide,
      }),
    [map],
  )

  useFrame(({ clock, pointer }, delta) => {
    const at = find()
    group.current.visible = Boolean(at?.visible)
    if (!at?.visible) return

    const room = ROOM[cat]
    const scale = Math.min(
      at.height / (H + room.top + 0.45),
      at.width / (W + room.left + room.right),
    )
    group.current.scale.setScalar(scale)
    group.current.position.set(
      at.x + ((room.left - room.right) / 2) * scale,
      at.top - room.top * scale,
      0,
    )
    group.current.rotation.y = tilt + (still ? 0 : pointer.x * 0.07)

    if (at.progress > 0.38) open.current = THREE.MathUtils.damp(open.current, 1, 2.1, delta)
    const t = still ? 0 : clock.elapsedTime
    material.uniforms.uTime.value = t
    material.uniforms.uOpen.value = open.current
    const y = -H * open.current
    friends.current.visible = open.current > 0.86 || cat === 'lounges'
    roller.current.position.set(0, y, sway(y, t))
    // The rolled-up cloth makes the roller thicker.
    roller.current.scale.set(1, 1 + (1 - open.current) * 1.5, 1 + (1 - open.current) * 1.5)
  })

  return (
    <group ref={group} visible={false}>
      <mesh geometry={geometry} material={material} />
      <Roller radius={0.055} width={W + 0.22} />
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.45, 0.13, 0]} rotation={[0, 0, side * 1.29]}>
          <cylinderGeometry args={[0.012, 0.012, 0.94, 8]} />
          <meshStandardMaterial color="#a8241c" roughness={0.8} />
        </mesh>
      ))}
      <group ref={friends}>
        {cat === 'climbs' ? <ClimbingKitten still={still} /> : null}
        {cat === 'peeks' ? <PeekingCat still={still} /> : null}
        {cat === 'lounges' ? (
          <PaintedCat
            name="black-lounge"
            still={still}
            playEvery={7}
            position={[0.05, 0.05, 0.12]}
            scale={1.36}
          />
        ) : null}
      </group>
      <group ref={roller}>
        <Roller radius={0.075} width={W + 0.22} />
        <Tassel x={-W / 2 - 0.11} />
        <Tassel x={W / 2 + 0.11} />
      </group>
    </group>
  )
}
