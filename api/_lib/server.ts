import { neon } from '@neondatabase/serverless'

export const sql = neon(process.env.DATABASE_URL!)

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(data, { status, headers: { 'cache-control': 'no-store', ...headers } })
}

/** The name is from last year's site. It is only read here, so it never reaches the browser. */
export function isGreg(password: string | null | undefined) {
  const expected = process.env.VITE_GREG_PAGE_PASSWORD?.trim()
  return Boolean(expected) && password?.trim() === expected
}

export function clean(value: unknown, max: number) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}
