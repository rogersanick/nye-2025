import { useThree } from '@react-three/fiber'
import { useCallback } from 'react'
import * as THREE from 'three'

/**
 * Things in the 3D scene hang in "slots": empty boxes in the page, marked data-slot="name". Each
 * frame a thing moves to its slot, so page layout alone decides where it goes on any screen.
 */
export function useSlot(name: string) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const size = useThree((s) => s.size)

  return useCallback(() => {
    const element = document.querySelector(`[data-slot="${name}"]`)
    if (!element) return null
    const rect = element.getBoundingClientRect()
    const visible = rect.bottom > -200 && rect.top < size.height + 200
    const unit =
      (2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / size.height
    return {
      visible,
      x: (rect.left + rect.width / 2 - size.width / 2) * unit,
      top: (size.height / 2 - rect.top) * unit,
      bottom: (size.height / 2 - rect.bottom) * unit,
      width: rect.width * unit,
      height: rect.height * unit,
      /** 0 when the slot's top is at the bottom of the screen, 1 when it reaches the top. */
      progress: 1 - rect.top / size.height,
    }
  }, [name, camera, size])
}
