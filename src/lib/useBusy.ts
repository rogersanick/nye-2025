import { useEffect } from 'react'

/** While busy, keeps the screen awake and warns before the page is closed. */
export function useBusy(busy: boolean) {
  useEffect(() => {
    if (!busy) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    let lock: WakeLockSentinel | undefined
    let done = false
    // The browser lets go of the lock whenever the page is hidden.
    const hold = async () => {
      if (document.visibilityState !== 'visible') return
      const next = await navigator.wakeLock?.request('screen').catch(() => undefined)
      if (done) void next?.release()
      else lock = next
    }
    void hold()
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', hold)
    return () => {
      done = true
      window.removeEventListener('beforeunload', warn)
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [busy])
}
