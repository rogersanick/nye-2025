import { useEffect, useMemo, useRef } from 'react'
import { useTexture } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { CATS, type CatId } from '../lib/party'

const Z = -11
const SECONDS = 5.5

/**
 * Now and then one of the nine cats gallops across the sky with a lantern. When someone sends a
 * goal, the cat they chose runs at once.
 */
export default function SkyRunner({ send }: { send: { count: number; cat: CatId } | null }) {
  const map = useTexture('/art/nine-run.webp', (t) => {
    t.colorSpace = THREE.SRGBColorSpace
  })
  const { camera, size } = useThree()
  const mesh = useRef<THREE.Mesh>(null!)
  const run = useRef({ start: -100, next: 5, low: 0, high: 0 })
  const wanted = useRef<number | null>(null)

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: map },
          uCell: { value: new THREE.Vector2() },
          uTime: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          uniform vec2 uCell;
          uniform float uTime;
          varying vec2 vUv;
          varying float vGlow;
          void main() {
            vUv = (uv + uCell) / 3.0;
            vec3 p = position;
            float beat = sin(uTime * 11.0);
            // Below the belly are the legs: they gather under the cat and stretch out again.
            float leg = smoothstep(0.50, 0.24, uv.y);
            float front = smoothstep(0.45, 0.75, uv.x);
            float lantern = smoothstep(0.80, 0.84, uv.x);
            p.x += leg * (1.0 - lantern) * (beat * 0.5 + 0.5) * mix(0.17, -0.17, front);
            // The back arches, and the tail follows late.
            p.y += 0.035 * beat * cos((uv.x - 0.5) * 5.0);
            p.y += 0.07 * smoothstep(0.32, 0.0, uv.x) * smoothstep(0.35, 0.6, uv.y) * sin(uTime * 11.0 - 1.4);
            p.x += lantern * smoothstep(0.55, 0.3, uv.y) * 0.03 * sin(uTime * 11.0 - 0.8);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          varying vec2 vUv;
          void main() {
            vec4 c = texture2D(uMap, vUv);
            if (c.a < 0.03) discard;
            gl_FragColor = c;
            #include <colorspace_fragment>
          }`,
      }),
    [map],
  )

  useEffect(() => {
    if (send) wanted.current = CATS.findIndex((c) => c.id === send.cat)
  }, [send])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const r = run.current
    if (wanted.current !== null || t > r.next) {
      const cell = wanted.current ?? Math.floor(Math.random() * 9)
      material.uniforms.uCell.value.set(cell % 3, 2 - Math.floor(cell / 3))
      r.low = wanted.current === null ? 0.3 + Math.random() * 0.25 : -0.1
      r.high = r.low + 0.25 + Math.random() * 0.2
      r.start = t
      r.next = t + SECONDS + 8 + Math.random() * 8
      wanted.current = null
    }
    const k = (t - r.start) / SECONDS
    mesh.current.visible = k < 1
    if (k >= 1) return

    const h =
      Math.tan(THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov / 2)) *
      (camera.position.z - Z)
    const w = h * (size.width / size.height)
    const scale = Math.min(2.6, w * 0.8)
    const bound = Math.abs(Math.sin(t * 5.5)) * 0.16
    mesh.current.scale.setScalar(scale)
    mesh.current.position.set(
      THREE.MathUtils.lerp(-w - scale / 2, w + scale / 2, k),
      h * THREE.MathUtils.lerp(r.low, r.high, Math.sin((k * Math.PI) / 2)) + bound * scale,
      Z,
    )
    mesh.current.rotation.z = 0.14 * Math.cos((k * Math.PI) / 2) + 0.05 * Math.cos(t * 11)
    material.uniforms.uTime.value = t
  })

  return (
    <mesh ref={mesh} material={material} visible={false} frustumCulled={false}>
      <planeGeometry args={[1, 1, 28, 28]} />
    </mesh>
  )
}
