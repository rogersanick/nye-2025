import list from './moves.json'

/**
 * Drawn cats: every frame was painted over a photograph of a real one. `scripts/cats/sheets.py`
 * makes the pictures and moves.json.
 */
export type Move = {
  columns: number
  rows: number
  frames: number
  width: number
  height: number
  /** Where the part that stays in place is, from the left and from the top, from 0 to 1. */
  anchor: number
  top: number
  /** For the gallop: where the mouth is in each frame, from the top left. */
  mouths?: number[][]
}

export type MoveName = keyof typeof list

export const MOVES = list as Record<MoveName, Move>

export const picture = (name: MoveName) => `/art/moves/${name}.webp`

/**
 * Frames and how many milliseconds each stays. `along` and `up` move the whole cat, in its own
 * widths and heights. `back` turns it around.
 */
export type Steps = [frame: number, ms: number, along?: number, up?: number, back?: boolean][]
