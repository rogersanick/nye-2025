import { YEAR } from '../src/lib/party.js'
import { clean, isGreg, json, sql } from './_lib/server.js'

/** The latest message and video from Greg, or null before he posts one. */
export async function GET() {
  const [update] = await sql`
    select id, title, body, video_url, created_at
    from greg_updates where year = ${YEAR} order by created_at desc limit 1`
  return json({ update: update ?? null })
}

export async function POST(request: Request) {
  if (!isGreg(request.headers.get('x-greg-password'))) {
    return json({ error: 'That password is not right.' }, 401)
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const title = clean(body?.title, 120)
  const message = clean(body?.body, 4000)
  const videoUrl = clean(body?.videoUrl, 1000)
  if (!title || !message) return json({ error: 'Please add a title and a message.' }, 400)
  if (!/^https:\/\/\S+$/.test(videoUrl)) {
    return json({ error: 'Please choose a video, or paste a link that starts with https://' }, 400)
  }

  const [update] = await sql`
    insert into greg_updates (year, title, body, video_url)
    values (${YEAR}, ${title}, ${message}, ${videoUrl})
    returning id, title, body, video_url, created_at`
  return json({ update }, 201)
}
