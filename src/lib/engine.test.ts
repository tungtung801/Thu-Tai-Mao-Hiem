/**
 * Rule tests for the pure engine — run with `npm test`
 * (no browser, no Supabase: the engine only builds patches).
 */
import * as E from './game-engine'
import { DECK_SIZE } from './cards'
import { createShuffledDeck, roundNumber, type DeckCard, type Player, type Room } from './game-types'

let passed = 0
const fails: string[] = []
const ok = (cond: boolean, label: string) => {
  if (cond) {
    passed += 1
  } else {
    fails.push(label)
    console.error('❌', label)
  }
}

const question = { id: 1, question: 'Thủ đô Việt Nam?', options: ['Đà Nẵng', 'Hà Nội', 'Huế', 'HCM'], correctIndex: 1 }

const baseRoom = (patch: Partial<Room> = {}): Room =>
  ({
    id: 'r1',
    code: 'DEMO01',
    title: 'Test',
    owner_token: 't',
    status: 'playing',
    current_turn_player_id: 'p1',
    active_tile_id: null,
    turn_phase: 'selecting_tile',
    pending_default_points: 0,
    questions_json: {
      title: 't',
      questions: [question, { ...question, id: 2 }, { ...question, id: 3 }, { ...question, id: 4 }],
    },
    opened_tiles: [],
    created_at: '',
    max_players: 30,
    team_count: 2,
    total_rounds: 5,
    question_seconds: 30,
    correct_index: null,
    last_choice: null,
    doubled_for_player: null,
    extra_turn_player_id: null,
    turn_number: 1,
    turns_completed: 0,
    deck: createShuffledDeck(),
    last_card: null,
    run_points: 0,
    notice_text: null,
    notice_tone: null,
    notice_at: null,
    turn_started_at: new Date().toISOString(),
    reveal_at: null,
    ...patch,
  }) as Room

const players = (patch: (p: Player) => Partial<Player> = () => ({})): Player[] =>
  [
    { id: 'p1', name: 'TEAM A', score: 10, turn_order: 0, buffs: [], room_id: 'r1', is_online: true, joined_at: '' },
    { id: 'p2', name: 'TEAM B', score: 4, turn_order: 1, buffs: [], room_id: 'r1', is_online: true, joined_at: '' },
  ].map((p) => ({ ...(p as Player), ...patch(p as Player) }))

/* ---------- turn + phase guards ---------- */
try {
  E.pickTile(baseRoom(), players(), 'p2', 1)
  ok(false, 'non-current player cannot pick a tile')
} catch (err) {
  ok(err instanceof E.IllegalMove, 'non-current player cannot pick a tile')
}
try {
  E.pickTile(baseRoom({ turn_phase: 'answering' }), players(), 'p1', 1)
  ok(false, 'cannot pick while answering')
} catch {
  ok(true, 'cannot pick while answering')
}
try {
  E.pickTile(baseRoom({ opened_tiles: [1] }), players(), 'p1', 1)
  ok(false, 'opened tile cannot be picked twice')
} catch {
  ok(true, 'opened tile cannot be picked twice')
}

const picked = E.pickTile(baseRoom(), players(), 'p1', 1)
ok(picked.room.turn_phase === 'answering', 'pick → answering')
ok(picked.room.active_tile_id === 1, 'pick sets active_tile_id')
ok(picked.room.turn_number === 2, 'pick bumps the turn_number lock')

/* ---------- Rule 4: wrong answer → default = 0, cannot draw, pass turn ---------- */
const wrong = E.answerQuestion(baseRoom({ turn_phase: 'answering', active_tile_id: 1 }), players(), 'p1', 0)
ok(wrong.room.correct_index === 1, 'wrong answer reveals the correct index')
ok(wrong.room.pending_default_points === 0 && wrong.room.run_points === 0, 'wrong answer sets default = 0')
ok(typeof wrong.room.reveal_at === 'string', 'wrong answer sets reveal_at')
ok(wrong.room.opened_tiles?.includes(1) === true, 'wrong answer opens the tile')
try {
  E.finishReveal(
    baseRoom({ turn_phase: 'answering', active_tile_id: 1, reveal_at: new Date(Date.now() + 2000).toISOString() }),
    players(),
  )
  ok(false, 'finishReveal waits for the reveal window')
} catch {
  ok(true, 'finishReveal waits for the reveal window')
}
const advanced = E.finishReveal(
  baseRoom({
    turn_phase: 'answering',
    active_tile_id: 1,
    correct_index: 1,
    opened_tiles: [1],
    reveal_at: new Date(Date.now() - 5000).toISOString(),
  }),
  players(),
)
ok(advanced.room.current_turn_player_id === 'p2', 'reveal advances to the next player')
ok(advanced.room.turns_completed === 1, 'turns_completed increments once per completed turn')
ok(advanced.room.reveal_at === null, 'reveal flag cleared')

/* ---------- Timeout handler ---------- */
const timedOut = E.timeoutQuestion(
  baseRoom({
    turn_phase: 'answering',
    active_tile_id: 1,
    question_seconds: 10,
    turn_started_at: new Date(Date.now() - 15000).toISOString(),
  }),
  players(),
)
ok(timedOut.room.correct_index === 1 && timedOut.room.run_points === 0, 'timeout reveals answer with 0 points')
ok(typeof timedOut.room.reveal_at === 'string', 'timeout sets reveal_at')

/* ---------- Rule 1: correct answer → default = random(1-3), roundPoints = default ---------- */
const right = E.answerQuestion(baseRoom({ turn_phase: 'answering', active_tile_id: 1 }), players(), 'p1', 1)
ok(right.room.turn_phase === 'choosing_risk', 'correct answer → choosing_risk')
const defPts = right.room.pending_default_points ?? 0
ok(defPts >= 1 && defPts <= 3, 'default points are 1-3')
ok(right.room.run_points === defPts, 'roundPoints initialized to default')

/* ---------- Rule 2: An toàn banks roundPoints into team score and ends turn ---------- */
const safe = E.chooseSafe(
  baseRoom({ turn_phase: 'choosing_risk', active_tile_id: 1, pending_default_points: 3, run_points: 3, opened_tiles: [1] }),
  players(),
  'p1',
)
ok(safe.players[0].score === 13, 'An toàn adds roundPoints (3) to team score (10 → 13)')
ok(safe.room.current_turn_player_id === 'p2', 'An toàn ends the turn')
ok(safe.room.turns_completed === 1, 'An toàn increments turns_completed')

/* ---------- Rule 3: Mạo hiểm draws 1 card immediately from finite deck ---------- */
const fixedDeck: DeckCard[] = [
  { kind: 'points', value: 7 },
  { kind: 'double' },
  { kind: 'trapHalf', value: 4 },
  { kind: 'trapHalf', value: 5 },
  { kind: 'trapZero' },
]

// 3a. First click Mạo hiểm draws Lá 1-9 (+7): roundPoints 2 → 9
const r1 = E.chooseRisky(
  baseRoom({
    turn_phase: 'choosing_risk',
    active_tile_id: 1,
    pending_default_points: 2,
    run_points: 2,
    opened_tiles: [1],
    deck: fixedDeck,
  }),
  players(),
  'p1',
)
ok(r1.room.turn_phase === 'drawing_card', 'Mạo hiểm enters drawing_card')
ok(r1.room.last_card?.kind === 'points' && r1.room.last_card?.value === 7, 'draws top card (+7)')
ok(r1.room.run_points === 9, 'Lá 1-9: roundPoints = 2 + 7 = 9')
ok(r1.room.deck?.length === 4, 'finite deck shrinks by 1')

// 3b. Draw Lá Buff (×2): roundPoints 9 → 18
const r2 = E.drawCard(
  baseRoom({ turn_phase: 'drawing_card', active_tile_id: 1, run_points: 9, opened_tiles: [1], deck: r1.room.deck }),
  players(),
  'p1',
)
ok(r2.room.last_card?.kind === 'double', 'draws Buff x2')
ok(r2.room.last_card?.prevPoints === 9, 'records prevPoints for UI')
ok(r2.room.run_points === 18, 'Lá Buff: roundPoints = 9 * 2 = 18')
ok(r2.room.turn_phase === 'drawing_card', 'stays in drawing_card after Buff')

// 3c. Draw Lá Trap (-4): roundPoints 18 → 14, still allowed to draw again
const r3 = E.drawCard(
  baseRoom({ turn_phase: 'drawing_card', active_tile_id: 1, run_points: 18, opened_tiles: [1], deck: r2.room.deck }),
  players(),
  'p1',
)
ok(r3.room.last_card?.kind === 'trapHalf' && r3.room.last_card?.value === 4, 'draws Trap -4')
ok(r3.room.run_points === 14, 'Lá Trap: roundPoints = 18 - 4 = 14')
ok(r3.room.turn_phase === 'drawing_card', 'Lá Trap allows continuing to draw')

// 3c-clamp. Trap clamps at 0 (never negative): roundPoints 2 - 5 → 0
const r3Clamp = E.drawCard(
  baseRoom({
    turn_phase: 'drawing_card',
    active_tile_id: 1,
    run_points: 2,
    opened_tiles: [1],
    deck: [{ kind: 'trapHalf', value: 5 }],
  }),
  players(),
  'p1',
)
ok(r3Clamp.room.run_points === 0, 'Lá Trap clamps roundPoints at 0 (max(0, 2 - 5) = 0)')
ok(r3Clamp.room.turn_phase === 'drawing_card', 'clamped Trap still allows continuing or stopping')

// 3d. Stop & bank after Mạo hiểm: team score 10 + 14 = 24
const banked = E.stopRun(
  baseRoom({ turn_phase: 'drawing_card', active_tile_id: 1, run_points: 14, opened_tiles: [1] }),
  players(),
  'p1',
)
ok(banked.players[0].score === 24, 'stopRun banks roundPoints into team score (10 + 14 = 24)')
ok(banked.room.current_turn_player_id === 'p2', 'stopRun passes turn to next player')

// 3e. Draw Lá Bom: roundPoints = 0, team score untouched, turn ends immediately
const bomb = E.drawCard(
  baseRoom({
    turn_phase: 'drawing_card',
    active_tile_id: 1,
    run_points: 14,
    opened_tiles: [1],
    deck: [{ kind: 'trapZero' }],
  }),
  players(),
  'p1',
)
ok(bomb.room.last_card?.kind === 'trapZero', 'draws Bom')
ok(bomb.room.last_card?.value === 14 && bomb.room.last_card?.playerName === 'TEAM A', 'Bom preserves lost roundPoints & playerName')
ok(bomb.room.run_points === 0, 'Bom resets roundPoints to 0')
ok(bomb.players.length === 0, 'Bom does NOT wipe team total score')
ok(bomb.room.current_turn_player_id === 'p2', 'Bom immediately passes turn to next team')
ok(bomb.room.turn_phase === 'selecting_tile', 'Bom moves next team to selecting_tile')

/* ---------- Finite Deck composition & auto-reshuffle ---------- */
const freshDeck = createShuffledDeck()
ok(freshDeck.length === DECK_SIZE, `shuffled deck has exactly ${DECK_SIZE} cards`)
ok(freshDeck.filter((c) => c.kind === 'points').length === 11, '11 point cards in deck')
ok(freshDeck.filter((c) => c.kind === 'double').length === 2, '2 buff cards in deck')
ok(freshDeck.filter((c) => c.kind === 'shield').length === 1, '1 shield card in deck')
ok(freshDeck.filter((c) => c.kind === 'trapHalf').length === 2, '2 trap cards in deck')
ok(freshDeck.filter((c) => c.kind === 'halve').length === 1, '1 halve card in deck')
ok(freshDeck.filter((c) => c.kind === 'trapZero').length === 3, '3 bomb cards in deck')
ok(
  freshDeck.filter((c) => c.kind === 'points').every((c) => (c.value ?? 0) >= 1 && (c.value ?? 0) <= 9),
  'all point cards in 1..9',
)
ok(
  freshDeck.filter((c) => c.kind === 'trapHalf').every((c) => (c.value ?? 0) >= 1 && (c.value ?? 0) <= 5),
  'all trap cards in 1..5',
)

// Auto-reshuffle when deck is empty
const reshuffledDraw = E.drawCard(
  baseRoom({ turn_phase: 'drawing_card', active_tile_id: 1, run_points: 3, opened_tiles: [1], deck: [] }),
  players(),
  'p1',
)
ok(reshuffledDraw.room.deck?.length === DECK_SIZE - 1, `empty deck auto-reshuffles (${DECK_SIZE - 1} left after draw)`)

/* ---------- Round counting ---------- */
ok(roundNumber(baseRoom({ turns_completed: 0, team_count: 2 }), 2) === 1, 'round 1 at 0 completed turns')
ok(roundNumber(baseRoom({ turns_completed: 1, team_count: 2 }), 2) === 1, 'still round 1 after 1 turn of 2 teams')
ok(roundNumber(baseRoom({ turns_completed: 2, team_count: 2 }), 2) === 2, 'round 2 after 2 turns of 2 teams')

/* ---------- Owner controls ---------- */
const started = E.startGame(baseRoom({ status: 'waiting', opened_tiles: [] }), players())
ok(started.room.status === 'playing' && started.room.current_turn_player_id === 'p1', 'start game seats first player')
ok(started.room.deck?.length === DECK_SIZE, 'startGame deals fresh shuffled deck')
ok(started.room.turns_completed === 0, 'startGame resets turns_completed')

const forced = E.forceNextTurn(baseRoom({ reveal_at: new Date().toISOString() }), players())
ok(forced.room.current_turn_player_id === 'p2' && forced.room.reveal_at === null, 'forceNextTurn clears reveal_at')

const closedLast = E.closeTile(baseRoom({ active_tile_id: 4, opened_tiles: [1, 2, 3] }))
ok(closedLast.room.status === 'finished' && closedLast.room.turn_phase === 'game_over', 'closeTile finishes game on last tile')

console.log(`\n${fails.length === 0 ? '✅' : '❌'} ${passed} assertions passed${fails.length ? `, ${fails.length} failed` : ''}`)
if (fails.length) process.exit(1)
