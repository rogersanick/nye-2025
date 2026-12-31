import { useEffect, useRef, useState } from 'react'
import { useFrame, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'
import { MOVES, type MoveName, type Steps } from '../lib/moves'
import { loadSheet, showFrame } from './sprite'

/**
 * A drawn cat that lives in the 3D scene, one unit wide. The part of him that stays in place is at
 * his position. He plays `acts` one after the other. A tap plays `tapped` at once.
 */
export default function DrawnCat({
  name,
  acts,
  tapped,
  still,
  ...group
}: { name: MoveName; acts: Steps[]; tapped: Steps; still: boolean } & ThreeElements['group']) {
  const move = MOVES[name]
  const [map, setMap] = useState<THREE.Texture | null>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const play = useRef({ act: 0, queue: [...acts[0]], left: acts[0][0][1] })

  useEffect(() => {
    let gone = false
    loadSheet(name).then(
      (sheet) => {
        if (gone) return
        showFrame(sheet, MOVES[name], acts[0][0][0])
        setMap(sheet)
      },
      () => undefined,
    )
    return () => void (gone = true)
  }, [name, acts])

  useFrame((_, delta) => {
    if (still || !map || !mesh.current) return
    let seen: THREE.Object3D | null = mesh.current
    while (seen?.visible && seen.parent) seen = seen.parent
    if (!seen?.visible) return

    const p = play.current
    p.left -= Math.min(delta, 0.1) * 1000
    if (p.left > 0) return
    p.queue.shift()
    if (!p.queue.length) p.queue = [...acts[++p.act % acts.length]]
    p.left += p.queue[0][1]
    showFrame(map, move, p.queue[0][0])
  })

  const tall = move.height / move.width
  return map ? (
    <group {...group}>
      <mesh
        ref={mesh}
        position={[0.5 - move.anchor, (move.top - 0.5) * tall, 0]}
        scale={[1, tall, 1]}
        onPointerDown={() => {
          play.current.queue = [[0, 0], ...tapped]
          play.current.left = 0
        }}
      >
        <planeGeometry />
        <meshBasicMaterial map={map} transparent alphaTest={0.03} toneMapped={false} />
      </mesh>
    </group>
  ) : null
}
