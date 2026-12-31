import { neon } from '@neondatabase/serverless'

export const sql = neon(process.env.DATABASE_URL!)

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } })
}

/** Capitals, spaces and dashes do not matter, so it is easy to type on a phone. */
export function isGreg(password: string | null | undefined) {
  const plain = (text?: string | null) => text?.toLowerCase().replace(/[\s-]/g, '') ?? ''
  const expected = plain(process.env.GREG_PASSWORD)
  return expected !== '' && plain(password) === expected
}

export function clean(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}
