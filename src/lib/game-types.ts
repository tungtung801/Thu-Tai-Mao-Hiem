import type { CardKind } from './cards'
import { CARD_META, CARD_ORDER } from './cards'
import { randomBetween, randomInt, shuffle } from './random'

/* ================================================================== *
 * Domain types — mirror `supabase_schema.sql` exactly.
 *
 *   rooms   : id code owner_token status current_turn_player_id
 *             active_tile_id turn_phase pending_default_points
 *             questions_json opened_tiles deck turns_completed created_at (+ config cols)
 *   players : id room_id name score turn_order buffs is_online joined_at
 *   game_logs: audit trail powering the realtime toasts
 * ================================================================== */

export type RoomStatus = 'waiting' | 'playing' | 'finished'

/** Values of `rooms.turn_phase` — enforced by a CHECK constraint in SQL. */
export type TurnPhase =
  | 'selecting_tile'
  | 'answering'
  | 'choosing_risk'
  | 'drawing_card'
  | 'stealing'
  | 'game_over'

export interface Question {
  id: number | string
  question: string
  options: string[]
  correctIndex: number
  explanation?: string
}

export interface StealState {
  tileId: number
  buzzStartedAt: string
  queue: string[]
  failedIds: string[]
  activeResponderId: string | null
}

export interface RoundMeta {
  /** Consecutive pick-timeout count per player in the current Round (reset on new Round) */
  pickTimeouts: Record<string, number>
  /** Players removed by Host from the current Round after 2 consecutive pick timeouts (restored next Round) */
  excludedPlayerIds: string[]
  /** Players who already completed their regular turn in the current Round */
  actedPlayerIds: string[]
  /** Active leftover "Câu hỏi cướp" state, or null during normal turns */
  steal: StealState | null
}

export interface QuestionSet {
  title: string
  questions: Question[]
  /** Whether play-by-round mode is enabled (stored inside questions_json for zero-migration compatibility) */
  playByRound?: boolean
  /** Number of questions answered per round before advancing to the next round */
  questionsPerRound?: number
  /** Per-round runtime metadata (pick timeouts, exclusions, leftover steal state) */
  roundMeta?: RoundMeta
}

export const PICK_TIMEOUT_SECONDS = 15
export const STEAL_BUZZ_SECONDS = 15
export const STEAL_ANSWER_SECONDS = 15
export const MAX_CONSECUTIVE_PICK_TIMEOUTS = 2

export const emptyRoundMeta = (): RoundMeta => ({
  pickTimeouts: {},
  excludedPlayerIds: [],
  actedPlayerIds: [],
  steal: null,
})

export function getRoundMeta(room: Pick<Room, 'questions_json'>): RoundMeta {
  const raw = room.questions_json?.roundMeta
  if (!raw) return emptyRoundMeta()
  return {
    pickTimeouts: raw.pickTimeouts && typeof raw.pickTimeouts === 'object' ? { ...raw.pickTimeouts } : {},
    excludedPlayerIds: Array.isArray(raw.excludedPlayerIds) ? [...raw.excludedPlayerIds] : [],
    actedPlayerIds: Array.isArray(raw.actedPlayerIds) ? [...raw.actedPlayerIds] : [],
    steal: raw.steal
      ? {
          tileId: Number(raw.steal.tileId),
          buzzStartedAt: String(raw.steal.buzzStartedAt ?? ''),
          queue: Array.isArray(raw.steal.queue) ? [...raw.steal.queue] : [],
          failedIds: Array.isArray(raw.steal.failedIds) ? [...raw.steal.failedIds] : [],
          activeResponderId: raw.steal.activeResponderId ?? null,
        }
      : null,
  }
}

export function withRoundMeta(room: Pick<Room, 'questions_json'>, meta: RoundMeta): QuestionSet {
  return {
    ...room.questions_json,
    roundMeta: meta,
  }
}

/** Stored in `players.buffs` (jsonb) — kept for schema compatibility. */
export type BuffKind = 'shield' | 'double' | 'extraTurn'
export type Buffs = BuffKind[]

export type CardTone = 'gold' | 'pink' | 'green' | 'purple' | 'red' | 'redDark' | 'blue'

/** Compact card entry stored inside `rooms.deck` (jsonb). */
export interface DeckCard {
  kind: 'points' | 'double' | 'shield' | 'trapHalf' | 'halve' | 'trapZero'
  /** For `points`: 1..9. For `trapHalf`: 1..5 penalty. Omitted for `double` / `trapZero`. */
  value?: number
}

export interface DrawnCard {
  id: string
  kind: CardKind
  label: string
  emoji: string
  tone: CardTone
  /** Points gained (1..9), trap penalty (1..5), or lost roundPoints on bomb */
  value?: number
  /** Round points before this card was applied (for accurate UI display) */
  prevPoints?: number
  /** Name of the player who drew this card (survives turn advance on bomb) */
  playerName?: string
  blocked?: boolean
  /** 1-based draw count in the current turn (max 3 per turn) */
  drawCount?: number
  note?: string
  at: number
}

export const MAX_DRAWS_PER_TURN = 3

export interface Player {
  id: string
  room_id: string
  name: string
  score: number
  turn_order: number
  buffs: Buffs
  is_online: boolean
  joined_at: string
  /** transient UI flag, never persisted */
  connected?: boolean
}

export type PlayerRow = Player

export interface LogEntry {
  id: string
  room_id: string
  player_id: string | null
  player_name: string | null
  action: string
  message: string
  tone: 'good' | 'bad' | 'info' | 'gold'
  created_at: string
}

export interface Room {
  id: string
  code: string
  title: string
  owner_token: string
  status: RoomStatus
  current_turn_player_id: string | null
  active_tile_id: number | null
  turn_phase: TurnPhase
  pending_default_points: number
  questions_json: QuestionSet
  opened_tiles: number[]
  created_at: string

  /* configuration columns */
  max_players: number
  team_count: number
  total_rounds: number
  question_seconds: number

  /* turn bookkeeping (kept in extra columns so the UI never guesses) */
  correct_index: number | null
  last_choice: 'safe' | 'risky' | null
  doubled_for_player: string | null
  extra_turn_player_id: string | null
  /** optimistic concurrency lock (bumped on every state transition) */
  turn_number: number
  /** actual completed turns (used to compute ROUND accurately) */
  turns_completed: number
  /** remaining finite shuffled deck for the Mạo hiểm phase */
  deck: DeckCard[]
  last_card: DrawnCard | null
  /** current roundPoints being accumulated in this turn */
  run_points: number
  notice_text: string | null
  notice_tone: 'good' | 'bad' | 'info' | 'gold' | null
  notice_at: string | null
  turn_started_at: string
  /** when the correct answer stops being revealed and the turn advances */
  reveal_at: string | null
}

/* ------------------------------------------------------------------ *
 * Buff helpers — kept for backward compatibility
 * ------------------------------------------------------------------ */

export const emptyBuffs = (): Buffs => []
export const normalizeBuffs = (raw: unknown): Buffs => {
  const list = Array.isArray(raw) ? raw : []
  return list.filter((b): b is BuffKind => b === 'shield' || b === 'double' || b === 'extraTurn')
}
export const countBuff = (buffs: Buffs | undefined, kind: BuffKind) =>
  (buffs ?? []).filter((b) => b === kind).length
export const addBuff = (buffs: Buffs, kind: BuffKind): Buffs => [...buffs, kind]
export const consumeBuff = (buffs: Buffs, kind: BuffKind): Buffs => {
  const idx = buffs.indexOf(kind)
  if (idx === -1) return buffs
  return [...buffs.slice(0, idx), ...buffs.slice(idx + 1)]
}
export const BUFF_LABEL: Record<BuffKind, string> = {
  shield: 'Khiên',
  double: 'x2',
  extraTurn: 'Thêm lượt',
}

/* ------------------------------------------------------------------ *
 * Randomness & Finite Shuffled Deck (Fisher-Yates via CSPRNG)
 * ------------------------------------------------------------------ */

/** Points a correct answer is worth: random(1..3). */
export const rollAnswerPoints = () => randomBetween(1, 3)

/** Trap penalty: random(1..5). */
export const rollTrapPenalty = () => randomBetween(1, 5)

const POINT_DRAW_TABLE: Array<[value: number, weight: number]> = [
  [1, 20],
  [2, 19],
  [3, 18],
  [4, 16],
  [5, 14],
  [6, 7],
  [7, 5],
  [8, 4],
  [9, 3],
]

export function rollCardValue(): number {
  const total = POINT_DRAW_TABLE.reduce((s, [, w]) => s + w, 0)
  let ticket = randomInt(total)
  for (const [value, weight] of POINT_DRAW_TABLE) {
    ticket -= weight
    if (ticket < 0) return value
  }
  return 1
}

/**
 * Compute dynamic deck composition from player count:
 *   N = clamp(playerCount + 10, 20, 50)
 *   - Buff x2 (10%), Khiên (5%), Bẫy 1-5 (10%), Chia đôi (5%), Bom (15%)
 *   - Remainder goes to Lá Điểm 1-9 (55% target) so total === N exactly.
 * Verified:
 *   10 players -> N=20: Điểm 11, Buff 2, Khiên 1, Bẫy 2, Chia đôi 1, Bom 3
 *   20 players -> N=30: Điểm 17, Buff 3, Khiên 2, Bẫy 3, Chia đôi 1, Bom 4
 *   30 players -> N=40: Điểm 22, Buff 4, Khiên 2, Bẫy 4, Chia đôi 2, Bom 6
 */
export function getDeckComposition(playerCount = 10): Record<DeckCard['kind'], number> {
  const n = Math.max(20, Math.min(50, Math.floor(playerCount) + 10))
  const doubleCount = Math.round(n * 0.1)
  const shieldCount = Math.round(n * 0.05)
  const trapHalfCount = Math.round(n * 0.1)
  const halveCount = Math.floor(n * 0.05)
  const trapZeroCount = Math.floor(n * 0.15)
  const pointsCount = Math.max(1, n - (doubleCount + shieldCount + trapHalfCount + halveCount + trapZeroCount))
  return {
    points: pointsCount,
    double: doubleCount,
    shield: shieldCount,
    trapHalf: trapHalfCount,
    halve: halveCount,
    trapZero: trapZeroCount,
  }
}

/** Build a fresh dynamically-sized deck and shuffle it uniformly with Fisher-Yates. */
export function createShuffledDeck(playerCount = 10): DeckCard[] {
  const counts = getDeckComposition(playerCount)
  const cards: DeckCard[] = []
  for (const kind of CARD_ORDER) {
    if (
      kind !== 'points' &&
      kind !== 'double' &&
      kind !== 'shield' &&
      kind !== 'trapHalf' &&
      kind !== 'halve' &&
      kind !== 'trapZero'
    ) {
      continue
    }
    const count = counts[kind] ?? 0
    for (let i = 0; i < count; i += 1) {
      if (kind === 'points') {
        cards.push({ kind: 'points', value: rollCardValue() })
      } else if (kind === 'trapHalf') {
        cards.push({ kind: 'trapHalf', value: rollTrapPenalty() })
      } else {
        cards.push({ kind })
      }
    }
  }
  return shuffle(cards)
}

export function normalizeDeck(raw: unknown): DeckCard[] {
  if (!Array.isArray(raw)) return []
  const valid: DeckCard[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    const kind = obj.kind
    if (kind === 'points' || kind === 'double' || kind === 'shield' || kind === 'trapHalf' || kind === 'halve' || kind === 'trapZero') {
      const value = typeof obj.value === 'number' && Number.isFinite(obj.value) ? obj.value : undefined
      valid.push(value !== undefined ? { kind, value } : { kind })
    }
  }
  return valid
}

/** Draw the top card from a finite deck (auto-reshuffling a fresh deck sized to playerCount if empty). */
export function drawFromDeck(currentDeck: DeckCard[] | undefined, playerCount = 10): {
  card: DrawnCard
  remainingDeck: DeckCard[]
  reshuffled: boolean
} {
  const hasCards = Array.isArray(currentDeck) && currentDeck.length > 0
  const source = hasCards ? [...currentDeck] : createShuffledDeck(playerCount)
  const picked = source.shift() as DeckCard
  const meta = CARD_META[picked.kind]
  const card: DrawnCard = {
    id: `c${randomInt(1e9).toString(36)}`,
    kind: picked.kind,
    label: meta.label,
    emoji: meta.emoji,
    tone: meta.tone,
    at: Date.now(),
  }
  if (picked.kind === 'points') {
    card.value = picked.value ?? rollCardValue()
  } else if (picked.kind === 'trapHalf') {
    card.value = picked.value ?? rollTrapPenalty()
  }
  return { card, remainingDeck: source, reshuffled: !hasCards }
}

/** Weighted card draw fallback (kept for utility compatibility). */
export function rollCardKind(): CardKind {
  const total = CARD_ORDER.reduce((sum, kind) => sum + CARD_META[kind].weight, 0)
  let ticket = randomInt(total)
  for (const kind of CARD_ORDER) {
    ticket -= CARD_META[kind].weight
    if (ticket < 0) return kind
  }
  return 'points'
}

export function rollCard(): DrawnCard {
  const kind = rollCardKind()
  const meta = CARD_META[kind]
  const card: DrawnCard = {
    id: `c${randomInt(1e9).toString(36)}`,
    kind,
    label: meta.label,
    emoji: meta.emoji,
    tone: meta.tone,
    at: Date.now(),
  }
  if (kind === 'points') card.value = rollCardValue()
  if (kind === 'trapHalf') card.value = rollTrapPenalty()
  return card
}

/* ------------------------------------------------------------------ *
 * Small helpers
 * ------------------------------------------------------------------ */

export const questionCount = (room: Pick<Room, 'questions_json'>) =>
  room.questions_json?.questions?.length ?? 0

export const totalTiles = (room: Pick<Room, 'questions_json'>) => questionCount(room)

/** Tiles render as "Câu 1..N" — tileId is 1-based index into questions array. */
export const getQuestion = (
  room: Pick<Room, 'questions_json'>,
  tileId: number | string | null,
): Question | undefined => {
  if (tileId === null) return undefined
  const idx = Number(tileId) - 1
  if (Number.isInteger(idx) && idx >= 0 && idx < room.questions_json.questions.length) {
    return room.questions_json.questions[idx]
  }
  return room.questions_json.questions.find((q) => String(q.id) === String(tileId))
}

/** Tiles render as "Câu 1..N" — the tile id IS the question index + 1. */
export const tileIdForQuestion = (index: number) => index + 1

export const orderedPlayers = (players: Player[]) =>
  [...players].sort((a, b) => a.turn_order - b.turn_order || a.joined_at.localeCompare(b.joined_at))

export function nextPlayer(players: Player[], currentId: string | null): Player | null {
  const ordered = orderedPlayers(players)
  if (ordered.length === 0) return null
  const idx = ordered.findIndex((p) => p.id === currentId)
  if (idx === -1) return ordered[0]
  return ordered[(idx + 1) % ordered.length]
}

export const leaderboard = (players: Player[]) =>
  [...players].sort((a, b) => b.score - a.score || a.turn_order - b.turn_order)

/** True when the room is configured to play in explicit rounds. */
export const isPlayByRound = (room: Pick<Room, 'total_rounds' | 'questions_json'>): boolean => {
  if (typeof room.questions_json?.playByRound === 'boolean') {
    return room.questions_json.playByRound && room.total_rounds > 0
  }
  return room.total_rounds > 0
}

/** Configured number of questions per round (falls back to playerCount / team_count for legacy rooms). */
export const getQuestionsPerRound = (
  room: Pick<Room, 'questions_json' | 'team_count'>,
  playerCount?: number,
): number => {
  const configured = Number(room.questions_json?.questionsPerRound ?? 0)
  if (Number.isFinite(configured) && configured >= 1) return Math.floor(configured)
  return Math.max(1, playerCount && playerCount > 0 ? playerCount : room.team_count || 1)
}

/**
 * Accurate 1-based round number:
 * Advances from Round R to Round R+1 strictly after answering all N configured questions in Round R.
 */
export const roundNumber = (
  room: Pick<Room, 'total_rounds' | 'turns_completed' | 'team_count' | 'questions_json'>,
  playerCount?: number,
) => {
  const perRound = getQuestionsPerRound(room, playerCount)
  const completed = Math.max(0, room.turns_completed ?? 0)
  const current = Math.floor(completed / perRound) + 1
  return room.total_rounds > 0 ? Math.min(room.total_rounds, current) : current
}

/** Tile IDs belonging to the current Round (or all tiles when Play-by-Round is OFF). */
export function getCurrentRoundTiles(
  room: Pick<Room, 'total_rounds' | 'turns_completed' | 'team_count' | 'questions_json'>,
  playerCount?: number,
): number[] {
  const total = questionCount(room)
  if (!isPlayByRound(room)) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }
  const perRound = getQuestionsPerRound(room, playerCount)
  const curRound = roundNumber(room, playerCount)
  const startTile = (curRound - 1) * perRound + 1
  const endTile = Math.min(total, curRound * perRound)
  if (endTile < startTile) return []
  return Array.from({ length: endTile - startTile + 1 }, (_, i) => startTile + i)
}
