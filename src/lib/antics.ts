import type { Steps } from './moves'

/**
 * What each drawn cat does, frame by frame. Real cats hold still for a long time and then move all
 * at once, so most poses stay for a second or more and the way between them is very short.
 */
type Antics = { acts: Steps[]; tapped: Steps }

const times = (n: number, steps: Steps): Steps => Array.from({ length: n }, () => steps).flat()

/** If I fits, I sits. */
export const BOX: Antics = {
  acts: [
    [
      [0, 1900],
      [1, 900],
      [2, 1500],
      [3, 800],
      [4, 800],
      [2, 600],
      [1, 450],
      [2, 1300],
      [8, 1800],
    ],
    [
      ...times(2, [
        [6, 100],
        [7, 130],
      ]),
      [7, 700],
      [8, 1300],
      [5, 1600],
    ],
    [
      [9, 2200],
      [10, 1300],
      [9, 1900],
      [11, 2600],
      [10, 1100],
      [9, 2200],
      [8, 800],
      [1, 350],
    ],
  ],
  tapped: [
    ...times(3, [
      [6, 90],
      [7, 120],
    ]),
    [7, 650],
    [8, 1200],
    [5, 1500],
  ],
}

/** Washing, until he notices you. */
export const WASH: Antics = {
  acts: [
    [
      ...times(4, [
        [0, 230],
        [1, 190],
      ]),
      [2, 650],
      ...times(3, [
        [3, 220],
        [1, 200],
      ]),
      [4, 800],
      [5, 2800],
      [6, 150],
      [5, 1300],
      [7, 1300],
      [5, 400],
    ],
    [
      ...times(5, [
        [0, 230],
        [1, 190],
      ]),
      [8, 200],
      [9, 1700],
      [10, 1300],
      [11, 2300],
      [10, 170],
      [11, 1300],
      [8, 200],
    ],
  ],
  tapped: [
    [5, 1700],
    [6, 140],
    [5, 700],
    [7, 1300],
    [8, 180],
    [11, 1900],
    [10, 250],
    [11, 1100],
    [8, 200],
  ],
}

/** Falls over for no reason. The belly is a trap. */
export const FLOP: Antics = {
  acts: [
    [
      [0, 1700],
      [1, 190],
      [2, 420],
      [3, 150],
      [4, 1500],
      [5, 260],
      [6, 260],
      [5, 260],
      [6, 1000],
      [4, 900],
    ],
    [
      ...times(4, [
        [8, 190],
        [9, 170],
      ]),
      [8, 700],
      [3, 160],
      [7, 1700],
      [3, 160],
    ],
    [
      [10, 2200],
      [11, 160],
      [10, 150],
      [11, 160],
      [10, 2400],
      [11, 200],
      [10, 1800],
      [3, 160],
      [2, 500],
      [1, 220],
    ],
  ],
  tapped: [
    ...times(4, [
      [5, 110],
      [6, 110],
    ]),
    [4, 1200],
    [3, 150],
    [10, 900],
  ],
}

const leap = (from: number, to: number, back: boolean): Steps => {
  const at = (part: number) => from + (to - from) * part
  return [
    [0, 1500, from, 0, back],
    ...times(5, [
      [1, 120, from, 0, back],
      [2, 120, from, 0, back],
    ]),
    [3, 900, from, 0, back],
    ...times(3, [
      [1, 90, from, 0, back],
      [2, 90, from, 0, back],
    ]),
    [4, 130, from, 0, back],
    [5, 130, at(0.35), 0.1, back],
    [6, 110, at(0.8), 0.22, back],
    [7, 120, to, 0, back],
    [8, 260, to, 0, back],
    // Where did it go?
    [9, 700, to, 0, back],
    [10, 380, to, 0, back],
    [9, 900, to, 0, back],
    // Nobody saw that.
    [11, 2600, to, 0, back],
  ]
}

/** Wiggles, pounces on nothing, sits down as if that was the plan. Then the other way. */
export const POUNCE: Antics = {
  acts: [leap(0, 0.62, false), leap(0.62, 0, true)],
  tapped: leap(0, 0.62, false).slice(6),
}

const spin: Steps = [0, 1, 2, 3, 4, 5, 6, 7].map((f) => [f, 85])

/** The tail started it. */
export const TAIL: Antics = {
  acts: [
    [
      [11, 1500],
      [10, 500],
      [11, 1300],
      [10, 400],
      [11, 900],
      [0, 700],
      [1, 300],
      [0, 300],
    ],
    [...times(4, spin), [8, 700], [9, 1300], [10, 800], [11, 1700]],
    [[6, 1300], [7, 500], [6, 600], ...times(2, spin), [8, 1100], [9, 1500], [10, 1000]],
  ],
  tapped: [...times(3, spin), [8, 600], [9, 1200]],
}

/** Asleep on the roller, until he turns over. */
export const HANG: Antics = {
  acts: [
    [
      [8, 5200],
      [7, 700],
      [8, 3000],
      [7, 900],
    ],
    [
      [6, 160],
      [5, 420],
      [4, 140],
      [0, 900],
      ...times(2, [
        [1, 260],
        [0, 110],
        [2, 260],
        [0, 110],
      ]),
      [3, 650],
      [1, 160],
      [0, 1200],
      ...times(3, [
        [4, 170],
        [0, 130],
      ]),
      [4, 260],
      [5, 1100],
      [6, 420],
      [7, 1500],
    ],
  ],
  tapped: [
    [3, 600],
    [2, 200],
    [0, 700],
    ...times(3, [
      [4, 150],
      [0, 120],
    ]),
    [5, 800],
    [6, 350],
    [7, 1200],
  ],
}
