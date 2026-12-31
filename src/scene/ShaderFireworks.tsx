import { useImperativeHandle, useMemo, useRef, type Ref } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

export type Burst = {
  at: THREE.Vector3
  count: number
  radius: number
  size: number
  seconds: number
  color: string
  star: boolean
}
export type FireworksHandle = { spawn: (burst: Burst) => void }

const MOST = 600
const POOL = 14

const remapGLSL = `
float remap(float value, float inMin, float inMax, float outMin, float outMax) {
  return outMin + (value - inMin) * (outMax - outMin) / (inMax - inMin);
}
`

const fireworkVertexShader = `
uniform float uSize;
uniform vec2 uResolution;
uniform float uProgress;

attribute float aSize;
attribute float aTimeMultiplier;

${remapGLSL}

void main() {
  float progress = uProgress * aTimeMultiplier;
  vec3 newPosition = position;

  // Exploding
  float explodingProgress = remap(progress, 0.0, 0.1, 0.0, 1.0);
  explodingProgress = clamp(explodingProgress, 0.0, 1.0);
  explodingProgress = 1.0 - pow(1.0 - explodingProgress, 3.0);
  newPosition *= explodingProgress;

  // Falling, straight down whichever way the burst is turned
  float fallingProgress = remap(progress, 0.1, 1.0, 0.0, 1.0);
  fallingProgress = clamp(fallingProgress, 0.0, 1.0);
  fallingProgress = 1.0 - pow(1.0 - fallingProgress, 3.0);

  // Scaling
  float sizeOpeningProgress = remap(progress, 0.0, 0.125, 0.0, 1.0);
  float sizeClosingProgress = remap(progress, 0.125, 1.0, 1.0, 0.0);
  float sizeProgress = min(sizeOpeningProgress, sizeClosingProgress);
  sizeProgress = clamp(sizeProgress, 0.0, 1.0);

  // Twinkling
  float twinklingProgress = remap(progress, 0.2, 0.8, 0.0, 1.0);
  twinklingProgress = clamp(twinklingProgress, 0.0, 1.0);
  float sizeTwinkling = sin(progress * 30.0) * 0.5 + 0.5;
  sizeTwinkling = 1.0 - sizeTwinkling * twinklingProgress;

  // Final position
  vec4 modelPosition = modelMatrix * vec4(newPosition, 1.0);
  modelPosition.y -= fallingProgress * 0.45;
  vec4 viewPosition = viewMatrix * modelPosition;
  gl_Position = projectionMatrix * viewPosition;

  // Final size
  gl_PointSize = uSize * uResolution.y * aSize * sizeProgress * sizeTwinkling;
  gl_PointSize *= 1.0 / -viewPosition.z;

  if (gl_PointSize < 1.0) gl_Position = vec4(9999.9);
}
`

const fireworkFragmentShader = `
uniform vec3 uColor;
uniform float uStar;

void main() {
  // A soft dot, or a dot with four faint rays.
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float d = length(p);
  float dot = pow(max(0.0, 1.0 - d), 1.7);
  float rays = max(0.0, 1.0 - d) * exp(-14.0 * min(abs(p.x), abs(p.y)));
  float textureAlpha = min(1.0, dot + uStar * rays);
  gl_FragColor = vec4(uColor, textureAlpha);
  #include <colorspace_fragment>
}
`

/**
 * Fireworks drawn as points. All of them are made once and reused, so a new burst never makes the
 * page stutter.
 */
export default function ShaderFireworks({ ref }: { ref: Ref<FireworksHandle> }) {
  const { gl, size } = useThree()

  const pool = useMemo(() => {
    const spots = new Float32Array(MOST * 3)
    const sizes = new Float32Array(MOST)
    const times = new Float32Array(MOST)
    const spot = new THREE.Vector3()
    for (let i = 0; i < MOST; i++) {
      spot
        .randomDirection()
        .multiplyScalar(0.75 + Math.random() * 0.25)
        .toArray(spots, i * 3)
      sizes[i] = Math.random()
      times[i] = 1 + Math.random()
    }
    return Array.from({ length: POOL }, () => {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(spots, 3))
      geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
      geometry.setAttribute('aTimeMultiplier', new THREE.BufferAttribute(times, 1))
      const material = new THREE.ShaderMaterial({
        vertexShader: fireworkVertexShader,
        fragmentShader: fireworkFragmentShader,
        uniforms: {
          uSize: { value: 0 },
          uResolution: { value: new THREE.Vector2() },
          uColor: { value: new THREE.Color() },
          uStar: { value: 0 },
          uProgress: { value: 1 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      const points = new THREE.Points(geometry, material)
      points.frustumCulled = false
      points.visible = false
      return { points, geometry, uniforms: material.uniforms, age: 0, seconds: 1 }
    })
  }, [])
  const next = useRef(0)

  useImperativeHandle(
    ref,
    () => ({
      spawn: ({ at, count, radius, size: dot, seconds, color, star }) => {
        const b = pool[next.current++ % POOL]
        b.points.position.copy(at)
        b.points.scale.setScalar(radius)
        b.points.rotation.set(Math.random() * 6, Math.random() * 6, 0)
        b.geometry.setDrawRange(0, Math.min(MOST, count))
        b.uniforms.uSize.value = dot
        b.uniforms.uColor.value.set(color)
        b.uniforms.uStar.value = star ? 0.8 : 0
        b.age = 0
        b.seconds = seconds
        b.points.visible = true
      },
    }),
    [pool],
  )

  useFrame((_, delta) => {
    const dpr = gl.getPixelRatio()
    for (const b of pool) {
      if (!b.points.visible) continue
      b.age += Math.min(delta, 0.05)
      b.uniforms.uResolution.value.set(size.width * dpr, size.height * dpr)
      b.uniforms.uProgress.value = b.age / b.seconds
      if (b.age >= b.seconds) b.points.visible = false
    }
  })

  return (
    <group>
      {pool.map((b, i) => (
        <primitive key={i} object={b.points} />
      ))}
    </group>
  )
}
