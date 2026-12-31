import { lazy, Suspense, useCallback, useMemo, useState, type CSSProperties } from 'react'
import CatPortrait from '../components/CatPortrait'
import GoalForm from '../components/GoalForm'
import LiveStage from '../components/LiveStage'
import GregVideo from '../components/GregVideo'
import { Tally } from '../components/LookBack'
import SillyCat from '../components/SillyCat'
import { BOX, FLOP, POUNCE, TAIL, WASH } from '../lib/antics'
import {
  getGoals,
  getLive,
  getPastGoals,
  getUpdate,
  useNow,
  usePolling,
  useReducedMotion,
} from '../lib/api'
import {
  CATS,
  DEADLINE,
  SHOW,
  SHOW_TEXT,
  timeLeft,
  type CatId,
  type GregUpdate,
  type PastGoal,
  type PublicGoal,
} from '../lib/party'
import SceneFallback from '../scene/SceneFallback'

// Loaded separately, so the text and form are ready before the 3D is.
const Scene = lazy(() => import('../scene/Scene'))

/** The folk tale of the Great Race. The tapestries are listed in Scene.tsx. */
const STORY = [
  {
    art: 'promise',
    title: 'The cat asked the rat to wake her',
    text: 'In the old Chinese story, the Jade Emperor called the animals to a race across a wide river. The first twelve to finish would each be given a year. The cat and the rat were good friends, and the cat was a heavy sleeper. So the night before, she asked the rat to wake her. The rat promised.',
  },
  {
    art: 'race',
    title: 'She slept through the race',
    text: 'In the morning the rat left without a word. He rode across the river on the back of the ox, jumped off at the last moment, and came in first. Then came the ox, tiger, rabbit, dragon, snake, horse, goat, monkey, rooster, dog and pig. That made twelve, and every year was taken.',
  },
  {
    art: 'thirteenth',
    title: 'She came in thirteenth',
    text: 'By the time the cat got there, soaked to the skin, the race was over and there was no year left for her. That is why the Chinese zodiac has a Year of the Rat but no Year of the Cat. It is also why, to this day, cats chase rats.',
  },
  {
    art: 'nine',
    title: 'Nobody sleeps through this one',
    text: 'Tonight the cats are wide awake, and they brought lanterns. Pick one and write down your goal for 2027 before the gate closes. Then Greg reads every goal aloud, so nobody can say they were not woken up.',
  },
]

/** When Greg goes live. */
function ShowTime({ now }: { now: number }) {
  const left = SHOW.getTime() - now
  return (
    <p className="mt-5 text-lg">
      {left > 0 ? (
        <>
          Greg goes live in{' '}
          <strong className="lining-nums tabular-nums text-gold">{timeLeft(left)}</strong>
        </>
      ) : (
        'Greg starts any minute now. He will appear at the top of this page.'
      )}
      <span className="block text-base text-silk/80">{SHOW_TEXT}</span>
    </p>
  )
}

export default function Party() {
  const still = useReducedMotion()
  const now = useNow()
  const closed = now >= DEADLINE.getTime()

  const [goals, setGoals] = useState<PublicGoal[]>([])
  const [goalsError, setGoalsError] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [past, setPast] = useState<PastGoal[]>([])
  const [update, setUpdate] = useState<GregUpdate | null>(null)
  const [sent, setSent] = useState<{ count: number; cat: CatId } | null>(null)

  const loadGoals = useCallback(() => {
    getGoals().then(
      (next) => {
        setGoals(next)
        setGoalsError(false)
        setLoaded(true)
      },
      () => setGoalsError(true),
    )
  }, [])
  const loadUpdate = useCallback(() => {
    getUpdate().then(setUpdate, () => undefined)
  }, [])
  const loadPast = useCallback(() => {
    getPastGoals().then(setPast, () => undefined)
  }, [])
  /** Stays on when the picture is gone for a moment, until the recording is there. */
  const [live, setLive] = useState<{ before?: string } | null>(null)
  const loadLive = useCallback(() => {
    getLive().then(
      (on) =>
        on && setLive((now) => (now && now.before === update?.id ? now : { before: update?.id })),
      () => undefined,
    )
  }, [update])
  const onGone = useCallback(() => setLive(null), [])
  const onAir = live !== null && live.before === update?.id
  usePolling(loadGoals, 15)
  usePolling(loadLive, 10)
  usePolling(loadPast, 45)
  usePolling(loadUpdate, 30)

  const goalIds = useMemo(() => goals.map((g) => g.id), [goals])

  const onSent = (goal: PublicGoal) => {
    setGoals((prev) => [goal, ...prev.filter((g) => g.id !== goal.id)])
    setSent((last) => ({ count: (last?.count ?? 0) + 1, cat: goal.cat }))
  }

  return (
    <>
      <div className="scene" aria-hidden="true">
        <SceneFallback>
          <Suspense fallback={null}>
            <Scene goalIds={goalIds} sent={sent} still={still} />
          </Suspense>
        </SceneFallback>
      </div>

      <main className="relative overflow-x-clip">
        {onAir ? (
          <LiveStage onGone={onGone} />
        ) : (
          <section className="mx-auto grid min-h-svh max-w-6xl content-center items-center gap-4 px-5 py-6 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
            <div data-slot="gate" className="h-[44svh] w-full lg:order-2 lg:h-[78svh]" />
            <div className="shade">
              <h1 className="font-display leading-none">
                <span className="block text-[2.9rem] sm:text-6xl xl:text-7xl">NYE 2026 Goals</span>
                <span className="mt-2 block text-2xl text-gold sm:text-3xl">
                  The Year of the Thirteenth Cat
                </span>
              </h1>
              <p className="mt-4 max-w-lg text-lg leading-snug sm:text-xl">
                Send in your goal for 2027. Tonight at 9:30 PM Eastern, Greg reads every goal aloud,
                live from Denver, with commentary. Next year, you will be held accountable.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                {update ? (
                  <a href="#greg" className="button button-red">
                    Watch Greg
                  </a>
                ) : null}
                {closed ? null : (
                  <a href="#goal" className={`button ${update ? 'button-plain' : 'button-red'}`}>
                    Send up a goal
                  </a>
                )}
                <a href="#story" className="button button-plain">
                  Hear the story
                </a>
              </div>
              {past.length ? (
                <p className="mt-5 text-lg">
                  Made a goal last year?{' '}
                  <a href="/last-year" className="link">
                    Say how it went
                  </a>
                </p>
              ) : null}
              <div className="mt-6 text-lg">
                {closed ? (
                  update ? (
                    'The gate is closed. Happy New Year!'
                  ) : (
                    <ShowTime now={now} />
                  )
                ) : (
                  <>
                    Gate closes in{' '}
                    <strong className="lining-nums tabular-nums text-gold">
                      {timeLeft(DEADLINE.getTime() - now)}
                    </strong>
                    <span className="block text-base text-silk/80">
                      9:00 PM Eastern, 7:00 PM in Denver
                    </span>
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        <section id="story" className="mx-auto max-w-6xl px-5 sm:px-8">
          <h2 className="sr-only">The story of the Great Race</h2>
          {STORY.map((chapter, i) => (
            <article
              key={chapter.title}
              className="grid items-center gap-2 py-10 lg:min-h-svh lg:grid-cols-2 lg:gap-14 lg:py-6"
            >
              <div
                data-slot={`tapestry-${i}`}
                style={{ '--painting': `url(/art/story-${chapter.art}.webp)` } as CSSProperties}
                className={`mx-auto h-[72svh] max-h-[36rem] w-full lg:h-[90svh] lg:max-h-none ${i % 2 ? 'lg:order-2' : ''}`}
              />
              <div className="shade">
                <h3 className="font-display text-4xl leading-tight text-gold sm:text-5xl">
                  {chapter.title}
                </h3>
                <p className="mt-4 max-w-lg text-lg leading-relaxed sm:text-xl sm:leading-relaxed">
                  {chapter.text}
                </p>
              </div>
            </article>
          ))}
        </section>

        <section id="goal" className="mx-auto max-w-6xl scroll-mt-4 px-5 pb-20 pt-16 sm:px-8">
          <div className="flex items-end justify-between gap-4">
            <div className="shade pb-6">
              <h2 className="font-display text-4xl leading-tight sm:text-6xl">
                {closed ? 'Too late to wish' : 'Send up your goal'}
              </h2>
              {closed ? null : (
                <p className="mt-2 max-w-md text-lg sm:text-xl">
                  Pick a cat to carry it. Tonight, Greg reads it aloud.
                </p>
              )}
            </div>
            <div data-slot="form-cat" className="h-28 w-44 shrink-0 sm:h-44 sm:w-96" />
          </div>
          <GoalForm closed={closed} onSent={onSent} />
        </section>

        {past.length ? (
          <section id="last-year" className="mx-auto max-w-6xl scroll-mt-4 px-5 pb-20 sm:px-8">
            <SillyCat name="silly-pounce" {...POUNCE} className="w-[60%] sm:ml-6 sm:w-80" />
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6 rounded-lg border border-gold/50 bg-deep/90 p-5 sm:p-10">
              <div>
                <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                  How did last year go?
                </h2>
                <p className="mb-5 mt-3 max-w-prose text-lg leading-relaxed">
                  A year ago people sent in {past.length} goals. Find yours and say if you did it.
                </p>
                <Tally goals={past} />
              </div>
              <a href="/last-year" className="button button-red">
                See last year’s goals
              </a>
            </div>
          </section>
        ) : null}

        <section id="greg" className="mx-auto max-w-6xl scroll-mt-4 px-5 pb-20 sm:px-8">
          <div className="flex items-end justify-between px-1 sm:px-10">
            <SillyCat name="silly-tail" {...TAIL} className="w-32 sm:w-48" />
            <SillyCat name="silly-box" {...BOX} className="w-44 sm:w-64" />
          </div>
          <div className="grid items-center gap-8 rounded-lg border border-gold/50 bg-deep/90 p-5 sm:p-10 lg:grid-cols-2">
            <div>
              <h2 className="font-display text-4xl leading-tight sm:text-5xl">
                {update?.title ?? (onAir ? 'Greg is live' : 'Greg reads them live')}
              </h2>
              <p className="mt-4 max-w-prose whitespace-pre-wrap text-lg leading-relaxed">
                {update?.body ??
                  'When the gate closes, Greg opens the list in Denver, a mile above the sea, and reads every goal with commentary. If you miss it, the recording will be right here.'}
              </p>
              {onAir ? (
                <a href="#live" className="button button-red mt-5">
                  Watch live
                </a>
              ) : update ? null : (
                <ShowTime now={now} />
              )}
            </div>
            {update ? (
              <GregVideo url={update.video_url} />
            ) : (
              <img
                src="/art/tapestry-gate.webp"
                alt="A calico cat sits in a round stone gate at night, watching the new dawn on the other side."
                loading="lazy"
                className="aspect-video w-full rounded-lg object-cover object-[50%_72%]"
              />
            )}
          </div>
        </section>

        <section id="lanterns" className="mx-auto max-w-6xl scroll-mt-4 px-5 pb-20 sm:px-8">
          <div className="shade">
            <h2 className="font-display text-4xl leading-tight sm:text-6xl">
              {goals.length === 1
                ? 'One lantern'
                : goals.length
                  ? `${goals.length} lanterns`
                  : 'The sky is waiting'}
            </h2>
            <p className="mt-2 max-w-lg text-lg sm:text-xl">
              Every lantern floating behind this page is somebody’s goal.
              {loaded && !goals.length && !closed ? ' There are none yet. Be the first.' : ''}
            </p>
          </div>
          {goalsError ? (
            <p role="alert" className="mt-4 text-lg text-lantern">
              The goals could not be loaded. Trying again in a few seconds.
            </p>
          ) : null}
          <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {goals.map((goal) => (
              <li key={goal.id} className="goal">
                <CatPortrait
                  cat={goal.cat}
                  className="w-16 shrink-0 rounded-full border-2 border-gold"
                />
                <div className="min-w-0">
                  <p className="break-words text-lg font-bold leading-snug">{goal.title}</p>
                  <p className="break-words text-base text-silk/80">
                    {goal.display_name}, with {CATS.find((c) => c.id === goal.cat)?.name}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="mx-auto flex max-w-6xl items-end justify-between gap-2 px-3 sm:px-8">
          <SillyCat name="silly-wash" {...WASH} className="w-[42%] max-w-60" />
          <SillyCat name="silly-flop" {...FLOP} className="w-[50%] max-w-80" />
        </div>
        <footer className="bg-deep">
          <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-x-10 gap-y-4 px-5 py-8 text-base text-silk/85 sm:px-8">
            <p className="max-w-2xl">
              The Great Race is a Chinese folk tale with many versions. In some of them the rat
              forgets to wake the cat, and in some he pushes her into the river. In Vietnam the cat
              does get a year. By the lunar calendar, the Year of the Goat begins on February 6,
              2027.
            </p>
            <a href="/greg" className="link">
              Are you Greg?
            </a>
          </div>
        </footer>
      </main>
    </>
  )
}
