import type { ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'

/** Warm light around a lantern. */
export default function Glow(props: ThreeElements['mesh']) {
  return (
    <mesh {...props}>
      <planeGeometry args={[2.2, 2.2]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        vertexShader="varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }"
        fragmentShader="varying vec2 vUv; void main() { float d = max(0.0, 1.0 - length(vUv - 0.5) * 2.0); gl_FragColor = vec4(vec3(1.0, 0.45, 0.12) * d * d * d * 0.55, 1.0); }"
      />
    </mesh>
  )
}
