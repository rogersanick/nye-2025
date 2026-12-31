import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { upload } from '@vercel/blob/client'
import CatPortrait from '../components/CatPortrait'
import HowItWent from '../components/HowItWent'
import { getFullGoals, sendUpdate, usePolling } from '../lib/api'
import { CATS, YEAR, type FullGoal, type FullPastGoal } from '../lib/party'

const PASSWORD_KEY = 'greg-password'
const READ_KEY = `greg-read-${YEAR}`
/** The free storage holds 1 GB and stops working when it is full. */
const BIGGEST = 900_000_000

function readStore(store: () => Storage, key: string) {
  try {
    return store().getItem(key)
  } catch {
    return null
  }
}
function writeStore(store: () => Storage, key: string, value: string) {
  try {
    store().setItem(key, value)
  } catch {
    // Private windows may block storage. The page still works without it.
  }
}

export default function Greg() {
  const [password, setPassword] = useState(
    () => readStore(() => sessionStorage, PASSWORD_KEY) ?? '',
  )
  const [open, setOpen] = useState(false)
  const [lists, setLists] = useState<{ goals: FullGoal[]; past: FullPastGoal[] }>({
    goals: [],
    past: [],
  })
  const [chosen, setChosen] = useState<'past' | 'new' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [read, setRead] = useState<string[]>(() => {
    try {
      return JSON.parse(readStore(() => localStorage, READ_KEY) ?? '[]')
    } catch {
      return []
    }
  })

  const load = useCallback(async () => {
    if (!password) return
    try {
      setLists(await getFullGoals(password))
      setOpen(true)
      setError(null)
      writeStore(() => sessionStorage, PASSWORD_KEY, password)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [password])

  const { goals, past } = lists
  // First how last year went, then the new goals. Once he has started reading, start there.
  const started = goals.some((g) => read.includes(g.id))
  const lastYear = past.length > 0 && (chosen ? chosen === 'past' : !started)
  const top = useRef<HTMLElement>(null)
  const show = (which: 'past' | 'new') => {
    setChosen(which)
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: 'start' }))
  }

  const toggleRead = (id: string) => {
    const next = read.includes(id) ? read.filter((r) => r !== id) : [...read, id]
    setRead(next)
    setChosen('new')
    writeStore(() => localStorage, READ_KEY, JSON.stringify(next))
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="font-display text-4xl leading-tight sm:text-5xl">Greg’s reading desk</h1>
        <a href="/" className="link text-lg">
          Back to the party
        </a>
      </div>

      {open ? (
        <a href="#post" className="button button-plain mt-6 lg:hidden">
          Post your video
        </a>
      ) : null}
      {open ? (
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.5fr_1fr]">
          <Refresh load={load} />
          <section ref={top} className="scroll-mt-4">
            {past.length ? (
              <div className="mb-6 flex gap-2" role="group" aria-label="What to read">
                {(['past', 'new'] as const).map((which, i) => (
                  <button
                    key={which}
                    type="button"
                    aria-pressed={lastYear === (which === 'past')}
                    className={`button flex-1 px-3 ${lastYear === (which === 'past') ? 'button-red' : 'button-plain'}`}
                    onClick={() => show(which)}
                  >
                    {i + 1}. {which === 'past' ? 'Last year' : `New goals (${goals.length})`}
                  </button>
                ))}
              </div>
            ) : null}
            {error ? (
              <p role="alert" className="mb-4 text-lg text-lantern">
                {error}
              </p>
            ) : null}
            {lastYear ? (
              <HowItWent goals={past} onNext={() => show('new')} />
            ) : (
              <NewGoals goals={goals} read={read} onRead={toggleRead} />
            )}
          </section>
          <PostVideo password={password} />
        </div>
      ) : (
        <form
          className="silk mt-8 max-w-md p-6"
          onSubmit={(e) => {
            e.preventDefault()
            void load()
          }}
        >
          <label className="block">
            <span className="field-label">Password</span>
            <input
              className="field"
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          {error ? (
            <p role="alert" className="mt-3 font-bold text-cinnabar">
              {error}
            </p>
          ) : null}
          <button className="button button-red mt-5 w-full" type="submit">
            Open the list
          </button>
        </form>
      )}
    </main>
  )
}

/** The goals to read aloud tonight. */
function NewGoals({
  goals,
  read,
  onRead,
}: {
  goals: FullGoal[]
  read: string[]
  onRead: (id: string) => void
}) {
  return (
    <>
      <h2 className="font-display text-3xl text-gold">
        {goals.length} {goals.length === 1 ? 'goal' : 'goals'},{' '}
        {goals.filter((g) => read.includes(g.id)).length} read
      </h2>
      {goals.length ? null : (
        <p className="mt-4 text-lg">No goals yet. New ones appear here by themselves.</p>
      )}
      <ol className="mt-5 space-y-4">
        {goals.map((goal) => {
          const done = read.includes(goal.id)
          const cat = CATS.find((c) => c.id === goal.cat)
          return (
            <li key={goal.id} className={`silk p-5 sm:p-6 ${done ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-4">
                <CatPortrait
                  cat={goal.cat}
                  className="w-16 shrink-0 rounded-full border-2 border-gold"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="break-words text-2xl font-bold leading-tight">{goal.title}</h3>
                  <p className="break-words text-lg">
                    {goal.display_name}. {cat?.name} brings {cat?.luck.toLowerCase()}.
                  </p>
                </div>
              </div>
              <p className="mt-4 whitespace-pre-wrap break-words text-xl leading-relaxed">
                {goal.goal_text}
              </p>
              <label className="mt-4 inline-flex cursor-pointer items-center gap-3 py-1 text-lg font-bold">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-cinnabar"
                  checked={done}
                  onChange={() => onRead(goal.id)}
                />
                Read aloud
              </label>
            </li>
          )
        })}
      </ol>
    </>
  )
}

/** Keeps the list fresh once the page is unlocked. */
function Refresh({ load }: { load: () => void }) {
  usePolling(load, 15)
  return null
}

function PostVideo({ password }: { password: string }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [link, setLink] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [posted, setPosted] = useState(false)
  /** The file that is already in storage, so a second try does not send it again. */
  const sent = useRef<{ file: File; url: string } | null>(null)
  const busy = progress !== null

  // Closing the page or a sleeping phone would stop the upload.
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    const awake = navigator.wakeLock?.request('screen').catch(() => null)
    return () => {
      window.removeEventListener('beforeunload', warn)
      void awake?.then((lock) => lock?.release())
    }
  }, [busy])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setPosted(false)
    if (!file && !link.trim()) {
      setError('Please choose a video, or paste a link to one.')
      return
    }
    if (file && file.size > BIGGEST) {
      setError(
        `This video is ${(file.size / 1e9).toFixed(1)} GB, and only 0.9 GB fits here. Put it on YouTube as “unlisted” and paste the link.`,
      )
      return
    }
    setProgress(0)
    try {
      let videoUrl = link.trim()
      if (file && sent.current?.file === file) videoUrl = sent.current.url
      else if (file) {
        const blob = await upload(`greg-${YEAR}/${file.name.replace(/[^\w.-]+/g, '-')}`, file, {
          access: 'public',
          handleUploadUrl: '/api/upload',
          clientPayload: password,
          contentType: file.type || 'video/mp4',
          multipart: file.size > 20_000_000,
          onUploadProgress: (p) => setProgress(p.percentage),
        })
        videoUrl = blob.url
        sent.current = { file, url: blob.url }
      }
      await sendUpdate(password, { title, body, videoUrl })
      setPosted(true)
      setTitle('')
      setBody('')
      setFile(null)
      setLink('')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setProgress(null)
    }
  }

  return (
    <form
      id="post"
      onSubmit={submit}
      className="scroll-mt-4 space-y-5 rounded-lg border border-gold/50 bg-night p-5 sm:p-6 lg:sticky lg:top-6"
    >
      <h2 className="font-display text-3xl text-gold">Post your video</h2>
      <label className="block">
        <span className="field-label">Title</span>
        <input
          className="field"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
        />
      </label>
      <label className="block">
        <span className="field-label">Message</span>
        <textarea
          className="field min-h-28"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={4000}
          required
        />
      </label>
      <label className="block">
        <span className="field-label">Video from this device</span>
        <input
          key={posted ? 'posted' : 'editing'}
          className="mt-2 block w-full text-base"
          type="file"
          accept="video/*"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>
      <label className="block">
        <span className="field-label">Or a link</span>
        <span className="field-hint">YouTube works best for long videos.</span>
        <input
          className="field"
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          disabled={Boolean(file)}
        />
      </label>
      {error ? (
        <p role="alert" className="text-lg text-lantern">
          {error}
        </p>
      ) : null}
      {posted ? (
        <p role="status" className="text-lg text-gold">
          Posted. It is on the front page now.
        </p>
      ) : null}
      {file && busy ? <p className="text-lg">Keep this page open until it is done.</p> : null}
      <button className="button button-red w-full" type="submit" disabled={busy}>
        {progress === null ? 'Post it' : file ? `Uploading ${Math.round(progress)}%` : 'Posting…'}
      </button>
    </form>
  )
}
