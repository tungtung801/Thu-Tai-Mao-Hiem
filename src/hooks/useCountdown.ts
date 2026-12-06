import { useEffect, useState } from 'react'

/**
 * Shared countdown. Every client derives the remaining seconds from the same
 * `rooms.turn_started_at` timestamp, so players and owner stay in sync without
 * a timer row in Postgres.
 */
export function useCountdown(active: boolean, seconds: number, startedAt: string | number | null): number {
  const startMs = startedAt ? (typeof startedAt === 'number' ? startedAt : new Date(startedAt).getTime()) : 0

  const compute = () => {
    if (!active || !startMs) return seconds
    const elapsed = Math.floor((Date.now() - startMs) / 1000)
    return Math.max(0, seconds - elapsed)
  }

  const [remaining, setRemaining] = useState(compute)

  useEffect(() => {
    setRemaining(compute())
    if (!active) return
    const id = window.setInterval(() => setRemaining(compute()), 500)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, seconds, startMs])

  return remaining
}

/** Live wall-clock used by the header timer in the gameplay mockup. */
export function useElapsedClock(startedAt: string | null) {
  const startMs = startedAt ? new Date(startedAt).getTime() : null
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  if (!startMs) return '00:00'
  const total = Math.max(0, Math.floor((now - startMs) / 1000))
  const mm = String(Math.floor(total / 60)).padStart(2, '0')
  const ss = String(total % 60).padStart(2, '0')
  return `${mm}:${ss}`
}
