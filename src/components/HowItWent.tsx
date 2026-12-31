import { OUTCOMES, YEAR, type FullPastGoal } from '../lib/party'
import CatPortrait from './CatPortrait'
import OutcomeLantern from './OutcomeLantern'

const GROUPS = [...OUTCOMES, { id: null, label: 'No word yet' }]

/** For Greg, before he reads the new goals: how last year's went, sorted by answer. */
export default function HowItWent({
  goals,
  onNext,
}: {
  goals: FullPastGoal[]
  onNext: () => void
}) {
  const groups = GROUPS.map((g) => ({ ...g, goals: goals.filter((x) => x.outcome === g.id) }))
  const told = goals.filter((g) => g.outcome).length

  return (
    <>
      <h2 className="font-display text-3xl text-gold">How the {YEAR - 1} goals went</h2>
      <p className="mt-2 text-lg">
        {told} of {goals.length} have an answer so far. New answers appear here by themselves.
      </p>
      <ul className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {groups.map((g) => (
          <li key={g.id} className="rounded-lg border border-gold/40 bg-night p-3 text-center">
            <OutcomeLantern outcome={g.id} className="mx-auto h-10 text-gold" />
            <strong className="mt-1 block text-3xl lining-nums tabular-nums">
              {g.goals.length}
            </strong>
            <span className="text-base">{g.label}</span>
          </li>
        ))}
      </ul>

      {groups.map((g) =>
        g.goals.length ? (
          <section key={g.id} className="mt-8">
            <h3 className="flex items-center gap-3 font-display text-2xl">
              <OutcomeLantern outcome={g.id} className="h-8 text-gold" />
              {g.label}
            </h3>
            {g.id ? (
              <ul className="mt-4 space-y-4">
                {g.goals.map((goal) => (
                  <Answered key={goal.id} goal={goal} />
                ))}
              </ul>
            ) : (
              <ul className="mt-4 divide-y divide-gold/25 rounded-lg border border-gold/40 bg-night">
                {g.goals.map((goal) => (
                  <li key={goal.id}>
                    <details className="px-4 py-3">
                      <summary className="cursor-pointer break-words text-lg">
                        <strong>{goal.display_name}:</strong> {goal.title}
                      </summary>
                      <p className="mt-2 whitespace-pre-wrap break-words text-lg leading-relaxed">
                        {goal.goal_text}
                      </p>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null,
      )}

      <button type="button" className="button button-red mt-8 w-full" onClick={onNext}>
        Now read the new goals
      </button>
    </>
  )
}

function Answered({ goal }: { goal: FullPastGoal }) {
  return (
    <li className="silk p-5 sm:p-6">
      <div className="flex items-center gap-4">
        <CatPortrait cat={goal.cat} className="w-16 shrink-0 rounded-full border-2 border-gold" />
        <div className="min-w-0 flex-1">
          <h4 className="break-words text-2xl font-bold leading-tight">{goal.title}</h4>
          <p className="break-words text-lg">{goal.display_name}</p>
        </div>
      </div>
      <p className="mt-4 whitespace-pre-wrap break-words text-xl leading-relaxed">
        {goal.goal_text}
      </p>
      {goal.outcome_note ? (
        <div className="mt-4 rounded-lg bg-ink p-4 text-silk">
          <p className="text-base">What they say now</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-xl leading-relaxed">
            {goal.outcome_note}
          </p>
        </div>
      ) : null}
    </li>
  )
}
