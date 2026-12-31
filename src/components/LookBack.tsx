import { useMemo, useRef, useState, type FormEvent } from 'react'
import { sendOutcome } from '../lib/api'
import { LIMITS, OUTCOMES, YEAR, type OutcomeId, type PastGoal } from '../lib/party'
import CatPortrait from './CatPortrait'
import OutcomeLantern from './OutcomeLantern'

/** How many people to list before "Show everyone". */
const FEW = 6

/** Last year's goals. Find your name, open your goal, say how it went. */
export default function LookBack({
  goals,
  onTold,
}: {
  goals: PastGoal[]
  onTold: (goal: PastGoal) => void
}) {
  const [search, setSearch] = useState('')
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)

  const words = search.trim().toLowerCase()
  const matches = useMemo(
    () =>
      words
        ? goals.filter((g) => `${g.display_name} ${g.title}`.toLowerCase().includes(words))
        : goals,
    [goals, words],
  )
  const shown = all || words ? matches : matches.slice(0, FEW)
  const told = goals.filter((g) => g.outcome).length

  return (
    <section id="last-year" className="mx-auto max-w-6xl scroll-mt-4 px-5 pb-20 sm:px-8">
      <div className="shade">
        <h2 className="font-display text-4xl leading-tight sm:text-6xl">How did last year go?</h2>
        <p className="mt-2 max-w-lg text-lg sm:text-xl">
          These are the goals people made for {YEAR - 1}. Find yours and say how it went.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        {goals.length > FEW ? (
          <label className="block w-full max-w-sm">
            <span className="sr-only">Find your name</span>
            <input
              className="field mt-0 border-silk/60 bg-deep/90"
              type="search"
              placeholder="Find your name"
              autoComplete="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        ) : null}
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-lg" aria-label="Answers so far">
          {OUTCOMES.map((o) => (
            <li key={o.id} className="flex items-center gap-2">
              <OutcomeLantern outcome={o.id} className="h-7 text-gold" />
              <span>
                <strong className="lining-nums tabular-nums">
                  {goals.filter((g) => g.outcome === o.id).length}
                </strong>{' '}
                {o.label.toLowerCase()}
              </span>
            </li>
          ))}
          <li className="flex items-center gap-2">
            <OutcomeLantern outcome={null} className="h-7 text-gold" />
            <span>
              <strong className="lining-nums tabular-nums">{goals.length - told}</strong> to hear
              from
            </span>
          </li>
        </ul>
      </div>

      {shown.length ? (
        <ul className="mt-6 grid items-start gap-3 lg:grid-cols-2">
          {shown.map((goal) => (
            <Past
              key={goal.id}
              goal={goal}
              open={open === goal.id}
              onToggle={() => setOpen(open === goal.id ? null : goal.id)}
              onTold={onTold}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-lg">Nobody by that name. Try your first name only.</p>
      )}
      {shown.length < matches.length ? (
        <button type="button" className="button button-plain mt-5" onClick={() => setAll(true)}>
          Show all {matches.length}
        </button>
      ) : null}
    </section>
  )
}

function Past({
  goal,
  open,
  onToggle,
  onTold,
}: {
  goal: PastGoal
  open: boolean
  onToggle: () => void
  onTold: (goal: PastGoal) => void
}) {
  const answer = OUTCOMES.find((o) => o.id === goal.outcome)
  const toggle = useRef<HTMLButtonElement>(null)
  const panel = `past-${goal.id}`

  return (
    <li className="overflow-hidden rounded-lg border border-gold/40 bg-deep/85">
      <button
        ref={toggle}
        type="button"
        className="flex w-full scroll-my-24 items-center gap-4 p-3 text-left transition-colors hover:bg-azurite/50"
        aria-expanded={open}
        aria-controls={panel}
        onClick={onToggle}
      >
        <CatPortrait
          cat={goal.cat}
          className="w-14 shrink-0 rounded-full border-2 border-gold sm:w-16"
        />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-lg font-bold leading-snug">{goal.title}</span>
          <span className="block break-words text-base text-silk/80">{goal.display_name}</span>
        </span>
        <span className="flex w-20 shrink-0 flex-col items-center gap-1 text-center text-base leading-tight text-gold">
          <OutcomeLantern outcome={goal.outcome} className="h-8" />
          {answer ? answer.label : 'Say how'}
        </span>
      </button>
      {goal.outcome_note && !open ? (
        <p className="whitespace-pre-wrap break-words px-4 pb-4 text-lg leading-snug">
          “{goal.outcome_note}”
        </p>
      ) : null}
      <div id={panel}>
        {open ? (
          <Answer
            goal={goal}
            onDone={(next) => {
              if (next) onTold(next)
              onToggle()
              toggle.current?.focus({ preventScroll: true })
              // The form was tall, so its card may now be above the screen.
              requestAnimationFrame(() => toggle.current?.scrollIntoView({ block: 'nearest' }))
            }}
          />
        ) : null}
      </div>
    </li>
  )
}

function Answer({ goal, onDone }: { goal: PastGoal; onDone: (saved?: PastGoal) => void }) {
  const [outcome, setOutcome] = useState<OutcomeId | null>(goal.outcome)
  const [note, setNote] = useState(goal.outcome_note ?? '')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chosen = OUTCOMES.find((o) => o.id === outcome)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!outcome) return
    setError(null)
    setSending(true)
    try {
      onDone(await sendOutcome({ id: goal.id, outcome, note }))
    } catch (e) {
      setError((e as Error).message)
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} className="silk m-2 p-5">
      <fieldset>
        <legend className="field-label">{goal.display_name}, did it happen?</legend>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {OUTCOMES.map((o) => (
            <label key={o.id} className="outcome-choice">
              <input
                type="radio"
                name={`outcome-${goal.id}`}
                value={o.id}
                checked={outcome === o.id}
                onChange={() => setOutcome(o.id)}
              />
              <OutcomeLantern outcome={o.id} className="mx-auto h-11" />
              <span className="mt-1 block text-base font-bold leading-tight">{o.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {chosen ? (
        <>
          <label className="mt-5 block">
            <span className="field-label">{chosen.ask}</span>
            <span className="field-hint">You can skip this. Everyone sees it.</span>
            <textarea
              className="field min-h-24 resize-y"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={LIMITS.note}
            />
          </label>
          {error ? (
            <p role="alert" className="mt-3 font-bold text-cinnabar">
              {error}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="submit" className="button button-red flex-1" disabled={sending}>
              {sending ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="button button-ink" onClick={() => onDone()}>
              Cancel
            </button>
          </div>
        </>
      ) : null}
    </form>
  )
}
