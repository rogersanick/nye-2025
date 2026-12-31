/** Plays an uploaded video file, or a YouTube link if Greg pasted one. */
export default function GregVideo({ url }: { url: string }) {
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
  return (
    <div>
      <video
        controls
        playsInline
        preload="metadata"
        src={url}
        className="max-h-[75vh] w-full rounded-lg bg-black"
      />
      <a href={url} className="link mt-2 inline-block text-base" target="_blank" rel="noreferrer">
        Video not playing? Open it here
      </a>
    </div>
  )
}
