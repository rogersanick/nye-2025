import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const LiveVideo = lazy(() => import('./LiveVideo'))

/** While Greg streams, he takes the place of the opening of the page. */
export default function LiveStage({ onGone }: { onGone: () => void }) {
  const stage = useRef<HTMLElement>(null)
  const [away, setAway] = useState(false)

  useEffect(() => {
    const watch = new IntersectionObserver(([entry]) => setAway(!entry.isIntersecting))
    watch.observe(stage.current!)
    return () => watch.disconnect()
  }, [])

  return (
    <>
      <section
        ref={stage}
        id="live"
        className="mx-auto grid min-h-svh max-w-6xl content-center gap-5 px-3 py-6 sm:px-8"
      >
        <div className="shade px-2 sm:px-0">
          <h1 className="flex items-center gap-4 font-display text-5xl leading-none sm:text-7xl">
            <span className="h-5 w-5 shrink-0 animate-pulse rounded-full bg-cinnabar" />
            Greg is live
          </h1>
          <p className="mt-3 text-lg sm:text-xl">
            He is reading the goals from Denver right now. The recording will be here afterwards.
          </p>
        </div>
        <Suspense fallback={<div className="h-[62svh] rounded-lg bg-black" />}>
          <LiveVideo onGone={onGone} />
        </Suspense>
      </section>
      {away ? (
        <a
          href="#live"
          className="button button-red fixed inset-x-4 bottom-4 z-20 mx-auto max-w-sm shadow-xl"
        >
          Greg is live. Watch!
        </a>
      ) : null}
    </>
  )
}
