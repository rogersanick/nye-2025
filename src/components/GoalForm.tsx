import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { sendGoal } from '../lib/api'
import { CATS, LIMITS, type CatId, type PublicGoal } from '../lib/party'
import CatPortrait from './CatPortrait'

export default function GoalForm({
  closed,
  onSent,
}: {
  closed: boolean
  onSent: (goal: PublicGoal) => void
}) {
  const [cat, setCat] = useState<CatId | null>(null)
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<PublicGoal | null>(null)

  // The form is much taller than the confirmation, so without this the page would jump past it.
  const box = useRef<HTMLDivElement>(null)
  const changed = useRef(false)
  useLayoutEffect(() => {
    if (!changed.current) return
    changed.current = false
    const top = box.current!.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: Math.max(0, top - window.innerHeight * 0.3), behavior: 'instant' })
    box.current!.focus({ preventScroll: true })
  }, [sent])

  const chosen = CATS.find((c) => c.id === cat)
  const carrier = CATS.find((c) => c.id === sent?.cat)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setSending(true)
    try {
      const goal = await sendGoal({ name, title, text, cat })
      changed.current = true
      setSent(goal)
      onSent(goal)
      setTitle('')
      setText('')
      setCat(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSending(false)
    }
  }

  if (sent && carrier) {
    return (
      <div
        ref={box}
        tabIndex={-1}
        className="silk p-6 text-center outline-none sm:p-10"
        role="status"
      >
        <CatPortrait cat={carrier.id} className="mx-auto w-40 rounded-full border-4 border-gold" />
        <h3 className="mt-5 font-display text-3xl sm:text-4xl">{carrier.name} has your goal</h3>
        <p className="mx-auto mt-3 max-w-md text-lg">
          “{sent.title}” is in the sky, with luck {carrier.gift}. Greg will read it aloud tonight.
        </p>
        <button
          type="button"
          className="button button-ink mt-6"
          onClick={() => {
            changed.current = true
            setSent(null)
          }}
        >
          Send another
        </button>
      </div>
    )
  }

  if (closed) {
    return (
      <div className="silk p-6 sm:p-10">
        <h3 className="font-display text-3xl">The gate has closed</h3>
        <p className="mt-3 max-w-prose text-lg">
          Goals locked at 9:00 PM Eastern. The cats have gone through, and Greg has the list.
        </p>
      </div>
    )
  }

  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <form
        onSubmit={submit}
        className="silk grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12 lg:p-10"
      >
        <fieldset className="min-w-0">
          <legend className="field-label">Which luck do you need?</legend>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
            {CATS.map((c) => (
              <label key={c.id} className="cat-choice">
                <input
                  type="radio"
                  name="cat"
                  value={c.id}
                  checked={cat === c.id}
                  onChange={() => setCat(c.id)}
                  onClick={() => cat === c.id && setCat(null)}
                />
                <CatPortrait cat={c.id} className="w-full rounded-lg" />
                <span className="mt-1 block text-center text-base font-bold leading-tight">
                  {c.luck}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-3 min-h-[3em] text-base" aria-live="polite">
            {chosen ? (
              <>
                <strong>{chosen.name}</strong> carries luck {chosen.gift}.
              </>
            ) : (
              'Not sure? Skip this and a cat will choose you.'
            )}
          </p>
        </fieldset>

        <div className="flex min-w-0 flex-col gap-5">
          <label className="block">
            <span className="field-label">Your name</span>
            <input
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={LIMITS.name}
              autoComplete="name"
              required
            />
          </label>
          <label className="block">
            <span className="field-label">Short title</span>
            <span className="field-hint">Everyone sees this.</span>
            <input
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={LIMITS.title}
              placeholder="Run a 10K"
              required
            />
          </label>
          <label className="block flex-1">
            <span className="field-label">The full goal</span>
            <span className="field-hint">Only Greg sees this, and he may read it aloud.</span>
            <textarea
              className="field min-h-36 resize-y"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={LIMITS.text}
              placeholder="What, why, and how you will know you did it"
              required
            />
          </label>
          {error ? (
            <p role="alert" className="font-bold text-cinnabar">
              {error}
            </p>
          ) : null}
          <button type="submit" className="button button-red w-full" disabled={sending}>
            {sending ? 'Lighting…' : 'Light my lantern'}
          </button>
        </div>
      </form>
    </div>
  )
}
