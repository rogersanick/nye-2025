import { useMemo } from 'react'
import { useGLTF, useTexture } from '@react-three/drei'
import type { ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'

/** A painted thing with volume but no moving parts. Made by scripts/cats, like the cats. */
export default function Relief({
  name,
  ...group
}: { name: 'gate' | 'lantern' } & ThreeElements['group']) {
  const { scene } = useGLTF(`/models/cats/${name}.glb`)
  const map = useTexture(`/art/cats/${name}.webp`, (t) => {
    t.colorSpace = THREE.SRGBColorSpace
    t.flipY = false
    t.anisotropy = 4
  })
  const object = useMemo(() => {
    const copy = scene.clone()
    const material = new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      alphaTest: 0.03,
      side: THREE.DoubleSide,
      toneMapped: false,
    })
    copy.traverse((o) => {
      if (o instanceof THREE.Mesh) o.material = material
    })
    return copy
  }, [scene, map])

  return (
    <group {...group}>
      <primitive object={object} />
    </group>
  )
}
