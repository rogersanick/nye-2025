import * as THREE from 'three'
import { type Move, type MoveName, picture } from '../lib/moves'

const loader = new THREE.TextureLoader()
const loaded = new Map<MoveName, Promise<THREE.Texture>>()

/** The sheet with all frames of a drawn cat. Each is fetched once, when it is first wanted. */
export function loadSheet(name: MoveName) {
  let sheet = loaded.get(name)
  if (!sheet) {
    sheet = loader.loadAsync(picture(name)).then((t) => {
      t.colorSpace = THREE.SRGBColorSpace
      // Smaller copies would mix neighbouring frames.
      t.generateMipmaps = false
      t.minFilter = THREE.LinearFilter
      return t
    })
    sheet.catch(() => loaded.delete(name))
    loaded.set(name, sheet)
  }
  return sheet
}

/** Shows one frame of a sheet. */
export function showFrame(map: THREE.Texture, move: Move, frame: number) {
  const column = frame % move.columns
  const row = Math.floor(frame / move.columns)
  map.repeat.set(1 / move.columns, 1 / move.rows)
  map.offset.set(column / move.columns, 1 - (row + 1) / move.rows)
}
