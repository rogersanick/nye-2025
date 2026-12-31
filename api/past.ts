import { LIMITS, OUTCOMES, YEAR } from '../src/lib/party.js'
import { clean, json, sql } from './_lib/server.js'

/** Last year's goals and how they went. The full text stays with Greg, as people were promised. */
export async function GET() {
  const goals = await sql`
    select id, display_name, title, cat, created_at, outcome, outcome_note
    from goals where year = ${YEAR - 1} order by lower(display_name), created_at limit 500`
  return json({ goals })
}

/** Say how a goal went. There is no login: people are trusted to answer for themselves. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const id = clean(body?.id, 36)
  const note = clean(body?.note, LIMITS.note)
  const outcome = OUTCOMES.find((o) => o.id === body?.outcome)?.id
  if (!outcome) return json({ error: 'Please choose how it went.' }, 400)

  const [goal] = /^[0-9a-f-]{36}$/i.test(id)
    ? await sql`
        update goals set outcome = ${outcome}, outcome_note = ${note || null}, outcome_at = now()
        where id = ${id} and year = ${YEAR - 1}
        returning id, display_name, title, cat, created_at, outcome, outcome_note`
    : []
  return goal
    ? json({ goal })
    : json({ error: 'That goal is gone. Refresh the page and try again.' }, 404)
}
