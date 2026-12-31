import { useEffect, useState } from 'react'
import type {
  CatId,
  FullGoal,
  FullPastGoal,
  GregUpdate,
  OutcomeId,
  PastGoal,
  PublicGoal,
} from './party'

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    throw new Error('No connection. Check your internet and try again.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error ?? 'Something went wrong. Please try again.')
  return data as T
}

const post = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: JSON.stringify(body),
})

export const getGoals = () => request<{ goals: PublicGoal[] }>('/api/goals').then((r) => r.goals)

export const sendGoal = (goal: { name: string; title: string; text: string; cat: CatId | null }) =>
  request<{ goal: PublicGoal }>('/api/goals', post(goal)).then((r) => r.goal)

export const getFullGoals = (password: string) =>
  request<{ goals: FullGoal[]; past: FullPastGoal[] }>('/api/goals', {
    headers: { 'x-greg-password': password },
  })

export const getPastGoals = () => request<{ goals: PastGoal[] }>('/api/past').then((r) => r.goals)

export const sendOutcome = (answer: { id: string; outcome: OutcomeId; note: string }) =>
  request<{ goal: PastGoal }>('/api/past', post(answer)).then((r) => r.goal)

export const getUpdate = () =>
  request<{ update: GregUpdate | null }>('/api/update').then((r) => r.update)

export const sendUpdate = (
  password: string,
  update: { title: string; body: string; videoUrl: string },
) =>
  request<{ update: GregUpdate }>(
    '/api/update',
    post(update, { 'x-greg-password': password }),
  ).then((r) => r.update)

/** `?practice` in the address uses a separate stream that is not on the front page. */
export const PRACTICE = new URLSearchParams(window.location.search).has('practice')

export const getLive = () =>
  request<{ live: boolean }>(`/api/live${PRACTICE ? '?practice' : ''}`).then((r) => r.live)

/** A pass to watch the stream, or with the password to be the one who streams. */
export const getLivePass = (password?: string) =>
  request<{ url: string; token: string }>(
    '/api/live',
    post(
      { practice: PRACTICE },
      password === undefined ? undefined : { 'x-greg-password': password },
    ),
  )

/** Runs `load` now and every `seconds` while the tab is open and visible. */
export function usePolling(load: () => void, seconds: number) {
  useEffect(() => {
    load()
    const run = () => document.visibilityState === 'visible' && load()
    const timer = window.setInterval(run, seconds * 1000)
    document.addEventListener('visibilitychange', run)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
    }
  }, [load, seconds])
}

export function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export function useReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)'
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return reduced
}
