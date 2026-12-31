/**
 * Greg's device records while he streams. Every few seconds go into the browser's own database at
 * once, so a crash or an empty battery loses almost nothing: the recording is still there when he
 * opens the page again.
 */
type Piece = { take: number; type: string; data: Blob | ArrayBuffer }

const open = new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('greg-recordings', 1)
  request.onupgradeneeded = () =>
    request.result.createObjectStore('pieces', { autoIncrement: true }).createIndex('take', 'take')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
// Private windows may refuse. Then pieces stay in memory only.
open.catch(() => undefined)

function run<T>(mode: IDBTransactionMode, ask: (store: IDBObjectStore) => IDBRequest<T>) {
  return open.then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const request = ask(db.transaction('pieces', mode).objectStore('pieces'))
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      }),
  )
}

/** Recordings that were never posted or thrown away, oldest first. */
export async function leftovers(): Promise<{ take: number; file: Blob }[]> {
  const pieces = await run<Piece[]>('readonly', (s) => s.getAll()).catch(() => [])
  const takes = [...new Set(pieces.map((p) => p.take))]
  return takes.map((take) => {
    const mine = pieces.filter((p) => p.take === take)
    return {
      take,
      file: new Blob(
        mine.map((p) => p.data),
        { type: mine[0].type },
      ),
    }
  })
}

export async function forget(take: number) {
  const keys = await run('readonly', (s) => s.index('take').getAllKeys(take)).catch(() => [])
  for (const key of keys) await run('readwrite', (s) => s.delete(key))
}

/** MP4 plays everywhere. Older browsers can only record WebM. */
const TYPES = [
  'video/mp4;codecs=avc1.42E01F,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp8,opus',
  'video/webm',
]

/** With `keep`, the recording survives a crash or a closed page. */
export function record(stream: MediaStream, keep: boolean) {
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t))
  const recorder = new MediaRecorder(stream, {
    mimeType: type,
    // About 6.5 MB a minute, so even two hours fit.
    videoBitsPerSecond: 800_000,
    audioBitsPerSecond: 64_000,
  })
  const take = Date.now()
  const pieces: Blob[] = []
  let saving = Promise.resolve()
  recorder.ondataavailable = ({ data }) => {
    if (!data.size) return
    pieces.push(data)
    if (!keep) return
    const add = (piece: Blob | ArrayBuffer) =>
      run('readwrite', (s) => s.add({ take, type: recorder.mimeType, data: piece }))
    // Private windows in Safari do not take blobs.
    saving = saving.then(() =>
      add(data)
        .catch(async () => add(await data.arrayBuffer()))
        .then(
          () => undefined,
          () => undefined,
        ),
    )
  }
  const done = new Promise<{ take: number; file: Blob }>((resolve) => {
    recorder.onstop = () =>
      resolve({ take, file: new Blob(pieces, { type: recorder.mimeType || type }) })
  })
  recorder.start(4000)
  return {
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop()
      return done
    },
  }
}

export const fileName = (file: Blob) =>
  `greg-reads-the-goals.${file.type.includes('webm') ? 'webm' : 'mp4'}`
