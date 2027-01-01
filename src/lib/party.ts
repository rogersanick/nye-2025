// Facts shared by the pages and the server functions in /api.

export const YEAR = 2027

/** Goals lock at 10:00 PM Eastern on December 31, 2026 (8:00 PM in Denver). */
export const DEADLINE = new Date('2027-01-01T03:00:00Z')

/** When Greg goes live: half an hour after the gate closes. */
export const SHOW = new Date(DEADLINE.getTime() + 30 * 60_000)
export const SHOW_TEXT = '10:30 PM Eastern, 8:30 PM in Denver'

export const LIMITS = { name: 60, title: 90, text: 3000, note: 600 }

export type CatId =
  | 'ember'
  | 'inkwell'
  | 'barley'
  | 'drift'
  | 'pearl'
  | 'copper'
  | 'moss'
  | 'thunder'
  | 'moth'

/** In the same order as the 3x3 portrait sheet in public/art/nine-cats.webp. */
export const CATS: { id: CatId; name: string; luck: string; gift: string }[] = [
  { id: 'ember', name: 'Ember', luck: 'Courage', gift: 'for starting before you feel ready' },
  { id: 'inkwell', name: 'Inkwell', luck: 'Learning', gift: 'for books, skills and making things' },
  { id: 'barley', name: 'Barley', luck: 'Health', gift: 'for good meals and longer walks' },
  { id: 'drift', name: 'Drift', luck: 'Journeys', gift: 'for going, moving and coming back' },
  { id: 'pearl', name: 'Pearl', luck: 'Love', gift: 'for family, friends and the phone call' },
  { id: 'copper', name: 'Copper', luck: 'Fortune', gift: 'for work, savings and good timing' },
  { id: 'moss', name: 'Moss', luck: 'Patience', gift: 'for anything that grows slowly' },
  { id: 'thunder', name: 'Thunder', luck: 'Strength', gift: 'for heavy things and hard days' },
  { id: 'moth', name: 'Moth', luck: 'Joy', gift: 'for play, rest and naps in the sun' },
]

export type PublicGoal = {
  id: string
  display_name: string
  title: string
  cat: CatId
  created_at: string
}

export type FullGoal = PublicGoal & { goal_text: string }

export type OutcomeId = 'yes' | 'partly' | 'no'

/** How a goal from last year went. `light` is how full its lantern is. */
export const OUTCOMES: { id: OutcomeId; label: string; ask: string; light: number }[] = [
  { id: 'yes', label: 'Did it', ask: 'What was it like?', light: 1 },
  { id: 'partly', label: 'Got partway', ask: 'How far did you get?', light: 0.5 },
  { id: 'no', label: 'Not this year', ask: 'What happened instead?', light: 0 },
]

/** A goal from last year. outcome is null until its owner says how it went. */
export type PastGoal = PublicGoal & { outcome: OutcomeId | null; outcome_note: string | null }

export type FullPastGoal = PastGoal & { goal_text: string }

export type GregUpdate = {
  id: string
  title: string
  body: string
  video_url: string
  created_at: string
}

/** "3:04:09", or with days in front. */
export function timeLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  const days = Math.floor(s / 86400)
  return `${days ? `${days}d ` : ''}${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}
