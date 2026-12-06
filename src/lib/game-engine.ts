import type {
  Buffs,
  DeckCard,
  DrawnCard,
  Player,
  Room,
  TurnPhase,
} from './game-types'
import {
  addBuff,
  consumeBuff,
  countBuff,
  createShuffledDeck,
  drawFromDeck,
  getQuestion,
  getQuestionsPerRound,
  isPlayByRound,
  isRoundTransition,
  nextPlayer,
  rollAnswerPoints,
  rollTrapPenalty,
} from './game-types'

/* ================================================================== *
 * Pure game engine — 4-rule Push-Your-Luck + Fisher-Yates Deck
 *
 *   1. Trả lời đúng → default = random(1-3), accumulated = 0, roundPoints = default
 *   2. Chọn An toàn → cộng roundPoints vào tổng team, kết thúc lượt
 *   3. Chọn Mạo hiểm → rút 1 lá từ bộ bài đã xào (Fisher-Yates):
 *        • Lá 1-9:       roundPoints += value, được rút tiếp hoặc chốt
 *        • Lá Buff (x2): roundPoints *= 2, được rút tiếp hoặc chốt
 *        • Lá Trap 1-5:  roundPoints = max(0, roundPoints - value), được rút tiếp hoặc chốt
 *        • Lá Bom (Nổ):  roundPoints = 0, kết thúc lượt ngay, chuyển lượt kế tiếp
 *   4. Trả lời sai (hoặc hết giờ) → default = 0, không được rút, chuyển lượt
 *
 * Guards implemented here (mirrored by SQL conditional updates):
 *   • only the player in `rooms.current_turn_player_id` may act
 *   • only when `rooms.turn_phase` matches the action
 *   • every successful action bumps `turn_number` (optimistic lock)
 * ================================================================== */

export interface PlayerPatch {
  id: string
  score?: number
  buffs?: Buffs
  is_online?: boolean
}

export interface EngineResult {
  room: Partial<Room>
  players: PlayerPatch[]
  /** entries appended to `game_logs` */
  log?: { action: string; message: string; tone: 'good' | 'bad' | 'info' | 'gold' }
}

const nowIso = () => new Date().toISOString()
/** how long the correct answer stays visible after a wrong answer / timeout */
export const REVEAL_MS = 2600
const notice = (
  text: string,
  tone: 'good' | 'bad' | 'info' | 'gold',
): Partial<Room> => ({ notice_text: text, notice_tone: tone, notice_at: nowIso() })

export class IllegalMove extends Error {}

function guard(room: Room, actorId: string | null, phase: TurnPhase | TurnPhase[]) {
  const phases = Array.isArray(phase) ? phase : [phase]
  if (!actorId || room.current_turn_player_id !== actorId) {
    throw new IllegalMove('Chưa tới lượt của bạn.')
  }
  if (!phases.includes(room.turn_phase)) {
    throw new IllegalMove('Hành động này không hợp lệ ở bước hiện tại.')
  }
}

const playerById = (players: Player[], id: string | null) => players.find((p) => p.id === id) ?? null

/* ------------------------------------------------------------------ *
 * Start / end / turn passing
 * ------------------------------------------------------------------ */

export function startGame(room: Room, players: Player[]): EngineResult {
  const ordered = [...players].sort((a, b) => a.turn_order - b.turn_order)
  const first = ordered[0] ?? null
  return {
    room: {
      status: 'playing',
      current_turn_player_id: first?.id ?? null,
      turn_phase: first ? 'selecting_tile' : 'game_over',
      active_tile_id: null,
      pending_default_points: 0,
      opened_tiles: [],
      correct_index: null,
      last_choice: null,
      doubled_for_player: null,
      extra_turn_player_id: null,
      turn_number: room.turn_number + 1,
      turns_completed: 0,
      deck: createShuffledDeck(),
      last_card: null,
      run_points: 0,
      reveal_at: null,
      turn_started_at: nowIso(),
      ...notice('🚀 Trò chơi bắt đầu! Chúc các đội may mắn.', 'gold'),
    },
    players: ordered.map((p) => ({ id: p.id, score: 0, buffs: [] })),
    log: { action: 'start', message: '🚀 Chủ phòng bắt đầu trò chơi', tone: 'gold' },
  }
}

export function endGame(room: Room, players: Player[]): EngineResult {
  const best = [...players].sort((a, b) => b.score - a.score)[0]
  return {
    room: {
      status: 'finished',
      turn_phase: 'game_over',
      active_tile_id: null,
      reveal_at: null,
      turn_number: room.turn_number + 1,
      ...notice(
        best ? `🏆 Kết thúc! Đội dẫn đầu: ${best.name} với ${best.score} điểm.` : '🏁 Trò chơi kết thúc.',
        'gold',
      ),
    },
    players: [],
    log: { action: 'end', message: '🏁 Chủ phòng kết thúc trò chơi', tone: 'info' },
  }
}

/** Move on to the next player. Used by every "turn ends" path. */
function advance(
  room: Room,
  players: Player[],
  opts: {
    noticeText: string
    tone: 'good' | 'bad' | 'info' | 'gold'
    /** extra player patches already computed by the caller */
    patches?: PlayerPatch[]
    /** extra room fields to merge */
    room?: Partial<Room>
    /** keep the drawn card visible after the turn passes (e.g. Bom nổ overlay) */
    card?: DrawnCard | null
    /** updated deck after drawing */
    deck?: DeckCard[]
    /** log entry override */
    log?: { action: string; message: string; tone: 'good' | 'bad' | 'info' | 'gold' }
  },
): EngineResult {
  const ordered = [...players].sort((a, b) => a.turn_order - b.turn_order)
  const next = nextPlayer(ordered, room.current_turn_player_id)
  const openedTiles = opts.room?.opened_tiles ?? room.opened_tiles
  const atLeastOneTileLeft = openedTiles.length < room.questions_json.questions.length
  const nextTurnsCompleted = (room.turns_completed ?? 0) + 1

  const roundMode = isPlayByRound(room)
  const perRound = roundMode ? getQuestionsPerRound(room, ordered.length) : Math.max(1, ordered.length)
  const maxTurns = roundMode ? room.total_rounds * perRound : Infinity
  const reachedMaxRounds = roundMode && nextTurnsCompleted >= maxTurns
  const finished = !next || !atLeastOneTileLeft || reachedMaxRounds

  const completedRound = roundMode && !finished && nextTurnsCompleted > 0 && nextTurnsCompleted % perRound === 0
    ? Math.floor(nextTurnsCompleted / perRound)
    : null
  const isNewRoundFreeMode = !roundMode && !finished && nextTurnsCompleted > 0 && nextTurnsCompleted % perRound === 0

  // Quy tắc Khiên: chỉ tồn tại theo vòng — sang vòng mới thì reset Khiên
  const mergedPatches = new Map<string, PlayerPatch>()
  for (const patch of opts.patches ?? []) {
    mergedPatches.set(patch.id, { ...patch })
  }
  let anyShieldReset = false
  if (isNewRoundFreeMode) {
    for (const pl of ordered) {
      const existingPatch = mergedPatches.get(pl.id)
      const currentBuffs = existingPatch?.buffs ?? pl.buffs
      if (countBuff(currentBuffs, 'shield') > 0) {
        anyShieldReset = true
        const clearedBuffs = currentBuffs.filter((b) => b !== 'shield')
        mergedPatches.set(pl.id, { ...(existingPatch ?? { id: pl.id }), buffs: clearedBuffs })
      }
    }
  }

  const finishMsg = !atLeastOneTileLeft
    ? '🏁 Đã mở hết ô số — xem bảng xếp hạng!'
    : '🏁 Đã hoàn thành đủ số vòng chơi — xem bảng xếp hạng!'
  const transitionMsg = completedRound
    ? `🎉 Hoàn thành Round ${completedRound}/${room.total_rounds}! Đang chờ Host bắt đầu Round ${completedRound + 1}...`
    : null
  const finalNoticeText = transitionMsg
    ? transitionMsg
    : anyShieldReset
      ? `${opts.noticeText} • 🔄 Sang vòng mới: đã reset Khiên.`
      : opts.noticeText

  return {
    room: {
      current_turn_player_id: finished ? null : next?.id ?? null,
      turn_phase: finished ? 'game_over' : 'selecting_tile',
      status: finished ? 'finished' : room.status,
      active_tile_id: completedRound ? -completedRound : null,
      pending_default_points: 0,
      correct_index: null,
      last_choice: null,
      doubled_for_player: null,
      extra_turn_player_id: null,
      run_points: 0,
      turn_number: room.turn_number + 1,
      turns_completed: nextTurnsCompleted,
      turn_started_at: nowIso(),
      reveal_at: null,
      last_card: opts.card ?? null,
      ...(opts.deck ? { deck: opts.deck } : {}),
      ...(finished
        ? notice(finishMsg, 'gold')
        : notice(finalNoticeText, completedRound ? 'gold' : opts.tone)),
      ...opts.room,
    },
    players: Array.from(mergedPatches.values()),
    log: opts.log ?? {
      action: completedRound ? 'round_complete' : 'turn',
      message: finished ? finishMsg : finalNoticeText,
      tone: completedRound ? 'gold' : opts.tone,
    },
  }
}

/* ------------------------------------------------------------------ *
 * 1. Pick a tile
 * ------------------------------------------------------------------ */

export function pickTile(room: Room, players: Player[], actorId: string, tileId: number): EngineResult {
  guard(room, actorId, 'selecting_tile')
  if (isRoundTransition(room)) {
    throw new IllegalMove('Đang chờ chủ phòng bắt đầu Round tiếp theo.')
  }
  if (room.opened_tiles.includes(tileId)) throw new IllegalMove('Ô này đã được mở rồi.')
  const question = getQuestion(room, tileId)
  if (!question) throw new IllegalMove('Ô số không tồn tại.')
  const me = playerById(players, actorId)

  return {
    room: {
      active_tile_id: tileId,
      turn_phase: 'answering',
      correct_index: null,
      last_choice: null,
      pending_default_points: 0,
      run_points: 0,
      last_card: null,
      reveal_at: null,
      turn_number: room.turn_number + 1,
      turn_started_at: nowIso(),
      ...notice(`📖 ${me?.name ?? 'Người chơi'} mở ô số ${tileId} — trả lời nào!`, 'info'),
    },
    players: [],
    log: {
      action: 'open_tile',
      message: `📖 ${me?.name ?? 'Người chơi'} mở ô số ${tileId}`,
      tone: 'info',
    },
  }
}

/** Spectator preview — the owner may peek at a tile without consuming it. */
export function peekTile(room: Room, tileId: number): EngineResult {
  const question = getQuestion(room, tileId)
  if (!question) throw new IllegalMove('Ô số không tồn tại.')
  return {
    room: { active_tile_id: tileId, ...notice(`👀 Chủ phòng xem trước ô số ${tileId}`, 'info') },
    players: [],
  }
}

/* ------------------------------------------------------------------ *
 * 2. Answer (Rule 1 & Rule 4)
 * ------------------------------------------------------------------ */

export function answerQuestion(
  room: Room,
  players: Player[],
  actorId: string,
  optionIndex: number,
): EngineResult {
  guard(room, actorId, 'answering')
  if (room.reveal_at) throw new IllegalMove('Câu hỏi này đã được trả lời rồi.')
  const question = getQuestion(room, room.active_tile_id)
  if (!question) throw new IllegalMove('Không tìm thấy câu hỏi của ô này.')
  const me = playerById(players, actorId)
  const tileId = room.active_tile_id as number
  const opened = room.opened_tiles.includes(tileId) ? room.opened_tiles : [...room.opened_tiles, tileId]

  // Rule 4: Trả lời sai → default = 0, không được rút, chuyển lượt sau khi hiện đáp án
  if (optionIndex !== question.correctIndex) {
    return {
      room: {
        opened_tiles: opened,
        correct_index: question.correctIndex,
        pending_default_points: 0,
        run_points: 0,
        turn_number: room.turn_number + 1,
        reveal_at: new Date(Date.now() + REVEAL_MS).toISOString(),
        ...notice(
          `❌ ${me?.name ?? 'Người chơi'} trả lời sai — đáp án đúng là "${question.options[question.correctIndex]}". Mất lượt!`,
          'bad',
        ),
      },
      players: [],
      log: {
        action: 'answer_wrong',
        message: `❌ ${me?.name ?? 'Người chơi'} trả lời sai ô ${tileId}`,
        tone: 'bad',
      },
    }
  }

  // Rule 1: Trả lời đúng → default = random(1-3), accumulated = 0, roundPoints = default
  const base = rollAnswerPoints()
  return {
    room: {
      opened_tiles: opened,
      correct_index: question.correctIndex,
      pending_default_points: base,
      run_points: base,
      turn_phase: 'choosing_risk',
      reveal_at: null,
      turn_number: room.turn_number + 1,
      ...notice(`✅ Chính xác! Bạn nhận ${base} điểm — chọn AN TOÀN hoặc MẠO HIỂM.`, 'good'),
    },
    players: [],
    log: {
      action: 'answer_correct',
      message: `✅ ${me?.name ?? 'Người chơi'} trả lời đúng ô ${tileId} (+${base}đ vòng này)`,
      tone: 'good',
    },
  }
}

/**
 * Timeout handler when `question_seconds` expires while answering.
 * Treated identically to Rule 4 (default = 0, reveal correct answer, then pass turn).
 */
export function timeoutQuestion(room: Room, players: Player[]): EngineResult {
  if (room.turn_phase !== 'answering' || room.reveal_at) {
    throw new IllegalMove('Không ở trạng thái đếm ngược câu hỏi.')
  }
  const deadline = new Date(room.turn_started_at).getTime() + room.question_seconds * 1000
  if (Date.now() < deadline) {
    throw new IllegalMove('Chưa hết thời gian trả lời.')
  }
  const question = getQuestion(room, room.active_tile_id)
  if (!question) throw new IllegalMove('Không tìm thấy câu hỏi của ô này.')
  const me = playerById(players, room.current_turn_player_id)
  const tileId = room.active_tile_id as number
  const opened = room.opened_tiles.includes(tileId) ? room.opened_tiles : [...room.opened_tiles, tileId]

  return {
    room: {
      opened_tiles: opened,
      correct_index: question.correctIndex,
      pending_default_points: 0,
      run_points: 0,
      turn_number: room.turn_number + 1,
      reveal_at: new Date(Date.now() + REVEAL_MS).toISOString(),
      ...notice(
        `⏰ Hết giờ! ${me?.name ?? 'Người chơi'} mất lượt — đáp án đúng là "${question.options[question.correctIndex]}".`,
        'bad',
      ),
    },
    players: [],
    log: {
      action: 'answer_timeout',
      message: `⏰ ${me?.name ?? 'Người chơi'} hết giờ ở ô ${tileId}`,
      tone: 'bad',
    },
  }
}

/**
 * Advance after the wrong-answer / timeout reveal. Safe to call from every client:
 * the optimistic `turn_number` lock ensures only one write succeeds.
 */
export function finishReveal(room: Room, players: Player[]): EngineResult {
  if (room.turn_phase !== 'answering' || !room.reveal_at) {
    throw new IllegalMove('Chưa tới lúc chuyển lượt.')
  }
  if (Date.now() < new Date(room.reveal_at).getTime()) {
    throw new IllegalMove('Đang hiển thị đáp án đúng.')
  }
  return advance(room, players, {
    noticeText: '➡️ Lượt tiếp theo — mời đội kế tiếp chọn ô số!',
    tone: 'info',
    room: { reveal_at: null, opened_tiles: room.opened_tiles },
    log: { action: 'next_turn', message: '➡️ Chuyển lượt sau khi công bố đáp án', tone: 'info' },
  })
}

/* ------------------------------------------------------------------ *
 * 3. Rule 2: An toàn (chốt điểm) & Rule 3: Mạo hiểm (rút 1 lá)
 * ------------------------------------------------------------------ */

export function chooseSafe(room: Room, players: Player[], actorId: string): EngineResult {
  guard(room, actorId, 'choosing_risk')
  const me = playerById(players, actorId)
  if (!me) throw new IllegalMove('Không tìm thấy người chơi.')

  const roundPoints = room.run_points > 0 ? room.run_points : room.pending_default_points
  const score = Math.max(0, me.score + roundPoints)
  const patches: PlayerPatch[] = [{ id: me.id, score }]

  return advance(room, players, {
    noticeText: `🛡️ ${me.name} chọn AN TOÀN — chốt +${roundPoints} điểm!`,
    tone: 'good',
    patches,
    log: {
      action: 'safe',
      message: `🛡️ ${me.name} chọn An toàn, +${roundPoints} điểm`,
      tone: 'good',
    },
  })
}

/**
 * Rule 3: Chọn Mạo hiểm → ngay lập tức rút 1 lá bài đầu tiên.
 */
export function chooseRisky(room: Room, players: Player[], actorId: string): EngineResult {
  guard(room, actorId, 'choosing_risk')
  const startingRoundPoints = room.run_points > 0 ? room.run_points : room.pending_default_points
  const nextRoom: Room = {
    ...room,
    turn_phase: 'drawing_card',
    run_points: startingRoundPoints,
    last_choice: 'risky',
  }
  return executeDraw(nextRoom, players, actorId)
}

export function drawCard(room: Room, players: Player[], actorId: string): EngineResult {
  guard(room, actorId, 'drawing_card')
  return executeDraw(room, players, actorId)
}

function executeDraw(room: Room, players: Player[], actorId: string): EngineResult {
  const me = playerById(players, actorId)
  if (!me) throw new IllegalMove('Không tìm thấy người chơi.')

  const { card, remainingDeck, reshuffled } = drawFromDeck(room.deck)
  const prevPoints = room.run_points
  let roundPoints = prevPoints
  let text = ''
  let tone: 'good' | 'bad' | 'info' | 'gold' = 'info'
  let action = 'draw'
  const playerPatches: PlayerPatch[] = []
  const hasShield = countBuff(me.buffs, 'shield') > 0

  card.prevPoints = prevPoints
  card.playerName = me.name

  switch (card.kind) {
    case 'points': {
      // Lá 1-9: roundPoints += lá đó
      const added = card.value ?? 1
      roundPoints = prevPoints + added
      card.value = added
      card.note = `+${added} điểm (tổng vòng này: ${roundPoints}đ)`
      text = `🃏 ${me.name} rút lá +${added} điểm (vòng này: ${roundPoints}đ)!`
      tone = 'gold'
      action = 'card_points'
      break
    }
    case 'double': {
      // Lá Buff: roundPoints *= 2
      roundPoints = prevPoints * 2
      card.value = roundPoints
      card.note = `Điểm vòng này nhân đôi: ${prevPoints}đ → ${roundPoints}đ!`
      text = `⭐ ${me.name} rút Buff x2! Điểm vòng này: ${prevPoints}đ → ${roundPoints}đ!`
      tone = 'gold'
      action = 'card_double'
      break
    }
    case 'shield': {
      // Lá Khiên: nhận tối đa 1 Khiên (KHÔNG cộng dồn), tồn tại trong vòng hiện tại
      if (hasShield) {
        card.note = 'Bạn đã có sẵn Khiên trong vòng này (tối đa 1 Khiên, không cộng dồn). Tiếp tục rút hoặc chốt điểm!'
        text = `🛡️ ${me.name} rút thêm Khiên — đã có sẵn 1 Khiên (không cộng dồn)!`
      } else {
        playerPatches.push({ id: me.id, buffs: addBuff(me.buffs, 'shield') })
        card.note = 'Bạn đã nhận Khiên! Lần Bom / Bẫy tiếp theo sẽ bị chặn.'
        text = `🛡️ ${me.name} nhận Khiên — lần Bom / Bẫy tới sẽ bị chặn!`
      }
      tone = 'good'
      action = 'card_shield'
      break
    }
    case 'halve': {
      // Lá Chia đôi: roundPoints = Math.floor(roundPoints / 2), được rút tiếp
      roundPoints = Math.floor(prevPoints / 2)
      card.value = prevPoints - roundPoints
      card.note = `Bạn bị chia đôi điểm. Còn ${roundPoints}đ vòng này. Cẩn thận!`
      text = `✂️ ${me.name} gặp lá Chia đôi (/2) — còn ${roundPoints}đ vòng này!`
      tone = 'bad'
      action = 'card_halve'
      break
    }
    case 'trapHalf': {
      // Lá Trap 1-5: bị chặn nếu có Khiên; nếu không trừ 1-5đ, được rút tiếp
      const penalty = card.value ?? rollTrapPenalty()
      card.value = penalty
      if (hasShield) {
        playerPatches.push({ id: me.id, buffs: consumeBuff(me.buffs, 'shield') })
        card.blocked = true
        card.note = `Khiên đã chặn Bẫy -${penalty}đ! Điểm giữ nguyên ${roundPoints}đ.`
        text = `🛡️ Khiên của ${me.name} đã chặn Bẫy -${penalty}đ! Điểm giữ nguyên ${roundPoints}đ.`
        tone = 'good'
        action = 'shield_block_trap'
        break
      }
      roundPoints = Math.max(0, prevPoints - penalty)
      card.note = `Bạn bị trừ ${penalty} điểm. Còn ${roundPoints}đ vòng này.`
      text = `🪤 ${me.name} gặp Bẫy -${penalty} điểm (còn ${roundPoints}đ vòng này — được rút tiếp)!`
      tone = 'bad'
      action = 'trap_hit'
      break
    }
    case 'trapZero': {
      // Lá Bom: bị chặn nếu có Khiên; nếu không mất toàn bộ điểm vòng này và mất lượt
      if (hasShield) {
        playerPatches.push({ id: me.id, buffs: consumeBuff(me.buffs, 'shield') })
        card.blocked = true
        card.value = 0
        card.note = `Khiên đã chặn Bom nổ! Điểm giữ nguyên ${roundPoints}đ.`
        text = `🛡️ Khiên của ${me.name} đã chặn Bom nổ! Điểm giữ nguyên ${roundPoints}đ.`
        tone = 'good'
        action = 'shield_block_bomb'
        break
      }
      const lost = prevPoints
      roundPoints = 0
      card.value = lost
      card.note = `Mất toàn bộ ${lost}đ vòng này — kết thúc lượt!`
      text = `💥 ${me.name} gặp BOM NỔ — mất ${lost} điểm vòng này và mất lượt!`
      tone = 'bad'
      action = 'bomb_hit'

      const result = advance(room, players, {
        noticeText: text,
        tone: 'bad',
        card,
        deck: remainingDeck,
        log: { action, message: text, tone },
      })
      return {
        ...result,
        room: { ...result.room, last_card: card, deck: remainingDeck },
      }
    }
    default:
      break
  }

  const reshuffleNote = reshuffled ? ' (Bộ bài đã được xào mới!)' : ''
  return {
    room: {
      turn_phase: 'drawing_card',
      last_choice: 'risky',
      run_points: roundPoints,
      last_card: card,
      deck: remainingDeck,
      turn_number: room.turn_number + 1,
      ...notice(`${text}${reshuffleNote}`, tone),
    },
    players: playerPatches,
    log: { action, message: text, tone },
  }
}

/* ------------------------------------------------------------------ *
 * 4. Dừng lại & Bảo toàn (Rule 2 sau khi đã rút bài)
 * ------------------------------------------------------------------ */

export function stopRun(room: Room, players: Player[], actorId: string): EngineResult {
  guard(room, actorId, 'drawing_card')
  const me = playerById(players, actorId)
  if (!me) throw new IllegalMove('Không tìm thấy người chơi.')

  const gained = Math.max(0, room.run_points)
  const score = me.score + gained
  const patches: PlayerPatch[] = [{ id: me.id, score }]

  return advance(room, players, {
    noticeText: `💰 ${me.name} chọn AN TOÀN — bảo toàn +${gained} điểm và kết thúc lượt!`,
    tone: 'good',
    patches,
    log: {
      action: 'stop',
      message: `💰 ${me.name} chốt +${gained} điểm`,
      tone: 'good',
    },
  })
}

/* ------------------------------------------------------------------ *
 * Legacy no-op exports kept so existing imports never break
 * ------------------------------------------------------------------ */

export function drawAgain(room: Room, players: Player[], actorId: string): EngineResult {
  return drawCard(room, players, actorId)
}

export function chooseStealTarget(
  _room: Room,
  _players: Player[],
  _actorId: string,
  _targetId: string,
): EngineResult {
  throw new IllegalMove('Chế độ hiện tại không sử dụng thẻ Trộm điểm.')
}

/* ------------------------------------------------------------------ *
 * 5. Owner controls
 * ------------------------------------------------------------------ */

/** Host confirms advancing from Round Transition screen into the next Round. */
export function startNextRound(room: Room, players: Player[]): EngineResult {
  if (!isRoundTransition(room)) {
    throw new IllegalMove('Phòng hiện không ở màn hình chuyển Round.')
  }
  const finishedRound = Math.abs(room.active_tile_id as number)
  const nextRound = finishedRound + 1
  const ordered = [...players].sort((a, b) => a.turn_order - b.turn_order)
  const shieldResetPatches: PlayerPatch[] = []
  for (const pl of ordered) {
    if (countBuff(pl.buffs, 'shield') > 0) {
      shieldResetPatches.push({ id: pl.id, buffs: pl.buffs.filter((b) => b !== 'shield') })
    }
  }
  return {
    room: {
      active_tile_id: null,
      turn_phase: 'selecting_tile',
      last_card: null,
      reveal_at: null,
      turn_number: room.turn_number + 1,
      turn_started_at: nowIso(),
      ...notice(`🚀 Host đã bắt đầu Round ${nextRound}/${room.total_rounds}!`, 'gold'),
    },
    players: shieldResetPatches,
    log: {
      action: 'next_round',
      message: `🚀 Host bắt đầu Round ${nextRound}/${room.total_rounds}`,
      tone: 'gold',
    },
  }
}

export function forceNextTurn(room: Room, players: Player[]): EngineResult {
  const ordered = [...players].sort((a, b) => a.turn_order - b.turn_order)
  const next = nextPlayer(ordered, room.current_turn_player_id)
  return {
    room: {
      current_turn_player_id: next?.id ?? null,
      turn_phase: 'selecting_tile',
      active_tile_id: null,
      pending_default_points: 0,
      correct_index: null,
      last_choice: null,
      doubled_for_player: null,
      extra_turn_player_id: null,
      run_points: 0,
      last_card: null,
      reveal_at: null,
      turn_number: room.turn_number + 1,
      turn_started_at: nowIso(),
      ...notice(`⏭️ Chủ phòng chuyển lượt cho ${next?.name ?? 'người kế tiếp'}.`, 'info'),
    },
    players: [],
    log: { action: 'force_turn', message: `⏭️ Chủ phòng chuyển lượt sang ${next?.name ?? '—'}`, tone: 'info' },
  }
}

/** Owner closes a stuck tile (e.g. the team left the room). */
export function closeTile(room: Room): EngineResult {
  if (room.active_tile_id === null) throw new IllegalMove('Không có ô nào đang mở.')
  const opened = room.opened_tiles.includes(room.active_tile_id)
    ? room.opened_tiles
    : [...room.opened_tiles, room.active_tile_id]
  const boardCleared = opened.length >= room.questions_json.questions.length

  return {
    room: {
      opened_tiles: opened,
      active_tile_id: null,
      turn_phase: boardCleared ? 'game_over' : 'selecting_tile',
      status: boardCleared ? 'finished' : room.status,
      current_turn_player_id: boardCleared ? null : room.current_turn_player_id,
      pending_default_points: 0,
      correct_index: null,
      run_points: 0,
      reveal_at: null,
      turn_number: room.turn_number + 1,
      ...notice(
        boardCleared ? '🏁 Đã đóng ô cuối cùng — trò chơi kết thúc!' : '🔒 Chủ phòng đã đóng ô đang mở.',
        boardCleared ? 'gold' : 'info',
      ),
    },
    players: [],
    log: {
      action: 'close_tile',
      message: boardCleared ? '🏁 Đóng ô cuối cùng — kết thúc trận đấu' : '🔒 Chủ phòng đóng ô đang mở',
      tone: boardCleared ? 'gold' : 'info',
    },
  }
}

/* ------------------------------------------------------------------ *
 * Helpers for the UI
 * ------------------------------------------------------------------ */

export function currentPlayer(room: Room, players: Player[]): Player | null {
  return players.find((p) => p.id === room.current_turn_player_id) ?? null
}

export function isBoardCleared(room: Room): boolean {
  return room.questions_json.questions.length > 0 && room.opened_tiles.length >= room.questions_json.questions.length
}

export function canAct(room: Room, actorId: string | null, phase?: TurnPhase | TurnPhase[]): boolean {
  if (!actorId || room.current_turn_player_id !== actorId) return false
  if (!phase) return true
  const phases = Array.isArray(phase) ? phase : [phase]
  return phases.includes(room.turn_phase)
}

export { getQuestion }
