import { useState } from 'react'

/** Plays an uploaded video file, or a YouTube link if Greg pasted one. */
export default function GregVideo({ url }: { url: string }) {
  /** The address that failed, so a new video gets a fresh try. */
  const [failed, setFailed] = useState<string | null>(null)
  const youtube =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(
      url,
    )?.[1]
  if (youtube) {
    return (
      <iframe
        className="aspect-video w-full rounded-lg"
        src={`https://www.youtube-nocookie.com/embed/${youtube}`}
        title="Greg reads the goals"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    )
  }
  if (failed === url) {
    return (
      <div className="rounded-lg border border-gold/50 bg-night p-6 text-lg" role="status">
        <p className="font-display text-3xl text-gold">The replay is taking a cat nap</p>
        <p className="mt-3">
          The recording is safe, but it cannot play right now. Please come back a little later.
        </p>
        <button type="button" className="button button-plain mt-5" onClick={() => setFailed(null)}>
          Try again
        </button>
      </div>
    )
  }
  // Nothing loads before somebody presses play: the free storage sends only 10 GB a month.
  return (
    <video
      controls
      playsInline
      preload="none"
      poster="/art/tapestry-gate.webp"
      src={url}
      onError={() => setFailed(url)}
      className="aspect-video max-h-[75vh] w-full rounded-lg bg-black"
    />
  )
}
