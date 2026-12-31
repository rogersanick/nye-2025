import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from '../lib/api'
import { MOVES, picture, type MoveName, type Steps } from '../lib/moves'

/**
 * A drawn cat that stands on whatever is under it and does what cats do. It plays `acts` one after
 * the other while it is on the screen. A tap plays `tapped` at once.
 */
export default function SillyCat({
  name,
  acts,
  tapped,
  className = '',
}: {
  name: MoveName
  acts: Steps[]
  tapped: Steps
  className?: string
}) {
  const move = MOVES[name]
  const still = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLImageElement>(null)
  const [near, setNear] = useState(false)
  const tap = useRef<() => void>(undefined)

  useEffect(() => {
    let timer = 0
    let act = 0
    let queue: Steps = []
    let playing = false

    const show = ([frame, , along = 0, up = 0, back]: Steps[number]) => {
      if (!sheet.current || !box.current) return
      box.current.style.translate = `${along * 100}% ${-up * 100}%`
      box.current.style.scale = back ? '-1 1' : ''
      const x = (frame % move.columns) / move.columns
      const y = Math.floor(frame / move.columns) / move.rows
      sheet.current.style.transform = `translate(${-x * 100}%, ${-y * 100}%)`
    }
    const step = () => {
      if (!queue.length) queue = [...acts[act++ % acts.length]]
      const next = queue.shift()!
      show(next)
      timer = window.setTimeout(step, next[1])
    }
    show(acts[0][0])

    const watch = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true)
        if (still || entry.isIntersecting === playing) return
        playing = entry.isIntersecting
        window.clearTimeout(timer)
        if (playing) step()
      },
      { rootMargin: '80px' },
    )
    watch.observe(box.current!)
    tap.current = () => {
      if (still) return
      window.clearTimeout(timer)
      queue = [...tapped]
      step()
    }
    return () => {
      watch.disconnect()
      window.clearTimeout(timer)
    }
  }, [acts, tapped, move, still])

  return (
    <div
      ref={box}
      aria-hidden="true"
      onPointerDown={() => tap.current?.()}
      className={`silly ${className}`}
      style={{ aspectRatio: `${move.width} / ${move.height}` }}
    >
      <img
        ref={sheet}
        src={near ? picture(name) : undefined}
        alt=""
        draggable={false}
        style={{ width: `${move.columns * 100}%`, visibility: near ? 'visible' : 'hidden' }}
      />
    </div>
  )
}
