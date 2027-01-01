import { CATS, DEADLINE, LIMITS, YEAR } from '../src/lib/party.js'
import { clean, isGreg, json, sql } from './_lib/server.js'

/** Everyone gets names and titles. Greg, with the password, also gets the full text and last year. */
export async function GET(request: Request) {
  const password = request.headers.get('x-greg-password')
  if (password !== null) {
    if (!isGreg(password)) return json({ error: 'That password is not right.' }, 401)
    const goals = await sql`
      select id, display_name, title, goal_text, cat, created_at
      from goals where year = ${YEAR} order by created_at asc`
    const past = await sql`
      select id, display_name, title, goal_text, cat, created_at, outcome, outcome_note
      from goals where year = ${YEAR - 1} order by created_at asc`
    return json({ goals, past })
  }

  const goals = await sql`
    select id, display_name, title, cat, created_at
    from goals where year = ${YEAR} order by created_at desc limit 300`
  return json({ goals })
}

export async function POST(request: Request) {
  if (Date.now() >= DEADLINE.getTime()) {
    return json({ error: 'The gate has closed. Goals locked at 10:00 PM Eastern.' }, 403)
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const name = clean(body?.name, LIMITS.name)
  const title = clean(body?.title, LIMITS.title)
  const text = clean(body?.text, LIMITS.text)
  if (!name || !title || !text) {
    return json({ error: 'Please fill in your name, a short title and the full goal.' }, 400)
  }

  const cat =
    CATS.find((c) => c.id === body?.cat)?.id ?? CATS[Math.floor(Math.random() * CATS.length)].id

  const [goal] = await sql`
    insert into goals (year, display_name, title, goal_text, cat)
    values (${YEAR}, ${name}, ${title}, ${text}, ${cat})
    returning id, display_name, title, cat, created_at`
  return json({ goal }, 201)
}
