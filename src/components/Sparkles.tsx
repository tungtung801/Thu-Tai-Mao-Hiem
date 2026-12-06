import { useMemo } from 'react'

type SparkleKind = 'star' | 'bolt' | 'spark' | 'heart'

const COLORS: Record<SparkleKind, string[]> = {
  star: ['#ffd964', '#ff67e0', '#c4b5fd', '#ffe89b'],
  bolt: ['#ffe14d', '#ff8ef0', '#a78bfa'],
  spark: ['#ffffff', '#ffe89b', '#ffd1f7'],
  heart: ['#ff8ef0', '#ff67e0'],
}

function StarShape({ kind, color, size }: { kind: SparkleKind; color: string; size: number }) {
  if (kind === 'bolt') {
    return (
      <svg width={size} height={size * 1.5} viewBox="0 0 24 36" fill="none">
        <path
          d="M16 1 3 20h7l-2 15L21 14h-8l3-13Z"
          fill={color}
          stroke="rgba(120,40,180,0.65)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (kind === 'spark') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <path d="M12 0c1.2 7 5 10.8 12 12-7 1.2-10.8 5-12 12-1.2-7-5-10.8-12-12C7 10.8 10.8 7 12 0Z" fill={color} />
      </svg>
    )
  }
  if (kind === 'heart') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
        <path d="M12 21s-9-5.5-9-11.3A5 5 0 0 1 12 6a5 5 0 0 1 9 3.7C21 15.5 12 21 12 21Z" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="M12 1.5 15 9l7.5.6-5.7 4.9 1.8 7.3L12 17.7 5.4 21.8l1.8-7.3L1.5 9.6 9 9l3-7.5Z"
        fill={color}
        stroke="rgba(90,30,150,0.55)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Decorative floating stars / lightning bolts used across screens (Hình 1, 2, 3). */
export function Sparkles({ count = 10, seed = 7 }: { count?: number; seed?: number }) {
  const items = useMemo(() => {
    // deterministic pseudo-random layout so renders don't jump around
    let s = seed
    const rnd = () => {
      s = (s * 9301 + 49297) % 233280
      return s / 233280
    }
    const kinds: SparkleKind[] = ['star', 'star', 'spark', 'bolt', 'star', 'spark', 'heart']
    return Array.from({ length: count }, (_, i) => {
      const kind = kinds[Math.floor(rnd() * kinds.length)]
      return {
        id: i,
        kind,
        top: `${6 + rnd() * 88}%`,
        left: `${2 + rnd() * 96}%`,
        size: 10 + Math.round(rnd() * 16),
        delay: `${(rnd() * 4).toFixed(2)}s`,
        duration: `${(3 + rnd() * 4).toFixed(2)}s`,
        color: COLORS[kind][Math.floor(rnd() * COLORS[kind].length)],
        slow: rnd() > 0.6,
      }
    })
  }, [count, seed])

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {items.map((item) => (
        <div
          key={item.id}
          className={item.slow ? 'absolute animate-floaty-slow' : 'absolute animate-floaty'}
          style={{
            top: item.top,
            left: item.left,
            animationDelay: item.delay,
            animationDuration: item.duration,
            willChange: 'transform',
          }}
        >
          <StarShape kind={item.kind} color={item.color} size={item.size} />
        </div>
      ))}
    </div>
  )
}
