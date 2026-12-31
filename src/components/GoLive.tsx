import { useCallback, useEffect, useRef, useState } from 'react'
import { Room, RoomEvent, Track } from 'livekit-client'
import { getLivePass, PRACTICE, sendUpdate, useNow } from '../lib/api'
import { fileName, forget, leftovers, record } from '../lib/recording'
import { SHOW, SHOW_TEXT, timeLeft } from '../lib/party'
import { useBusy } from '../lib/useBusy'
import { uploadVideo } from '../lib/video'

type Step = 'off' | 'camera' | 'live' | 'saving' | 'posted'
type Take = { take: number; file: Blob }

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Greg streams from his browser, while the same device records. Then the recording is posted. */
export default function GoLive({
  password,
  onLive,
}: {
  password: string
  /** Called when he is on, so the page can show him the goals. */
  onLive: () => void
}) {
  const [step, setStep] = useState<Step>('off')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [starting, setStarting] = useState(false)
  const [sure, setSure] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [trouble, setTrouble] = useState<string | null>(null)
  const [viewers, setViewers] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [progress, setProgress] = useState(0)
  const [takes, setTakes] = useState<Take[]>([])
  const room = useRef<Room | null>(null)
  const recorder = useRef<ReturnType<typeof record> | null>(null)
  const ending = useRef(false)

  useBusy(step === 'live' || step === 'saving')

  useEffect(() => {
    if (!PRACTICE) leftovers().then(setTakes, () => undefined)
  }, [])
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream])
  useEffect(() => {
    if (step !== 'live') return
    const start = Date.now()
    const timer = window.setInterval(() => setSeconds((Date.now() - start) / 1000), 500)
    return () => window.clearInterval(timer)
  }, [step])

  const openCamera = async () => {
    setError(null)
    try {
      setStream(
        await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30, max: 30 },
          },
        }),
      )
      setStep('camera')
    } catch (e) {
      setError(
        (e as Error).name === 'NotAllowedError'
          ? 'The browser may not use the camera. Allow the camera and microphone for this page in its settings, then try again.'
          : 'No camera or microphone was found.',
      )
    }
  }

  const save = useCallback(
    async (take: Take) => {
      if (PRACTICE) {
        setTakes([take])
        setStep('off')
        return
      }
      setStep('saving')
      setError(null)
      setProgress(0)
      try {
        const videoUrl = await uploadVideo(password, take.file, fileName(take.file), setProgress)
        await sendUpdate(password, {
          title: 'Greg read every goal',
          body: 'The whole reading from New Year’s Eve, recorded live.',
          videoUrl,
        })
        await forget(take.take)
        setTakes((prev) => prev.filter((t) => t.take !== take.take))
        setStep('posted')
      } catch (e) {
        setError((e as Error).message)
        setTakes((prev) => [take, ...prev.filter((t) => t.take !== take.take)])
        setStep('off')
      }
    },
    [password],
  )

  const end = useCallback(async () => {
    if (ending.current || !recorder.current) return
    ending.current = true
    setSure(false)
    const take = await recorder.current.stop()
    recorder.current = null
    await room.current?.disconnect()
    room.current = null
    setStream(null)
    await save(take)
  }, [save])

  const start = async () => {
    if (!stream) return
    setStarting(true)
    setError(null)
    setTrouble(null)
    ending.current = false
    const next = new Room()
    const count = () => setViewers(next.remoteParticipants.size)
    next
      .on(RoomEvent.ParticipantConnected, count)
      .on(RoomEvent.ParticipantDisconnected, count)
      .on(RoomEvent.Reconnecting, () => setTrouble('Weak connection. Still recording.'))
      .on(RoomEvent.Reconnected, () => setTrouble(null))
      .on(RoomEvent.Disconnected, () => {
        if (!ending.current) setTrouble('The stream was cut off. Still recording.')
      })
    try {
      const { url, token } = await getLivePass(password)
      await next.connect(url, token)
      const [video] = stream.getVideoTracks()
      const [audio] = stream.getAudioTracks()
      await next.localParticipant.publishTrack(video, {
        source: Track.Source.Camera,
        videoCodec: 'h264',
        videoEncoding: { maxBitrate: 1_200_000, maxFramerate: 30 },
      })
      await next.localParticipant.publishTrack(audio, { source: Track.Source.Microphone })
      count()
      room.current = next
      recorder.current = record(stream, !PRACTICE)
      // A phone call or another app can take the camera away for good.
      video.addEventListener('ended', () => void end())
      setSeconds(0)
      setStep('live')
      onLive()
    } catch (e) {
      void next.disconnect(false)
      setError(`The stream did not start. ${(e as Error).message}`)
    } finally {
      setStarting(false)
    }
  }

  return (
    <section
      id="live"
      className="scroll-mt-4 rounded-lg border border-gold/50 bg-night p-5 text-lg sm:p-6 lg:col-start-2"
    >
      <h2 className="font-display text-3xl text-gold">{PRACTICE ? 'Practice' : 'Go live'}</h2>

      {step === 'off' ? (
        <>
          {PRACTICE ? (
            <p className="mt-3">
              This works like the real thing, but it is not on the front page and nothing is posted.
            </p>
          ) : (
            <>
              <StartsIn />
              <ol className="mt-4 list-decimal space-y-2 pl-6">
                <li>Lean your phone or laptop against something, plugged in, in good light.</li>
                <li>Turn on the camera and allow it. Nobody sees you yet.</li>
                <li>Press “Go live”. You fill the front page, and everybody can watch.</li>
                <li>Read the goals on this same page. Press “Stop” at the end.</li>
              </ol>
              <p className="mt-3">It is recorded, and the recording is posted by itself.</p>
            </>
          )}
          <button type="button" className="button button-red mt-4 w-full" onClick={openCamera}>
            Turn on the camera
          </button>
          <a href={PRACTICE ? '/greg' : '/greg?practice'} className="link mt-4 inline-block">
            {PRACTICE ? 'Leave practice' : 'Practice first'}
          </a>
        </>
      ) : null}
      {step === 'camera' ? (
        <p className="mt-3">Can you see yourself at the bottom? Then press “Go live” there.</p>
      ) : null}
      {step === 'live' ? (
        <p className="mt-3">
          You are on. Read as usual, and keep this page open. Press “Stop” at the bottom when you
          are done.
        </p>
      ) : null}
      {step === 'saving' ? (
        <div className="mt-3" role="status">
          <p>Posting the recording. Keep this page open.</p>
          <progress className="mt-3 h-3 w-full accent-lantern" value={progress} max={100} />
          <p className="lining-nums tabular-nums">{Math.round(progress)}%</p>
        </div>
      ) : null}
      {step === 'posted' ? (
        <p className="mt-3 text-gold" role="status">
          Done! The recording is on the front page.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-4 text-lantern">
          {error}
        </p>
      ) : null}

      {step === 'off' && takes.length ? (
        <ul className="mt-5 space-y-4 border-t border-gold/40 pt-4">
          {takes.map((t) => (
            <Saved
              key={t.take}
              take={t}
              onPost={() => void save(t)}
              onForget={() => {
                void forget(t.take)
                setTakes((prev) => prev.filter((x) => x.take !== t.take))
              }}
            />
          ))}
        </ul>
      ) : null}

      {stream ? (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-gold/60 bg-deep">
          <div
            className={`mx-auto flex max-w-6xl items-center gap-4 ${step === 'live' ? '' : 'flex-wrap'} px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]`}
          >
            <Mirror stream={stream} small={step === 'live'} />
            <div className="min-w-0 flex-1">
              {step === 'live' ? (
                <>
                  <p className="flex items-center gap-2 font-bold lining-nums tabular-nums">
                    <span className="h-3 w-3 animate-pulse rounded-full bg-cinnabar" />
                    {PRACTICE ? 'Practice' : 'Live'} {clock(seconds)}
                  </p>
                  <p className="text-base leading-tight">
                    {trouble ?? `${viewers} ${viewers === 1 ? 'person' : 'people'} watching`}
                  </p>
                </>
              ) : (
                <Level stream={stream} />
              )}
            </div>
            {step === 'live' ? (
              sure ? (
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" className="button button-red px-4" onClick={end}>
                    Yes, stop
                  </button>
                  <button
                    type="button"
                    className="button button-plain px-4"
                    onClick={() => setSure(false)}
                  >
                    Keep going
                  </button>
                </div>
              ) : (
                <button type="button" className="button button-plain" onClick={() => setSure(true)}>
                  Stop
                </button>
              )
            ) : (
              <div className="flex w-full gap-2 sm:w-auto">
                <button
                  type="button"
                  className="button button-red flex-1 px-6"
                  disabled={starting}
                  onClick={start}
                >
                  {starting ? 'Starting…' : 'Go live'}
                </button>
                <button
                  type="button"
                  className="button button-plain px-4"
                  disabled={starting}
                  onClick={() => {
                    setStream(null)
                    setStep('off')
                  }}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  )
}

/** The time everybody expects him. */
function StartsIn() {
  const left = SHOW.getTime() - useNow()
  return (
    <p className="mt-3">
      {left > 0 ? (
        <>
          You are on in{' '}
          <strong className="lining-nums tabular-nums text-gold">{timeLeft(left)}</strong>
        </>
      ) : (
        <strong className="text-gold">It is time! Everybody is waiting.</strong>
      )}
      <span className="block text-base text-silk/80">{SHOW_TEXT}</span>
    </p>
  )
}

/** What the camera sees, the way a mirror shows it. */
function Mirror({ stream, small }: { stream: MediaStream; small: boolean }) {
  return (
    <video
      ref={(v) => {
        if (v && v.srcObject !== stream) v.srcObject = stream
      }}
      autoPlay
      muted
      playsInline
      className={`-scale-x-100 rounded-md bg-black object-cover ${small ? 'h-16 w-14' : 'h-48 w-40 sm:h-44 sm:w-64'}`}
    />
  )
}

/** Shows that the microphone hears him. */
function Level({ stream }: { stream: MediaStream }) {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const context = new AudioContext()
    const meter = context.createAnalyser()
    context.createMediaStreamSource(stream).connect(meter)
    const wave = new Float32Array(meter.fftSize)
    const timer = window.setInterval(() => {
      meter.getFloatTimeDomainData(wave)
      const loud = Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length)
      if (bar.current) bar.current.style.width = `${Math.min(100, loud * 500)}%`
    }, 80)
    return () => {
      window.clearInterval(timer)
      void context.close()
    }
  }, [stream])
  return (
    <>
      <p className="text-base leading-tight">Say something</p>
      <div className="mt-2 h-3 max-w-60 overflow-hidden rounded-full bg-night">
        <div ref={bar} className="h-full rounded-full bg-lantern transition-[width] duration-75" />
      </div>
    </>
  )
}

/** A recording that is on this device only. */
function Saved({
  take,
  onPost,
  onForget,
}: {
  take: Take
  onPost: () => void
  onForget: () => void
}) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    const next = URL.createObjectURL(take.file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [take])
  return (
    <li>
      <p>
        {PRACTICE ? 'Your practice' : 'A recording that is not posted yet'},{' '}
        {Math.max(1, Math.round(take.file.size / 1e6))} MB
      </p>
      <video controls playsInline src={url} className="mt-2 max-h-72 w-full rounded-md bg-black" />
      <div className="mt-3 flex flex-wrap gap-2">
        {PRACTICE ? null : (
          <button type="button" className="button button-red px-4" onClick={onPost}>
            Post it
          </button>
        )}
        <a href={url} download={fileName(take.file)} className="button button-plain px-4">
          Save a copy
        </a>
        <button type="button" className="button button-plain px-4" onClick={onForget}>
          Throw away
        </button>
      </div>
    </li>
  )
}
