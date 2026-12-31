import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import LookBack from '../components/LookBack'
import SillyCat from '../components/SillyCat'
import { FLOP } from '../lib/antics'
import { getPastGoals, usePolling, useReducedMotion } from '../lib/api'
import { YEAR, type CatId, type PastGoal } from '../lib/party'
import SceneFallback from '../scene/SceneFallback'

const Scene = lazy(() => import('../scene/Scene'))

/** Everybody's goals from last year. Each is a lantern in the sky, and people say how it went. */
export default function LastYear() {
  const still = useReducedMotion()
  const [goals, setGoals] = useState<PastGoal[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [sent, setSent] = useState<{ count: number; cat: CatId } | null>(null)

  const load = useCallback(() => {
    getPastGoals().then(
      (next) => {
        setGoals(next)
        setFailed(false)
      },
      () => setFailed(true),
    )
  }, [])
  usePolling(load, 45)

  const ids = useMemo(() => (goals ?? []).map((g) => g.id), [goals])

  /** If they did it, their cat takes a lap of honour. */
  const onTold = (goal: PastGoal) => {
    setGoals((prev) => prev && prev.map((g) => (g.id === goal.id ? goal : g)))
    if (goal.outcome === 'yes')
      setSent((last) => ({ count: (last?.count ?? 0) + 1, cat: goal.cat }))
  }

  return (
    <>
      <div className="scene" aria-hidden="true">
        <SceneFallback>
          <Suspense fallback={null}>
            <Scene goalIds={ids} sent={sent} still={still} sky />
          </Suspense>
        </SceneFallback>
      </div>
      <main className="relative mx-auto min-h-svh max-w-6xl overflow-x-clip px-5 pb-20 pt-6 sm:px-8">
        <a href="/" className="button button-plain">
          Back to {YEAR}
        </a>
        <div className="mt-8 flex flex-wrap items-end justify-between gap-x-6">
          <div className="shade pb-6">
            <h1 className="font-display text-[2.9rem] leading-none sm:text-6xl">
              Goals from last year
            </h1>
            <p className="mt-4 max-w-lg text-lg leading-snug sm:text-xl">
              {goals?.length ? `People sent in ${goals.length} goals for ${YEAR - 1}. ` : ''}
              Open yours and say if you did it.
            </p>
          </div>
          <SillyCat name="silly-flop" {...FLOP} className="ml-auto mr-3 w-52 sm:mr-8 sm:w-72" />
        </div>
        {goals ? <LookBack goals={goals} onTold={onTold} /> : null}
        {failed ? (
          <p role="alert" className="mt-6 text-lg text-lantern">
            The goals could not be loaded. Trying again in a few seconds.
          </p>
        ) : null}
      </main>
    </>
  )
}
