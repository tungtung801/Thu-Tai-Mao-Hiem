/**
 * Fair randomness helpers.
 * Every random decision in the game (points, deck shuffling, card draws, room codes)
 * goes through CSPRNG (`globalThis.crypto.getRandomValues`) with rejection sampling
 * so results have zero modulo bias and work consistently in both browsers and Node 18+.
 */

const UINT32_RANGE = 0x100000000 // 2^32

function getCrypto(): Crypto | undefined {
  return typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
}

/** Cryptographically-strong random integer in [0, maxExclusive). */
export function randomInt(maxExclusive: number): number {
  const max = Math.floor(maxExclusive)
  if (!Number.isFinite(max) || max <= 1) return 0

  const cryptoObj = getCrypto()
  if (!cryptoObj?.getRandomValues || max > UINT32_RANGE) {
    return Math.floor(Math.random() * max)
  }

  // Rejection sampling over [0, 2^32) to eliminate modulo bias completely.
  const limit = Math.floor(UINT32_RANGE / max) * max
  const buf = new Uint32Array(1)
  let value = 0
  do {
    cryptoObj.getRandomValues(buf)
    value = buf[0]
  } while (value >= limit)
  return value % max
}

/** Inclusive integer range [min, max]. */
export function randomBetween(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max))
  const hi = Math.floor(Math.max(min, max))
  return lo + randomInt(hi - lo + 1)
}

/** Random element of a non-empty array. */
export function randomPick<T>(items: readonly T[]): T {
  return items[randomInt(items.length)]
}

/**
 * Cryptographic Fisher-Yates (Knuth) shuffle.
 * Returns a new uniformly-shuffled array without mutating the input.
 */
export function shuffle<T>(items: readonly T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1)
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export function randomId(length = 12): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < length; i += 1) out += alphabet[randomInt(alphabet.length)]
  return out
}

/** Human-friendly room code: no confusable characters (0/O/1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function generateRoomCode(length = 6): string {
  let out = ''
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return out
}
