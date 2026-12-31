import { randomUUID } from 'node:crypto'
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk'
import { YEAR } from '../src/lib/party.js'
import { isGreg, json } from './_lib/server.js'

const { LIVEKIT_URL = '', LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env
const rooms = new RoomServiceClient(
  LIVEKIT_URL.replace(/^ws/, 'http'),
  LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET,
)

/** Practice has its own room, so nobody on the front page sees it. */
const roomName = (practice: boolean) => (practice ? 'practice' : `greg-${YEAR}`)

/** Whether Greg is on. Every visitor asks this all the time, so the answer is shared for a while. */
export async function GET(request: Request) {
  const practice = new URL(request.url).searchParams.has('practice')
  // There is no room until he starts one.
  const people = await rooms.listParticipants(roomName(practice)).catch(() => [])
  const live = people.some((p) => p.identity === 'greg' && p.tracks.length > 0)
  return json({ live }, 200, { 'cache-control': 'public, max-age=0, s-maxage=4' })
}

/** A pass for the stream. With the password you are Greg, without it you can only watch. */
export async function POST(request: Request) {
  const password = request.headers.get('x-greg-password')
  if (password !== null && !isGreg(password)) {
    return json({ error: 'That password is not right.' }, 401)
  }
  const host = password !== null
  const body = (await request.json().catch(() => null)) as { practice?: unknown } | null
  const pass = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: host ? 'greg' : `guest-${randomUUID()}`,
    ttl: '6h',
  })
  pass.addGrant({
    room: roomName(Boolean(body?.practice)),
    roomJoin: true,
    canPublish: host,
    canPublishData: false,
    canSubscribe: !host,
  })
  return json({ url: LIVEKIT_URL, token: await pass.toJwt() })
}
