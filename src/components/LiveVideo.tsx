import { useCallback, useEffect, useRef, useState } from 'react'
import { Room, RoomEvent, type RemoteTrack } from 'livekit-client'
import { getLivePass } from '../lib/api'

/** How long to wait for Greg when his picture goes away. */
const PATIENCE = 90_000

/**
 * Greg, live. It connects on a tap, because a browser only plays sound after one, and because
 * watching time is limited on the free plan.
 */
export default function LiveVideo({ onGone }: { onGone: () => void }) {
  const [state, setState] = useState<'ready' | 'joining' | 'on' | 'waiting'>('ready')
  const [silent, setSilent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const room = useRef<Room | null>(null)

  useEffect(() => () => void room.current?.disconnect(), [])
  useEffect(() => {
    if (state !== 'waiting') return
    const timer = window.setTimeout(() => {
      void room.current?.disconnect()
      onGone()
    }, PATIENCE)
    return () => window.clearTimeout(timer)
  }, [state, onGone])

  const join = useCallback(async () => {
    setError(null)
    setState('joining')
    const next = new Room({ adaptiveStream: true })
    room.current = next
    next
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        track.attach(video.current!)
        if (track.kind === 'video') setState('on')
      })
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        track.detach()
        if (track.kind === 'video') setState('waiting')
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => setSilent(!next.canPlaybackAudio))
      .on(RoomEvent.Disconnected, () => {
        if (room.current === next) setState('ready')
      })
    try {
      const { url, token } = await getLivePass()
      await next.connect(url, token)
      setSilent(!next.canPlaybackAudio)
      // He may be between two attempts.
      setState((s) => (s === 'joining' ? 'waiting' : s))
    } catch {
      setError('The stream did not open. Try again, or wait here for the recording.')
      setState('ready')
    }
  }, [])

  return (
    <div>
      <div className="relative overflow-hidden rounded-lg bg-black">
        <video
          ref={video}
          controls={state === 'on'}
          autoPlay
          playsInline
          className="h-[62svh] w-full object-contain lg:h-[72svh]"
        />
        {state === 'on' ? null : (
          <div className="absolute inset-0 grid place-content-center gap-4 p-4 text-center text-lg">
            {state === 'waiting' ? (
              <p className="max-w-sm">
                Greg’s picture is gone. If he has finished, the recording will be here in a few
                minutes.
              </p>
            ) : (
              <button
                type="button"
                className="button button-red mx-auto"
                disabled={state === 'joining'}
                onClick={join}
              >
                {state === 'joining' ? 'Opening…' : 'Watch live'}
              </button>
            )}
          </div>
        )}
      </div>
      {silent ? (
        <button
          type="button"
          className="button button-red mt-3 w-full"
          onClick={() => void room.current?.startAudio()}
        >
          Turn on the sound
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-lg text-lantern">
          {error}
        </p>
      ) : null}
    </div>
  )
}
