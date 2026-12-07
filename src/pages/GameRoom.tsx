import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useGame } from '../hooks/useGame'
import { useCountdown } from '../hooks/useCountdown'
import { Button, Modal, Spinner, Toast, GoldPanel } from '../components/ui'
import { TileGrid, BoardProgress } from '../components/TileGrid'
import { Copy, Play, Trophy, Users, Home, Bolt, Refresh, Check } from '../components/Icons'
import { clearPlayerSession, readPlayerSession, readHostSession } from '../lib/session'
import { totalTiles, roundNumber, leaderboard, countBuff, isPlayByRound, getQuestionsPerRound, getRoundMeta, MAX_CONSECUTIVE_PICK_TIMEOUTS, MAX_DRAWS_PER_TURN, PICK_TIMEOUT_SECONDS, STEAL_ANSWER_SECONDS, STEAL_BUZZ_SECONDS } from '../lib/game-types'
import { copyTextSafe, PLAYER_ID_KEY, subscribeHostLock } from '../lib/store'
import { hasSupabase } from '../lib/supabase'
import { sfx } from '../lib/sfx'
import { mascots } from '../assets/mascots'
import { LeaderboardCenterPanel, LeaderboardTop3Panel, LeaderboardCelebrationFX } from '../components/LeaderboardPanels'
import { CardActionButtons } from '../components/CardActionButtons'

/* ==================================================================
 * GameRoom — Clean-Plate + 2K Sliced Mockup Sprites (Dynamic & Responsive)
 *   • Uses the exact 2K mockup artwork (ornate gold glowing borders,
 *     corner starbursts, 3D MẠO HIỂM / AN TOÀN unlocked & locked buttons,
 *     Correct green & Wrong red+crying-cat ribbons, Deck panel,
 *     Clock & Round pills) sliced with transparent outer glow.
 *   • Full-bleed responsive layout: dynamically adapts to 0..N teams,
 *     2..4+ answer options, long questions, correct/wrong reveal states,
 *     waiting/board/question/finished states, and live score history.
 * ================================================================== */

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

type RiskCardVisual = 'plus7' | 'no' | 'buff' | 'bay' | 'khien' | 'chiadoi'

function resolveRiskCardVisual(kind?: string, blocked?: boolean): RiskCardVisual {
  if (blocked || kind === 'shield') return 'khien'
  if (kind === 'halve') return 'chiadoi'
  if (kind === 'trapZero') return 'no'
  if (kind === 'double') return 'buff'
  if (kind === 'trapHalf') return 'bay'
  return 'plus7'
}

export default function GameRoom({ mode = 'player' }: { mode?: 'player' | 'host' }) {
  const { code = '' } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const upper = code.toUpperCase()

  const playerId = useMemo(
    () => (mode === 'player' ? readPlayerSession(upper) ?? localStorage.getItem(PLAYER_ID_KEY(upper)) : null),
    [mode, upper],
  )
  const ownerToken = useMemo(() => (mode === 'host' ? readHostSession(upper) : null), [mode, upper])

  const game = useGame({ code: upper, playerId, ownerToken })
  const { room, players, logs, me, isOwner, loading, error, busy, actionError, clearActionError, run, api } = game

  const [toast, setToast] = useState<{ text: string; tone: 'good' | 'bad' | 'info' | 'gold' } | null>(null)
  const [finalOpen, setFinalOpen] = useState(false)
  const [hostLockedByOther, setHostLockedByOther] = useState(false)
  const [newRoundPopup, setNewRoundPopup] = useState<{ round: number; total: number; perRound: number } | null>(null)
  const prevRoundRef = useRef<number | null>(null)
  const hostTabId = useMemo(() => {
    try {
      const existing = sessionStorage.getItem('ttmh:host-tab-id')
      if (existing) return existing
      const created = `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      sessionStorage.setItem('ttmh:host-tab-id', created)
      return created
    } catch {
      return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    }
  }, [])
  const [rulesOpen, setRulesOpen] = useState(false)
  const [hostMenuOpen, setHostMenuOpen] = useState(false)
  const [selectedAns, setSelectedAns] = useState<number | null>(null)
  const [dismissedCardId, setDismissedCardId] = useState<string | null>(null)
  const [recentBurstCard, setRecentBurstCard] = useState<{
    id: string
    kind: string
    lostPoints: number
    playerName: string
  } | null>(null)

  /* Enforce strictly 1 active Host per room at the same time */
  useEffect(() => {
    if (mode !== 'host' || !isOwner || !room?.id) {
      setHostLockedByOther(false)
      return
    }
    const ctrl = subscribeHostLock(room.id, hostTabId, (locked) => {
      setHostLockedByOther(locked)
    })
    return () => {
      ctrl.unsubscribe()
    }
  }, [mode, isOwner, room?.id, hostTabId])

  useEffect(() => {
    if (!room?.last_card) {
      setRecentBurstCard(null)
      return
    }
    if (
      room.last_card.kind === 'trapZero' &&
      !room.last_card.blocked &&
      room.last_card.id !== dismissedCardId
    ) {
      setRecentBurstCard({
        id: room.last_card.id,
        kind: room.last_card.kind,
        lostPoints: room.last_card.value ?? 0,
        playerName: room.last_card.playerName ?? 'Đội hiện tại',
      })
    }
  }, [room?.last_card?.id, room?.last_card?.kind, room?.last_card?.blocked, room?.last_card?.value, room?.last_card?.playerName, dismissedCardId])

  useEffect(() => {
    if (room?.notice_text && room.notice_at) {
      setToast({ text: room.notice_text, tone: room.notice_tone ?? 'info' })
    }
  }, [room?.notice_at, room?.notice_text, room?.notice_tone])

  useEffect(() => {
    if (actionError) setToast({ text: actionError, tone: 'bad' })
  }, [actionError])

  useEffect(() => {
    setSelectedAns(null)
  }, [room?.active_tile_id, room?.current_turn_player_id])

  /* Auto start when host clicked "BẮT ĐẦU NGAY" */
  const autoStart = params.get('autostart') === '1'
  useEffect(() => {
    if (!autoStart || !isOwner || !room || room.status !== 'waiting') return
    const timer = window.setTimeout(() => {
      void run((r, p) => api.startGame(r, p))
    }, 900)
    return () => window.clearTimeout(timer)
  }, [autoStart, isOwner, room?.status, run, api, room])

  /* Wrong-answer reveal -> advance */
  useEffect(() => {
    if (!room || room.turn_phase !== 'answering' || !room.reveal_at) return
    const wait = Math.max(0, new Date(room.reveal_at).getTime() - Date.now()) + 250
    const timer = window.setTimeout(() => {
      void run((r, p) => api.finishReveal(r, p), { confirm: false })
    }, wait)
    return () => window.clearTimeout(timer)
  }, [room?.turn_phase, room?.reveal_at, room?.turn_number, run, api])

  useEffect(() => {
    if (room?.status === 'finished') {
      setFinalOpen(true)
      sfx.win()
    }
  }, [room?.status])

  /* Detect round transition & show clean icon-free popup announcing the new round */
  const currentRoundValue = room && isPlayByRound(room) ? roundNumber(room, players.length) : 1
  const currentPerRound = room ? getQuestionsPerRound(room, players.length) : 0
  useEffect(() => {
    if (!room || room.status !== 'playing' || !isPlayByRound(room)) {
      prevRoundRef.current = null
      return
    }
    if (prevRoundRef.current !== null && currentRoundValue > prevRoundRef.current) {
      setNewRoundPopup({
        round: currentRoundValue,
        total: room.total_rounds,
        perRound: currentPerRound,
      })
      const timer = window.setTimeout(() => setNewRoundPopup(null), 2600)
      prevRoundRef.current = currentRoundValue
      return () => window.clearTimeout(timer)
    }
    prevRoundRef.current = currentRoundValue
  }, [room?.id, room?.status, room?.total_rounds, currentRoundValue, currentPerRound])

  const tileCount = room ? totalTiles(room) : 0
  const activeQuestion = useMemo(() => {
    if (!room || room.active_tile_id === null || room.active_tile_id < 1) return null
    return room.questions_json.questions[room.active_tile_id - 1] ?? null
  }, [room])

  const myTurn = Boolean(room && playerId && room.current_turn_player_id === playerId)
  const isWrongReveal = Boolean(activeQuestion && room && room.turn_phase === 'answering' && room.reveal_at)
  const isCorrectReveal = Boolean(
    activeQuestion &&
      room &&
      (room.turn_phase === 'choosing_risk' || room.turn_phase === 'drawing_card' || room.turn_phase === 'stealing'),
  )
  const isAnswerRevealed = isWrongReveal || isCorrectReveal

  const canAnswer = Boolean(room && myTurn && room.turn_phase === 'answering' && !room.reveal_at)
  const canPick = Boolean(room && room.turn_phase === 'selecting_tile' && (myTurn || (mode === 'host' && isOwner && room.current_turn_player_id)))
  const canRisk = Boolean(room && myTurn && room.turn_phase === 'choosing_risk')
  const canDraw = Boolean(room && myTurn && room.turn_phase === 'drawing_card')
  const canSteal = Boolean(room && myTurn && room.turn_phase === 'stealing')
  const drawCount = room && room.turn_phase === 'drawing_card' ? (room.last_card?.drawCount ?? 1) : 0
  const reachedMaxDraws = Boolean(room && room.turn_phase === 'drawing_card' && drawCount >= MAX_DRAWS_PER_TURN)
  const canDrawMore = Boolean(canDraw && !reachedMaxDraws)

  const roundMeta = useMemo(() => (room ? getRoundMeta(room) : null), [room])
  const activeSteal = roundMeta?.steal ?? null
  const isStealBuzzing = Boolean(room && room.status === 'playing' && room.turn_phase === 'selecting_tile' && activeSteal && !activeSteal.activeResponderId)
  const isStealAnswering = Boolean(room && room.status === 'playing' && room.turn_phase === 'answering' && activeSteal?.activeResponderId)
  const isPickCountdown = Boolean(room && room.status === 'playing' && room.turn_phase === 'selecting_tile' && !activeSteal && room.current_turn_player_id)

  const isCountingDown = Boolean(
    room &&
      room.status === 'playing' &&
      ((room.turn_phase === 'answering' && !room.reveal_at) || isPickCountdown || isStealBuzzing),
  )
  const activeCountdownLimit = isStealBuzzing
    ? STEAL_BUZZ_SECONDS
    : isStealAnswering
      ? STEAL_ANSWER_SECONDS
      : isPickCountdown
        ? PICK_TIMEOUT_SECONDS
        : (room?.question_seconds ?? 30)

  const secondsLeft = useCountdown(
    isCountingDown,
    activeCountdownLimit,
    room?.turn_started_at ?? null,
  )

  const displayClock = useMemo(() => {
    const s = isCountingDown ? Math.max(0, secondsLeft) : Math.max(0, room?.question_seconds ?? 30)
    const mm = String(Math.floor(s / 60)).padStart(2, '0')
    const ss = String(s % 60).padStart(2, '0')
    return `${mm}:${ss}`
  }, [isCountingDown, secondsLeft, room?.question_seconds])

  const isClockUrgent = isCountingDown && secondsLeft <= 10
  const isClockCritical = isCountingDown && secondsLeft <= 5

  /* Auto-bank points & advance turn if player reached max 3 draws and hasn't clicked Chốt điểm */
  useEffect(() => {
    if (!room || !reachedMaxDraws || !room.current_turn_player_id) return
    const actor = myTurn && playerId ? playerId : mode === 'host' && isOwner ? room.current_turn_player_id : null
    if (!actor) return
    const delayMs = myTurn ? 4500 : 6500
    const timer = window.setTimeout(() => {
      void run((r, p) => api.stopRun(r, p, actor), { confirm: false })
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [room?.turn_phase, room?.turn_number, room?.current_turn_player_id, reachedMaxDraws, myTurn, playerId, mode, isOwner, run, api])

  /* Auto-pick random remaining question when 15s pick timeout expires */
  useEffect(() => {
    if (!room || !isPickCountdown) return
    if (!myTurn && !(mode === 'host' && isOwner)) return
    if (secondsLeft > 0) return
    const deadline = new Date(room.turn_started_at).getTime() + PICK_TIMEOUT_SECONDS * 1000
    if (Date.now() < deadline) return
    void run((r, p) => api.timeoutPickTile(r, p), { confirm: false })
  }, [room?.turn_phase, room?.turn_number, room?.turn_started_at, isPickCountdown, myTurn, mode, isOwner, secondsLeft, run, api])

  /* Auto-cancel leftover question when 15s steal buzz window expires with nobody buzzing */
  useEffect(() => {
    if (!room || !isStealBuzzing) return
    if (!(mode === 'host' && isOwner) && !playerId) return
    if (secondsLeft > 0) return
    const deadline = new Date(room.turn_started_at).getTime() + STEAL_BUZZ_SECONDS * 1000
    if (Date.now() < deadline) return
    void run((r, p) => api.timeoutStealBuzz(r, p), { confirm: false })
  }, [room?.turn_phase, room?.turn_number, room?.turn_started_at, isStealBuzzing, mode, isOwner, playerId, secondsLeft, run, api])

  /* Auto-timeout when question countdown reaches 0 (normal or 15s steal answer) */
  useEffect(() => {
    if (!room || room.turn_phase !== 'answering' || room.reveal_at) return
    if (!myTurn && !(mode === 'host' && isOwner)) return
    if (secondsLeft > 0) return
    const limit = isStealAnswering ? STEAL_ANSWER_SECONDS : room.question_seconds
    const deadline = new Date(room.turn_started_at).getTime() + limit * 1000
    if (Date.now() < deadline) return
    void run((r, p) => api.timeoutQuestion(r, p), { confirm: false })
  }, [room?.turn_phase, room?.reveal_at, room?.turn_number, room?.turn_started_at, room?.question_seconds, isStealAnswering, myTurn, mode, isOwner, secondsLeft, run, api])

  const onPick = useCallback(
    async (tile: number) => {
      const actorId = playerId ?? (mode === 'host' && isOwner ? room?.current_turn_player_id ?? null : null)
      if (!actorId || busy) return
      sfx.click()
      await run((r, p) => api.pickTile(r, p, actorId, tile))
    },
    [playerId, mode, isOwner, room?.current_turn_player_id, busy, run, api],
  )

  const onAnswer = useCallback(
    async (index: number) => {
      if (!playerId || busy || !canAnswer) return
      setSelectedAns(index)
      const ok = await run((r, p) => api.answerQuestion(r, p, playerId, index))
      if (ok && activeQuestion) {
        if (index === activeQuestion.correctIndex) sfx.correct()
        else sfx.wrong()
      }
    },
    [playerId, busy, canAnswer, run, api, activeQuestion],
  )

  const onSafe = useCallback(async () => {
    if (!playerId || busy) return
    if (isWrongReveal) {
      setToast({ text: '🔒 Bạn đã trả lời sai và mất lượt — không thể chọn An toàn!', tone: 'bad' })
      return
    }
    if (canRisk) {
      sfx.shield()
      await run((r, p) => api.chooseSafe(r, p, playerId))
    } else if (canDraw) {
      sfx.click()
      await run((r, p) => api.stopRun(r, p, playerId))
    } else {
      setToast({ text: 'Hãy trả lời đúng câu hỏi trước để chốt điểm.', tone: 'info' })
    }
  }, [playerId, busy, isWrongReveal, canRisk, canDrawMore, reachedMaxDraws, run, api])

  const onRiskyOrDraw = useCallback(async () => {
    if (!playerId || busy) return
    if (isWrongReveal) {
      setToast({ text: '🔒 Bạn đã trả lời sai và mất lượt — Mạo hiểm & Bộ thẻ đã khóa!', tone: 'bad' })
      return
    }
    if (canRisk) {
      sfx.draw()
      await run((r, p) => api.chooseRisky(r, p, playerId))
    } else if (canDrawMore) {
      sfx.card()
      setDismissedCardId(null)
      await run((r, p) => api.drawCard(r, p, playerId))
    } else if (reachedMaxDraws) {
      setToast({ text: 'Đã rút đủ 3 lần trong lượt này — bắt buộc chốt điểm!', tone: 'info' })
    } else {
      setToast({ text: 'Hãy trả lời đúng trước rồi mới chọn Mạo hiểm / Rút thẻ!', tone: 'info' })
    }
  }, [playerId, busy, isWrongReveal, canRisk, canDraw, run, api])

  const onSteal = useCallback(
    async (targetId: string) => {
      if (!playerId || busy) return
      sfx.card()
      await run((r, p) => api.chooseStealTarget(r, p, playerId, targetId))
    },
    [playerId, busy, run, api],
  )

  const onBuzzSteal = useCallback(async () => {
    if (!playerId || busy) return
    sfx.click()
    await run((r, p) => api.buzzSteal(r, p, playerId))
  }, [playerId, busy, run, api])

  const copyInvite = useCallback(async () => {
    const link = `${window.location.origin}/?room=${upper}`
    const payload = `Mời vào phòng Thử Tài Mạo Hiểm!\nLink: ${link}\nMã phòng: ${upper}`
    const ok = await copyTextSafe(payload)
    if (!ok) {
      setToast({ text: `Mã phòng: ${upper} — hãy gửi mã này hoặc link ${link}`, tone: 'info' })
      return
    }
    setToast({
      text: hasSupabase
        ? `Đã sao chép link mời & mã phòng ${upper} thành công!`
        : `Đã sao chép mã phòng ${upper} (Chế độ Offline: chỉ test chung trình duyệt, cần Supabase để chơi nhiều máy).`,
      tone: 'good',
    })
  }, [upper])

  /* Filter score/card logs so generic room-start logs don't pollute Score History */
  const scoreHistory = useMemo(() => {
    return logs
      .filter((entry) => {
        const act = (entry.action ?? '').toLowerCase()
        const msg = (entry.message ?? '').toLowerCase()
        if (act === 'start' || act === 'join' || msg.includes('bắt đầu trò chơi') || msg.includes('vào phòng')) {
          return false
        }
        return (
          entry.tone === 'good' ||
          entry.tone === 'gold' ||
          entry.tone === 'bad' ||
          msg.includes('điểm') ||
          msg.includes('đ') ||
          msg.includes('+') ||
          msg.includes('-') ||
          msg.includes('nổ') ||
          msg.includes('bẫy') ||
          msg.includes('trộm')
        )
      })
      .slice(0, 3)
  }, [logs])

  const fallbackBg = {
    backgroundColor: '#1a0533',
    backgroundImage: `url(${mascots.gameBgClean})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center" style={fallbackBg}>
        <Spinner />
      </div>
    )
  }

  if (error || !room) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center" style={fallbackBg}>
        <span className="text-[54px]">🙀</span>
        <h1 className="font-display text-[28px] font-extrabold text-[#ffea75]">KHÔNG TÌM THẤY PHÒNG</h1>
        <p className="text-[15px] font-bold text-white/75">{error ?? 'Mã phòng không tồn tại.'}</p>
        <Button variant="orange" size="lg" icon={<Home size={20} />} onClick={() => navigate('/')}>
          VỀ TRANG CHỦ
        </Button>
      </div>
    )
  }

  if (mode === 'player' && (!playerId || !me)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center" style={fallbackBg}>
        <span className="text-[46px]">🐾</span>
        <h1 className="font-display text-[24px] font-extrabold text-[#ffea75]">
          {playerId ? 'PHIÊN THAM GIA ĐÃ HẾT HẠN' : 'BẠN CHƯA VÀO PHÒNG'}
        </h1>
        <p className="text-[14px] font-bold text-white/75">
          Nhập tên của bạn để tham gia phòng <strong className="text-[#ffea75]">{upper}</strong>.
        </p>
        <Button
          variant="orange"
          size="lg"
          onClick={() => {
            clearPlayerSession(upper)
            navigate(`/?room=${upper}`, { replace: true })
          }}
          icon={<Play size={20} />}
        >
          VÀO PHÒNG {upper}
        </Button>
      </div>
    )
  }

  const currentPlayer = players.find((p) => p.id === room.current_turn_player_id) ?? null
  const currentName = currentPlayer?.name ?? null
  const ranking = leaderboard(players)
  const remainingDeck = room.deck?.length ?? 0
  const isFinished = room.status === 'finished' || room.turn_phase === 'game_over'
  const showLeaderboardView = isFinished || finalOpen

  const isBurstOverlay = Boolean(recentBurstCard && recentBurstCard.id !== dismissedCardId)
  const activeDrawnCard =
    room.last_card &&
    room.last_card.id !== dismissedCardId &&
    (room.turn_phase === 'drawing_card' || room.turn_phase === 'stealing')
      ? room.last_card
      : null

  const showRiskCardOverlay = Boolean(activeDrawnCard || isBurstOverlay)
  const riskCardVisual: RiskCardVisual | null = isBurstOverlay
    ? 'no'
    : activeDrawnCard
      ? resolveRiskCardVisual(activeDrawnCard.kind, activeDrawnCard.blocked)
      : null
  const isNoVisual = riskCardVisual === 'no'
  const showStealModal = Boolean(activeDrawnCard && canSteal)

  const correctIdx = room.correct_index ?? activeQuestion?.correctIndex ?? -1
  const correctLetter = correctIdx >= 0 ? (OPTION_LETTERS[correctIdx] ?? String(correctIdx + 1)) : ''
  const correctOptionText = correctIdx >= 0 && activeQuestion ? (activeQuestion.options[correctIdx] ?? '') : ''
  const awardedPoints =
    room.turn_phase === 'drawing_card' ? room.run_points : room.pending_default_points

  const ribbonLabel =
    room.status === 'waiting'
      ? 'Phòng chờ'
      : isFinished
        ? 'Kết thúc'
        : isStealBuzzing
          ? `Câu hỏi cướp #${activeSteal?.tileId ?? ''}`
          : room.turn_phase === 'selecting_tile'
            ? 'Chọn ô số'
            : isStealAnswering
              ? `Cướp Câu ${room.active_tile_id ?? 1}`
              : `Câu hỏi ${room.active_tile_id ?? 1}`

  const rewardBannerText =
    room.turn_phase === 'drawing_card'
      ? reachedMaxDraws
        ? `Đã rút đủ ${MAX_DRAWS_PER_TURN}/${MAX_DRAWS_PER_TURN} lần (+${room.run_points}đ vòng này) • Bắt buộc Chốt điểm`
        : `Lần rút ${drawCount}/${MAX_DRAWS_PER_TURN} • Đang tích lũy +${room.run_points}đ vòng này • Rút tiếp hoặc Chốt điểm`
      : room.turn_phase === 'stealing'
        ? 'Chọn 1 đối thủ để trộm điểm!'
        : null

  const canUseRiskOrSafe = canRisk || canDraw

  const visibleTileIds = (() => {
    if (!isPlayByRound(room)) {
      return Array.from({ length: tileCount }, (_, i) => i + 1)
    }
    const perRound = getQuestionsPerRound(room, players.length)
    const curRound = roundNumber(room, players.length)
    const startTile = (curRound - 1) * perRound + 1
    const endTile = Math.min(tileCount, curRound * perRound)
    if (endTile < startTile) return []
    return Array.from({ length: endTile - startTile + 1 }, (_, i) => startTile + i)
  })()
  const visibleOpenedTiles = visibleTileIds.filter((t) => room.opened_tiles.includes(t))

  if (mode === 'host' && isOwner && hostLockedByOther) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center text-white" style={fallbackBg}>
        <div className="w-full max-w-[460px] rounded-[26px] border-2 border-[#f8d777] bg-gradient-to-b from-[#2b175c]/95 via-[#21114a]/95 to-[#170b38]/95 p-6 shadow-[0_0_36px_rgba(255,214,102,0.4),0_24px_60px_rgba(0,0,0,0.75)]">
          <div className="mb-2 text-[48px]">🔒</div>
          <h1 className="font-display text-[22px] font-extrabold uppercase text-[#ffea75] sm:text-[25px]">
            Phòng đã có Host đang điều khiển
          </h1>
          <p className="mt-2 text-[14px] font-bold leading-relaxed text-[#e5dcff]/90">
            Mỗi phòng chỉ cho phép duy nhất 1 Host hoạt động đồng thời để tránh bấm trùng lượt chơi hoặc chuyển Round.
          </p>
          <div className="mt-5 flex justify-center">
            <Button
              variant="orange"
              size="md"
              className="w-full max-w-[240px]"
              icon={<Home size={16} />}
              onClick={() => navigate('/')}
            >
              VỀ TRANG CHỦ
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="relative flex min-h-screen w-full flex-col justify-between overflow-x-hidden bg-[#1a0533] text-white select-none"
      style={{
        backgroundImage: `url(${mascots.gameBgClean})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }}
    >
      {/* ================= TOP BAR (ORNATE GOLD GLOWING HEADER) ================= */}
      <header className="relative z-20 mx-auto mt-2 w-[calc(100%-1rem)] max-w-[1680px] rounded-[20px] border-2 border-[#f8d777] bg-gradient-to-b from-[#2f1b63]/95 via-[#24134f]/95 to-[#1d0f42]/95 px-3 py-1.5 shadow-[0_0_22px_rgba(255,214,102,0.45),inset_0_1px_1px_rgba(255,244,196,0.45)] sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Brand Logo + Title */}
          <div className="flex items-center gap-2.5">
            <img
              src={mascots.logoNew}
              alt="Thử Tài Mạo Hiểm"
              draggable={false}
              className="h-9 w-9 shrink-0 object-contain drop-shadow-[0_0_8px_rgba(255,217,102,0.55)] sm:h-11 sm:w-11"
            />
            <span className="font-display text-[15px] font-extrabold tracking-tight text-white drop-shadow sm:text-[19px]">
              Thử Tài Mạo Hiểm
            </span>
          </div>

          {/* Interactive Room Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void copyInvite()}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#ffe28a] bg-gradient-to-b from-[#f8c852] to-[#d98e1e] px-3 font-display text-[12px] font-extrabold text-[#3b1c04] shadow transition hover:brightness-105 cursor-pointer sm:h-9 sm:text-[13px]"
            >
              <Copy size={13} />
              <span>Mời ({room.code})</span>
            </button>

            {/* Clean Icon-Free New Round Popup (visible to both Host and Player) */}
      {newRoundPopup ? (
        <div
          role="dialog"
          aria-live="assertive"
          onClick={() => setNewRoundPopup(null)}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-[#0d0524]/70 px-4 backdrop-blur-[3px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] animate-pop rounded-[26px] border-[3px] border-[#f8d777] bg-gradient-to-b from-[#331a6e] via-[#241152] to-[#170a38] px-6 py-7 text-center shadow-[0_0_40px_rgba(255,214,102,0.55),0_20px_50px_rgba(0,0,0,0.75)]"
          >
            <div className="font-display text-[13px] font-extrabold uppercase tracking-[0.18em] text-[#ffe899]">
              CHUYỂN VÒNG CHƠI
            </div>
            <h2 className="mt-1.5 font-display text-[30px] font-black uppercase tracking-wide text-white drop-shadow-[0_3px_8px_rgba(0,0,0,0.6)] sm:text-[36px]">
              BẮT ĐẦU ROUND {newRoundPopup.round}/{newRoundPopup.total}
            </h2>
            <p className="mt-2 text-[14.5px] font-bold text-[#e5dcff]">
              Chuẩn bị sang {newRoundPopup.perRound} câu hỏi mới — Bộ bài đã được xáo lại.
            </p>
          </div>
        </div>
      ) : null}

      {mode === 'host' && isOwner ? (
              <button
                type="button"
                onClick={() => setHostMenuOpen(true)}
                className="inline-flex h-8 items-center gap-1 rounded-full border border-[#d69cf5] bg-[#552699]/90 px-3 font-display text-[12px] font-extrabold text-[#ffe8ff] shadow transition hover:brightness-110 cursor-pointer sm:h-9 sm:text-[13px]"
              >
                <span>Giám sát</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="Thể lệ"
              className="grid h-8 w-8 place-items-center rounded-full border border-[#f0c766]/75 bg-[#2c1a69]/90 text-[#ffea85] transition hover:brightness-110 cursor-pointer sm:h-9 sm:w-9"
            >
              <Bolt size={15} />
            </button>

            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Trang chủ"
              className="grid h-8 w-8 place-items-center rounded-full border border-[#f0c766]/75 bg-[#2c1a69]/90 text-[#ffea85] transition hover:brightness-110 cursor-pointer sm:h-9 sm:w-9"
            >
              <Home size={15} />
            </button>

            {me && countBuff(me.buffs, 'shield') + countBuff(me.buffs, 'double') + countBuff(me.buffs, 'extraTurn') > 0 ? (
              <div className="flex h-8 items-center gap-1.5 rounded-full border border-[#f0c766]/65 bg-[#231454]/90 px-2.5 text-[12px] font-extrabold text-[#ffea85] sm:h-9">
                {countBuff(me.buffs, 'shield') > 0 ? <span>🛡️×{countBuff(me.buffs, 'shield')}</span> : null}
                {countBuff(me.buffs, 'double') > 0 ? <span>⭐×{countBuff(me.buffs, 'double')}</span> : null}
                {countBuff(me.buffs, 'extraTurn') > 0 ? <span>🔁×{countBuff(me.buffs, 'extraTurn')}</span> : null}
              </div>
            ) : null}
          </div>

          {/* 2K Mockup Sprites: Clock Pill & Round Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Live Clock Sprite */}
            <div
              className={`relative h-[42px] w-[124px] shrink-0 sm:h-[50px] sm:w-[148px] ${
                isClockCritical
                  ? 'clock-urgent-pill-fast'
                  : isClockUrgent
                    ? 'clock-urgent-pill'
                    : ''
              }`}
            >
              <img
                src={mascots.gameClockPill}
                alt="Đồng hồ"
                draggable={false}
                className="pointer-events-none h-full w-full object-contain"
              />
              <span
                aria-live="polite"
                className={`pointer-events-none absolute left-[28%] right-[7%] top-0 bottom-0 flex items-center justify-center font-display text-[20px] font-extrabold leading-none tracking-[0.02em] tabular-nums sm:text-[25px] ${
                  isClockCritical
                    ? 'clock-urgent-text-fast'
                    : isClockUrgent
                      ? 'clock-urgent-text'
                      : 'text-[#fefb48] [text-shadow:0_0_8px_rgba(254,251,72,0.4)]'
                }`}
              >
                {displayClock}
              </span>
            </div>

            {/* Live Round Sprite (hidden when Play by Round is OFF) */}
            {isPlayByRound(room) ? (
              <div className="relative h-[42px] w-[144px] shrink-0 sm:h-[50px] sm:w-[172px]">
                <img
                  src={mascots.gameRoundPill}
                  alt="Vòng chơi"
                  draggable={false}
                  className="pointer-events-none h-full w-full object-contain"
                />
                <span className="pointer-events-none absolute left-[24%] right-[6%] top-0 bottom-0 flex items-center justify-center font-display text-[13px] font-extrabold leading-none text-white drop-shadow sm:text-[16px]">
                  ROUND {roundNumber(room, players.length)}/{room.total_rounds}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* ================= DYNAMIC TEAM SCORE STRIP (EXACT 2K MOCKUP FRAMES) ================= */}
      <section className="relative z-25 mx-auto mt-3.5 w-full max-w-[1640px] px-3 sm:px-5">
        {players.length === 0 ? (
          <div className="mx-auto flex w-fit items-center gap-2 rounded-full border border-[#f5cd70]/50 bg-[#24134f]/80 px-4 py-1.5 text-[13px] font-bold text-[#ffeaa3] shadow-[0_0_16px_rgba(245,205,112,0.2)]">
            <Users size={15} />
            <span>Chưa có đội nào vào phòng — bấm nút Mời ({room.code}) để gửi mã cho các đội</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {players.map((player) => {
              const isActive = player.id === room.current_turn_player_id
              const isMe = player.id === playerId
              const playerHasShield = countBuff(player.buffs, 'shield') > 0
              const showTeamCardFx =
                showRiskCardOverlay &&
                riskCardVisual &&
                (isBurstOverlay ? player.name === recentBurstCard?.playerName : isActive)

              const teamFxConfig = showTeamCardFx
                ? riskCardVisual === 'no'
                  ? {
                      badge: '💥 NỔ!',
                      cls: 'border-[#ffba52] bg-[radial-gradient(circle_at_35%_35%,#ff8c00_0%,#dc2626_55%,#450a0a_100%)] shadow-[0_0_22px_rgba(255,85,0,0.95)]',
                      ring: 'border-[#ff7300]',
                      cardAnim: 'animate-team-card-shake',
                    }
                  : riskCardVisual === 'buff'
                    ? {
                        badge: '⭐ x2!',
                        cls: 'border-[#f5d0fe] bg-gradient-to-b from-[#c084fc] to-[#7e22ce] shadow-[0_0_20px_rgba(217,70,239,0.95)]',
                        ring: 'border-[#e879f9]',
                        cardAnim: 'animate-team-card-bounce',
                      }
                    : riskCardVisual === 'khien'
                      ? {
                          badge: activeDrawnCard?.blocked ? '🛡️ ĐÃ CHẶN!' : '🛡️ +1 KHIÊN',
                          cls: 'border-[#bae6fd] bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0c4a6e] shadow-[0_0_22px_rgba(56,189,248,0.95)]',
                          ring: 'border-[#7dd3fc]',
                          cardAnim: 'animate-team-card-bounce',
                        }
                      : riskCardVisual === 'chiadoi'
                        ? {
                            badge: '✂️ CHIA ĐÔI /2',
                            cls: 'border-[#f5d0fe] bg-gradient-to-b from-[#e879f9] via-[#c026d3] to-[#701a75] shadow-[0_0_22px_rgba(232,121,249,0.95)]',
                            ring: 'border-[#f0abfc]',
                            cardAnim: 'animate-team-card-shake',
                          }
                        : riskCardVisual === 'bay'
                          ? {
                              badge: `🪤 -${activeDrawnCard?.value ?? 1}đ`,
                              cls: 'border-[#fde68a] bg-gradient-to-b from-[#f59e0b] to-[#92400e] shadow-[0_0_18px_rgba(245,158,11,0.9)]',
                              ring: 'border-[#fbbf24]',
                              cardAnim: 'animate-team-card-shake',
                            }
                          : {
                          badge:
                            activeDrawnCard?.kind === 'points'
                              ? `🎲 +${activeDrawnCard.value ?? 0}đ`
                              : `${activeDrawnCard?.emoji ?? '✨'} ${activeDrawnCard?.label ?? 'THẺ'}`,
                          cls: 'border-[#fff099] bg-gradient-to-b from-[#ffbe3b] to-[#e11d48] shadow-[0_0_18px_rgba(255,214,70,0.9)]',
                          ring: 'border-[#ffe666]',
                          cardAnim: 'animate-team-card-bounce',
                        }
                : null

              const fxKey = activeDrawnCard?.id ?? recentBurstCard?.id ?? 'fx'

              return (
                <div
                  key={player.id}
                  className={`relative flex h-[92px] w-[144px] shrink-0 flex-col items-center justify-center px-4 text-center transition-all duration-300 sm:h-[110px] sm:w-[176px] lg:h-[120px] lg:w-[196px] ${
                    isActive
                      ? 'scale-[1.05] opacity-100 brightness-105 drop-shadow-[0_0_16px_rgba(255,217,102,0.5)]'
                      : room.status === 'playing' && room.current_turn_player_id
                        ? 'scale-[0.96] opacity-48 brightness-[0.58] saturate-[0.55]'
                        : 'opacity-95'
                  } ${teamFxConfig ? teamFxConfig.cardAnim : ''}`}
                >
                  <img
                    src={isActive ? mascots.gameTeamFrameActive : mascots.gameTeamFrame}
                    alt=""
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full object-fill"
                  />
                  <span className="relative z-10 max-w-full truncate font-display text-[14px] font-extrabold uppercase leading-tight text-[#ffea66] drop-shadow sm:text-[17px]">
                    {player.name}
                  </span>
                  <span className="relative z-10 font-display text-[20px] font-extrabold leading-tight text-white drop-shadow sm:text-[26px]">
                    {player.score}đ
                  </span>
                  {isMe ? (
                    <span className="absolute left-3 top-1.5 z-20 rounded-full bg-[#ffd93d] px-2 py-0.5 text-[10px] font-black text-[#2a1050] shadow">
                      BẠN
                    </span>
                  ) : null}
                  {roundMeta?.excludedPlayerIds.includes(player.id) ? (
                    <span className="absolute bottom-1 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-700/90 px-2 py-0.5 text-[9.5px] font-black text-white shadow">
                      NGHỈ ROUND NÀY
                    </span>
                  ) : null}
                  {playerHasShield ? (
                    <span
                      aria-hidden="true"
                      className="team-shield-circle"
                    />
                  ) : null}
                  {playerHasShield && !teamFxConfig ? (
                    <span
                      title="Đang có Khiên bảo vệ (chặn 1 lần Bom / Bẫy trong vòng này)"
                      className="pointer-events-none absolute -right-1 -top-1.5 z-25 inline-flex items-center gap-0.5 rounded-full border-2 border-[#bae6fd] bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0c4a6e] px-2 py-0.5 font-display text-[11px] font-black text-white shadow-[0_0_16px_rgba(56,189,248,0.95)]"
                    >
                      🛡️ KHIÊN
                    </span>
                  ) : null}
                  {teamFxConfig ? (
                    <span
                      key={fxKey}
                      className={`pointer-events-none absolute -right-1 -top-1.5 z-30 inline-flex items-center gap-1 whitespace-nowrap rounded-full border-2 px-2.5 py-0.5 font-display text-[12px] font-black text-white animate-team-fx-pop sm:text-[13px] ${teamFxConfig.cls}`}
                    >
                      <span
                        className={`pointer-events-none absolute -inset-1 rounded-full border-2 animate-team-fx-ring ${teamFxConfig.ring}`}
                      />
                      <span className="relative z-10">{teamFxConfig.badge}</span>
                    </span>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {showLeaderboardView ? <LeaderboardCelebrationFX /> : null}

      {/* ================= MAIN 3-COLUMN RESPONSIVE STAGE ================= */}
      <main className="relative z-10 mx-auto my-3 flex w-full max-w-[1640px] flex-1 flex-col items-center justify-center gap-5 px-3 sm:px-5 lg:grid lg:grid-cols-[minmax(160px,240px)_minmax(0,1fr)_minmax(240px,295px)] lg:items-center lg:gap-4">
        {/* Left Column: Mascot Cat (desktop) */}
        <div className="hidden h-full items-end justify-center pb-2 lg:flex">
          <img
            src={mascots.catCheerGame}
            alt="Linh vật mèo cổ vũ"
            draggable={false}
            className="w-[215px] xl:w-[245px] object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.55)]"
          />
        </div>

        {showLeaderboardView ? (
          <>
            <LeaderboardCenterPanel
              ranking={ranking}
              roundCurrent={roundNumber(room, players.length)}
              roundTotal={room.total_rounds}
              onReplay={
                mode === 'host' && isOwner
                  ? () => {
                      setFinalOpen(false)
                      navigate('/host')
                    }
                  : undefined
              }
              onHome={() => navigate('/')}
            />
            <LeaderboardTop3Panel ranking={ranking} />
          </>
        ) : (
          <>
        {/* Center Column: 9-Slice Ornate Gold Glowing Panel + Dynamic 2K Ribbon */}
        <div className="relative mt-6 w-full max-w-[820px] justify-self-center lg:mt-4">
          {/* Dynamic 2K Ribbon Header overlapping top gold border */}
          {showRiskCardOverlay && riskCardVisual === 'plus7' ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[38px] flex min-h-[78px] w-[96%] max-w-[680px] items-center justify-center px-[16%] py-2 text-center sm:-mb-[46px] sm:min-h-[96px]">
              <img
                src={mascots.gameRibbonCardPlus7}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_20px_rgba(249,115,22,0.65)]"
              />
              <div className="relative z-10 flex flex-col items-center justify-center leading-tight">
                <span className="font-display text-[19px] font-black tracking-wide text-[#ffea54] [text-shadow:0_2px_0_#7f1d1d,0_0_12px_rgba(255,234,84,0.55)] sm:text-[27px]">
                  MẠO HIỂM!
                </span>
                <span className="mt-0.5 font-display text-[13px] font-extrabold text-white [text-shadow:0_2px_3px_rgba(0,0,0,0.8)] sm:text-[18px]">
                  {activeDrawnCard?.kind === 'points'
                    ? `Bạn rút được +${activeDrawnCard.value ?? 0} ĐIỂM`
                    : (activeDrawnCard?.label ?? 'Rút thẻ thành công!')}
                </span>
              </div>
            </div>
          ) : showRiskCardOverlay && riskCardVisual === 'no' ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[38px] flex min-h-[82px] w-[96%] max-w-[690px] items-center justify-center px-[16%] py-2 text-center sm:-mb-[46px] sm:min-h-[98px]">
              <img
                src={mascots.gameRibbonCardNo}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_22px_rgba(220,38,38,0.75)]"
              />
              <div className="relative z-10 flex flex-col items-center justify-center leading-tight">
                <span className="font-display text-[19px] font-black tracking-wide text-[#ffea54] [text-shadow:0_2px_0_#450a0a,0_0_14px_rgba(255,140,0,0.65)] sm:text-[26px]">
                  BÙM! GẶP LÁ NỔ!
                </span>
                <span className="mt-0.5 font-display text-[12px] font-extrabold text-white [text-shadow:0_2px_3px_rgba(0,0,0,0.9)] sm:text-[17px]">
                  Mất toàn bộ điểm vòng này ⚠️
                </span>
              </div>
            </div>
          ) : showRiskCardOverlay && riskCardVisual === 'buff' ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[34px] flex min-h-[70px] w-[96%] max-w-[680px] items-center justify-center px-[14%] py-2 text-center sm:-mb-[40px] sm:min-h-[84px]">
              <img
                src={mascots.gameRibbonCardBuff}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_22px_rgba(168,85,247,0.75)]"
              />
              <span className="relative z-10 font-display text-[17px] font-black tracking-wide text-white [text-shadow:0_2px_0_#3b0764,0_0_16px_rgba(232,121,249,0.85)] sm:text-[25px]">
                BUFF! NHÂN ĐÔI ĐIỂM! x2
              </span>
            </div>
          ) : showRiskCardOverlay && riskCardVisual === 'bay' ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[34px] flex min-h-[70px] w-[96%] max-w-[680px] items-center justify-center px-[15%] py-2 text-center sm:-mb-[40px] sm:min-h-[84px]">
              <img
                src={mascots.gameRibbonCardBay}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_20px_rgba(217,119,6,0.7)]"
              />
              <span className="relative z-10 font-display text-[17px] font-black tracking-wide text-[#ffdf85] [text-shadow:0_2px_0_#451a03,0_0_12px_rgba(251,191,36,0.6)] sm:text-[25px]">
                GẶP LÁ BẪY! -{activeDrawnCard?.value ?? 1} ĐIỂM
              </span>
            </div>
          ) : showRiskCardOverlay && riskCardVisual === 'khien' ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[34px] flex min-h-[70px] w-[96%] max-w-[680px] items-center justify-center px-[15%] py-2 text-center sm:-mb-[40px] sm:min-h-[84px]">
              <img
                src={mascots.gameRibbonCardKhien}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_22px_rgba(56,189,248,0.8)]"
              />
              <span className="relative z-10 font-display text-[17px] font-black tracking-wide text-[#ffdf75] [text-shadow:0_2px_0_#0c2a4d,0_0_14px_rgba(56,189,248,0.75)] sm:text-[25px]">
                {activeDrawnCard?.blocked ? 'KHIÊN ĐÃ CHẶN BOM / BẪY!' : 'GẶP LÁ KHIÊN! +1 KHIÊN'}
              </span>
            </div>
          ) : showRiskCardOverlay && riskCardVisual === 'chiadoi' ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[34px] flex min-h-[70px] w-[96%] max-w-[680px] items-center justify-center px-[15%] py-2 text-center sm:-mb-[40px] sm:min-h-[84px]">
              <img
                src={mascots.gameRibbonCardChiadoi}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_22px_rgba(217,70,239,0.8)]"
              />
              <span className="relative z-10 font-display text-[17px] font-black tracking-wide text-white [text-shadow:0_2px_0_#4a044e,0_0_14px_rgba(240,171,252,0.85)] sm:text-[25px]">
                GẶP LÁ CHIA ĐÔI! - 1/2 ĐIỂM
              </span>
            </div>
          ) : isCorrectReveal ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[38px] flex min-h-[78px] w-[94%] max-w-[660px] items-center justify-between px-[15%] py-2 sm:-mb-[46px] sm:min-h-[96px]">
              <img
                src={mascots.gameRibbonCorrect}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_18px_rgba(34,197,94,0.55)]"
              />
              <div className="relative z-10 flex w-full items-center justify-between gap-4">
                <div className="flex flex-col items-start text-left leading-tight">
                  <span className="font-display text-[22px] font-black tracking-wide text-white [text-shadow:0_2px_0_#14532d,0_2px_6px_rgba(0,0,0,0.45)] sm:text-[30px]">
                    ĐÚNG RỒI!
                  </span>
                  <span className="mt-0.5 font-display text-[12px] font-extrabold text-[#e8ffe8] [text-shadow:0_2px_3px_rgba(0,0,0,0.65)] sm:text-[15px]">
                    {room.turn_phase === 'drawing_card'
                      ? 'Điểm đang tích lũy vòng này'
                      : 'Chọn Mạo hiểm hoặc An toàn'}
                  </span>
                </div>
                <span className="shrink-0 font-display text-[38px] font-black leading-none tracking-tight text-[#ffe84a] [-webkit-text-stroke:2px_#14532d] [paint-order:stroke_fill] [text-shadow:0_4px_0_#14532d,0_0_20px_rgba(255,232,74,0.85)] sm:text-[54px]">
                  +{awardedPoints}
                </span>
              </div>
            </div>
          ) : isWrongReveal ? (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[38px] flex min-h-[78px] w-[94%] max-w-[680px] items-center justify-center pl-[15%] pr-[8%] py-2 text-center sm:-mb-[46px] sm:min-h-[96px]">
              <img
                src={mascots.gameRibbonWrong}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-fill drop-shadow-[0_4px_18px_rgba(239,68,68,0.55)]"
              />
              <div className="relative z-10 flex flex-col items-center justify-center leading-tight">
                <span className="font-display text-[20px] font-black tracking-wide text-[#ffea54] [text-shadow:0_2px_0_#7f1d1d,0_0_12px_rgba(255,234,84,0.45)] sm:text-[28px]">
                  SAI RỒI!
                </span>
                <span className="mt-0.5 line-clamp-1 font-display text-[12px] font-extrabold text-white [text-shadow:0_2px_3px_rgba(0,0,0,0.8)] sm:text-[17px]">
                  Đáp án đúng là {correctLetter} - {correctOptionText} - Mất lượt
                </span>
              </div>
            </div>
          ) : (
            <div className="pointer-events-none relative z-20 mx-auto -mb-[30px] flex h-[60px] w-[280px] items-center justify-center sm:-mb-[35px] sm:h-[70px] sm:w-[340px]">
              <img
                src={mascots.gameRibbon}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-contain"
              />
              <span className="relative z-10 max-w-[66%] truncate font-display text-[18px] font-extrabold leading-none text-white drop-shadow sm:text-[23px]">
                {ribbonLabel}
              </span>
            </div>
          )}

          {/* 9-Slice Mockup Panel Frame (100% original gold border + corner starbursts, stretches cleanly!) */}
          <div
            className={`relative z-10 w-full rounded-[26px] px-4 pb-5 sm:px-7 sm:pb-6 ${
              isAnswerRevealed ? 'pt-12 sm:pt-14' : 'pt-11 sm:pt-12'
            }`}
            style={{
              borderImageSource: `url(${mascots.gamePanelFrame})`,
              borderImageSlice: '82 82 82 82 fill',
              borderImageWidth: '34px',
              borderImageOutset: '14px',
              borderImageRepeat: 'stretch',
            }}
          >
            {/* -------- STATE 1: WAITING LOBBY -------- */}
            {room.status === 'waiting' ? (
              <div className="flex flex-col gap-4 text-center">
                <div>
                  <h2 className="font-display text-[20px] font-extrabold text-white drop-shadow sm:text-[26px]">
                    {room.title}
                  </h2>
                  <p className="mt-1 text-[13px] font-bold text-[#e5dcff]/85 sm:text-[14px]">
                    {room.questions_json.questions.length} câu hỏi · {isPlayByRound(room) ? `${room.total_rounds} vòng (${getQuestionsPerRound(room, players.length)} câu/vòng)` : 'Chơi tự do'} · {room.question_seconds}s/câu · tối đa {room.max_players} người
                  </p>
                </div>

                <div className="mx-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border border-[#f2cc6e] bg-[#1a0f44]/90 px-4 py-2.5 shadow-inner">
                  <span className="text-[13px] font-bold text-[#ffe891]">Mã phòng:</span>
                  <span className="font-display text-[22px] font-extrabold tracking-[0.18em] text-white sm:text-[26px]">
                    {room.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyInvite()}
                    className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-b from-[#f8c852] to-[#d98e1e] px-3 py-1.5 text-[12px] font-extrabold text-[#3b1c04] shadow cursor-pointer"
                  >
                    <Copy size={13} /> Sao chép mời
                  </button>
                </div>

                <div className="grid max-h-[190px] grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2 md:grid-cols-3">
                  {players.map((player, index) => (
                    <div
                      key={player.id}
                      className="flex items-center gap-2 rounded-xl border border-[#f0c766]/55 bg-[#231454]/90 px-3 py-2"
                    >
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#ffd95a]/25 text-[11px] font-extrabold text-[#ffea85]">
                        {index + 1}
                      </span>
                      <span className="truncate text-[13px] font-extrabold text-white">{player.name}</span>
                      <span
                        className={`ml-auto h-2.5 w-2.5 shrink-0 rounded-full ${
                          player.is_online ? 'bg-emerald-400' : 'bg-rose-400'
                        }`}
                      />
                    </div>
                  ))}
                  {players.length === 0 ? (
                    <p className="col-span-full py-4 text-[13.5px] font-bold text-[#e5dcff]/80">
                      <Users size={15} className="mr-1.5 inline" />
                      Chưa có đội nào vào phòng — bấm nút <strong>Mời</strong> để gửi link &amp; mã phòng!
                    </p>
                  ) : null}
                </div>

                {isOwner ? (
                  <Button
                    variant="green"
                    size="lg"
                    className="w-full"
                    loading={busy}
                    onClick={() => void run((r, p) => api.startGame(r, p))}
                    icon={<Play size={18} />}
                  >
                    BẮT ĐẦU TRÒ CHƠI
                  </Button>
                ) : (
                  <p className="rounded-xl border border-[#8e6ee0]/50 bg-[#261458]/90 py-2.5 text-[14px] font-bold text-[#e6dcff]">
                    Đang chờ chủ phòng bắt đầu trò chơi…
                  </p>
                )}
              </div>
            ) : isFinished ? (
              /* -------- STATE 2: FINISHED / GAME OVER -------- */
              <div className="flex flex-col items-center gap-4 py-4 text-center">
                <div className="grid h-16 w-16 place-items-center rounded-full border-2 border-[#ffe27a] bg-gradient-to-b from-[#ffd95a] to-[#d98a16] text-[#3b1c04] shadow-[0_0_24px_rgba(255,217,90,0.65)]">
                  <Trophy size={32} />
                </div>
                <div>
                  <h2 className="font-display text-[24px] font-extrabold text-[#ffea75] sm:text-[28px]">
                    TRẬN ĐẤU ĐÃ KẾT THÚC
                  </h2>
                  {ranking.length > 0 ? (
                    <p className="mt-1 text-[15px] font-bold text-white/90">
                      Quán quân: <strong className="text-[#ffea66]">{ranking[0].name}</strong> ({ranking[0].score}đ)
                    </p>
                  ) : (
                    <p className="mt-1 text-[14px] font-bold text-white/75">
                      Phòng chưa ghi nhận đội nào tham gia thi đấu.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Button variant="gold" size="md" onClick={() => setFinalOpen(true)} icon={<Trophy size={16} />}>
                    XEM BẢNG XẾP HẠNG
                  </Button>
                  <Button variant="orange" size="md" onClick={() => navigate('/')} icon={<Home size={16} />}>
                    VỀ TRANG CHỦ
                  </Button>
                </div>
              </div>
            ) : isStealBuzzing && activeSteal ? (
              /* -------- STATE 3B: LEFTOVER QUESTION -> CÂU HỎI CƯỚP (15s BUZZ WINDOW) -------- */
              <div className="relative flex flex-col items-center gap-4 py-3 text-center">
                {isBurstOverlay && recentBurstCard ? (
                  <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center rounded-[18px] bg-[#160830]/80 px-2 backdrop-blur-[2px]">
                    <div className="relative flex min-h-[265px] w-full max-w-[520px] flex-col items-center justify-center px-10 py-9 text-center animate-[popIn_0.24s_ease-out] sm:min-h-[300px] sm:px-14">
                      <img
                        src={mascots.gameCardFrameNo}
                        alt=""
                        draggable={false}
                        className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
                      />
                      <div className="relative z-10 flex w-full flex-col items-center">
                        <span className="font-display text-[26px] font-black tracking-wide text-[#ffcf40] [text-shadow:0_3px_0_#450a0a,0_0_20px_rgba(255,94,0,0.9)] sm:text-[36px]">
                          NỔ! - MẤT LƯỢT
                        </span>
                        <p className="mt-1.5 font-display text-[14px] font-extrabold text-white [text-shadow:0_2px_5px_rgba(0,0,0,0.95)] sm:text-[17px]">
                          {recentBurstCard.playerName} mất toàn bộ {recentBurstCard.lostPoints}đ vòng này.
                        </p>
                        <p className="font-display text-[14px] font-extrabold text-[#ffe4d6] [text-shadow:0_2px_5px_rgba(0,0,0,0.95)] sm:text-[17px]">
                          Điểm vòng này về 0 — chuyển sang Câu hỏi cướp.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setDismissedCardId(recentBurstCard.id)
                            setRecentBurstCard(null)
                          }}
                          aria-label="Tiếp tục"
                          className="mt-3 inline-flex cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97]"
                        >
                          <img
                            src={mascots.gameCardBtnContinue}
                            alt="TIẾP TỤC"
                            draggable={false}
                            className="h-auto w-[180px] object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)] sm:w-[205px]"
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
                <div className="rounded-full border border-[#ffd966]/70 bg-[#3a1a78]/90 px-4 py-1 font-display text-[13px] font-extrabold uppercase tracking-wider text-[#ffea75]">
                  CÂU HỎI DƯ • CHẾ ĐỘ CƯỚP QUYỀN TRẢ LỜI
                </div>
                <h2 className="font-display text-[22px] font-black text-white drop-shadow sm:text-[28px]">
                  Câu hỏi {activeSteal.tileId} — Ai bấm nhanh nhất sẽ được trả lời!
                </h2>
                <p className="max-w-lg text-[14px] font-bold text-[#e5dcff]/90">
                  Còn <span className="text-[#ffea75]">{secondsLeft} giây</span> để bấm cướp. Trả lời đúng được rút thẻ Mạo hiểm tối đa {MAX_DRAWS_PER_TURN} lần; sai hoặc hết 15s sẽ chuyển cho người bấm nhanh tiếp theo.
                </p>

                {mode === 'player' && playerId ? (
                  roundMeta?.excludedPlayerIds.includes(playerId) ? (
                    <div className="rounded-2xl border border-rose-400/50 bg-rose-950/60 px-5 py-3 font-display text-[15px] font-extrabold text-rose-200">
                      Bạn đang nghỉ ở Round này — sẽ chơi lại ở Round tiếp theo.
                    </div>
                  ) : activeSteal.failedIds.includes(playerId) ? (
                    <div className="rounded-2xl border border-rose-400/50 bg-rose-950/60 px-5 py-3 font-display text-[15px] font-extrabold text-rose-200">
                      Bạn đã mất quyền cướp câu hỏi này — đang chờ người chơi khác...
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onBuzzSteal()}
                      className="mt-1 inline-flex min-h-[64px] w-full max-w-[360px] cursor-pointer items-center justify-center rounded-[18px] border-[3px] border-[#fff0a6] bg-gradient-to-b from-[#ff7a2f] via-[#e83f25] to-[#b51818] px-8 py-3 font-display text-[22px] font-black uppercase tracking-wide text-white shadow-[0_6px_0_#6b0d0d,0_0_28px_rgba(255,100,40,0.75)] transition hover:scale-[1.03] active:translate-y-0.5 disabled:opacity-60 sm:text-[26px]"
                    >
                      BẤM CƯỚP NGAY!
                    </button>
                  )
                ) : (
                  <div className="rounded-2xl border border-[#f5cd70]/50 bg-[#24134f]/80 px-5 py-2.5 font-display text-[15px] font-extrabold text-[#ffea85]">
                    Đang chờ người chơi bấm cướp ({secondsLeft}s)...
                  </div>
                )}

                {activeSteal.failedIds.length > 0 ? (
                  <p className="text-[12.5px] font-bold text-rose-200/85">
                    Đã mất quyền cướp:{' '}
                    {activeSteal.failedIds
                      .map((id) => players.find((pl) => pl.id === id)?.name ?? 'Người chơi')
                      .join(', ')}
                  </p>
                ) : null}
              </div>
            ) : room.turn_phase === 'selecting_tile' ? (
              /* -------- STATE 3: TILE SELECTION BOARD -------- */
              <div className="relative flex flex-col gap-3.5">
                {mode === 'host' && isOwner && roundMeta ? (
                  (() => {
                    const afkPlayers = players.filter(
                      (pl) =>
                        (roundMeta.pickTimeouts[pl.id] ?? 0) >= MAX_CONSECUTIVE_PICK_TIMEOUTS &&
                        !roundMeta.excludedPlayerIds.includes(pl.id),
                    )
                    if (afkPlayers.length === 0) return null
                    return (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-400/70 bg-rose-950/75 px-3.5 py-2 text-left">
                        <span className="text-[12.5px] font-extrabold text-rose-100">
                          Quá giờ chọn câu 2 lần liên tiếp:{' '}
                          {afkPlayers.map((pl) => pl.name).join(', ')}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {afkPlayers.map((pl) => (
                            <button
                              key={pl.id}
                              type="button"
                              disabled={busy}
                              onClick={() => void run((r, p) => api.excludePlayerFromRound(r, p, pl.id))}
                              className="cursor-pointer rounded-lg border border-rose-300 bg-rose-600 px-2.5 py-1 font-display text-[12px] font-extrabold text-white transition hover:bg-rose-500 disabled:opacity-50"
                            >
                              Loại {pl.name} khỏi Round
                            </button>
                          ))}
                        </div>
                      </div>
                    )
                  })()
                ) : null}
                {isBurstOverlay && recentBurstCard ? (
                  <div className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center rounded-[18px] bg-[#160830]/75 px-2 backdrop-blur-[2px]">
                    <div className="relative flex min-h-[265px] w-full max-w-[520px] flex-col items-center justify-center px-10 py-9 text-center animate-[popIn_0.24s_ease-out] sm:min-h-[300px] sm:px-14">
                      <img
                        src={mascots.gameCardFrameNo}
                        alt=""
                        draggable={false}
                        className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
                      />
                      <div className="relative z-10 flex w-full flex-col items-center">
                        <span className="font-display text-[26px] font-black tracking-wide text-[#ffcf40] [text-shadow:0_3px_0_#450a0a,0_0_20px_rgba(255,94,0,0.9)] sm:text-[36px]">
                          NỔ! - MẤT LƯỢT
                        </span>
                        <p className="mt-1.5 font-display text-[14px] font-extrabold text-white [text-shadow:0_2px_5px_rgba(0,0,0,0.95)] sm:text-[17px]">
                          {recentBurstCard.playerName} mất toàn bộ {recentBurstCard.lostPoints}đ vòng này.
                        </p>
                        <p className="font-display text-[14px] font-extrabold text-[#ffe4d6] [text-shadow:0_2px_5px_rgba(0,0,0,0.95)] sm:text-[17px]">
                          Điểm vòng này về 0 — chuyển lượt kế tiếp.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setDismissedCardId(recentBurstCard.id)
                            setRecentBurstCard(null)
                          }}
                          aria-label="Tiếp tục"
                            className="mt-3 inline-flex cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97]"
                          >
                            <img
                              src={mascots.gameCardBtnContinue}
                              alt="TIẾP TỤC"
                              draggable={false}
                              className="h-auto w-[180px] object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)] sm:w-[205px]"
                            />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-[15px] font-extrabold text-[#ffea85] sm:text-[18px]">
                    {canPick
                      ? 'ĐẾN LƯỢT BẠN — CHỌN 1 Ô SỐ'
                      : currentName
                        ? `Đang chờ ${currentName} chọn ô số…`
                        : 'Đang chờ bắt đầu lượt chọn ô số…'}
                  </span>
                  <div className="w-full sm:w-[220px]">
                    <BoardProgress opened={visibleOpenedTiles} total={visibleTileIds.length} />
                  </div>
                </div>

                <div className="max-h-[300px] overflow-y-auto py-1">
                  <TileGrid
                    total={visibleTileIds.length}
                    tileIds={visibleTileIds}
                    opened={room.opened_tiles}
                    activeTile={room.active_tile_id}
                    canPick={canPick && !busy}
                    onPick={(tile) => void onPick(tile)}
                    loading={busy}
                    columns={
                      visibleTileIds.length <= 6
                        ? Math.max(1, visibleTileIds.length)
                        : visibleTileIds.length <= 12
                          ? 6
                          : 8
                    }
                  />
                </div>

                <p className="text-center text-[12.5px] font-bold text-[#e5dcff]/80">
                  {isPlayByRound(room)
                    ? `Round ${roundNumber(room, players.length)}/${room.total_rounds} • Đã mở ${visibleOpenedTiles.length}/${visibleTileIds.length} câu hỏi`
                    : `Đã mở ${room.opened_tiles.length}/${tileCount} câu hỏi`}
                </p>
              </div>
            ) : activeQuestion ? (
              /* -------- STATE 4: ACTIVE QUESTION + DYNAMIC OPTIONS (NORMAL / CORRECT / WRONG / 4 CARD STATES) -------- */
              <div className="relative flex flex-col gap-3.5 sm:gap-4">
                {/* 4-STATE MẠO HIỂM CARD OVERLAY (Exact 2K Artwork + Dynamic Text + Real Buttons) */}
                {showRiskCardOverlay && riskCardVisual ? (
                  <div className="pointer-events-auto absolute inset-x-0 top-0 bottom-[78px] z-30 flex items-center justify-center px-2 sm:bottom-[92px]">
                    <div
                      className={`relative flex w-full flex-col items-center justify-center text-center animate-[popIn_0.24s_ease-out] ${
                        riskCardVisual === 'no'
                          ? 'max-w-[520px] min-h-[265px] px-10 py-9 sm:min-h-[300px] sm:px-14'
                          : riskCardVisual === 'khien' || riskCardVisual === 'chiadoi'
                            ? 'max-w-[500px] aspect-[640/456] px-[6.5%] pt-[22%] pb-[5.5%] justify-between'
                            : riskCardVisual === 'buff' || riskCardVisual === 'bay'
                              ? 'max-w-[490px] min-h-[285px] px-7 pt-16 pb-6 sm:min-h-[315px] sm:pt-20 sm:pb-7'
                            : 'max-w-[465px] min-h-[260px] px-6 py-6 sm:min-h-[290px] sm:px-8 sm:py-7'
                      }`}
                    >
                      <img
                        src={
                          riskCardVisual === 'no'
                            ? mascots.gameCardFrameNo
                            : riskCardVisual === 'buff'
                              ? mascots.gameCardFrameBuff
                              : riskCardVisual === 'khien'
                                ? mascots.gameCardFrameKhien
                                : riskCardVisual === 'chiadoi'
                                  ? mascots.gameCardFrameChiadoi
                                  : riskCardVisual === 'bay'
                                    ? mascots.gameCardFrameBay
                                    : mascots.gameCardFramePlus7
                        }
                        alt=""
                        draggable={false}
                        className="pointer-events-none absolute inset-0 h-full w-full object-fill drop-shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
                      />

                      {riskCardVisual === 'plus7' ? (
                        <div className="relative z-10 flex w-full flex-col items-center">
                          <span className="font-display text-[18px] font-black uppercase tracking-wide text-[#ffea54] [text-shadow:0_2px_0_#5c2d00,0_0_12px_rgba(255,234,84,0.5)] sm:text-[23px]">
                            {activeDrawnCard?.kind === 'points'
                              ? `BẠN RÚT ĐƯỢC +${activeDrawnCard.value ?? 0}`
                              : (activeDrawnCard?.label ?? 'BẠN RÚT ĐƯỢC THẺ')}
                          </span>
                          <div className="my-1 font-display text-[56px] font-black leading-none text-[#ffea54] [text-shadow:0_4px_0_#7c3f00,0_0_24px_rgba(255,220,90,0.85)] sm:text-[74px]">
                            {activeDrawnCard?.kind === 'points'
                              ? `+${activeDrawnCard.value ?? 0}`
                              : (activeDrawnCard?.emoji ?? '✨')}
                          </div>
                          <p className="font-display text-[14px] font-extrabold leading-snug text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.85)] sm:text-[16px]">
                            Tổng vòng này: {room.run_points}đ
                          </p>
                          <p className="text-[12px] font-extrabold text-[#fff4d4] [text-shadow:0_2px_4px_rgba(0,0,0,0.85)] sm:text-[13.5px]">
                            {activeDrawnCard?.note ?? 'Tiếp tục mạo hiểm hoặc chốt điểm ngay!'}
                          </p>
                          <div className="mt-3.5 flex w-full max-w-[360px] items-center justify-center gap-2.5 sm:gap-3">
                            {!reachedMaxDraws ? (
                              <button
                                type="button"
                                disabled={busy || !canDrawMore}
                                onClick={() => void onRiskyOrDraw()}
                                aria-label="Rút nữa"
                                className="flex flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97] disabled:opacity-60"
                              >
                                <img
                                  src={mascots.gameCardBtnDrawDice}
                                  alt="RÚT NỮA"
                                  draggable={false}
                                  className="h-auto w-full max-w-[195px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                                />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={busy || !canDraw}
                              onClick={() => {
                                if (room.last_card) setDismissedCardId(room.last_card.id)
                                void onSafe()
                              }}
                              aria-label="Chốt điểm"
                              className="flex flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97] disabled:opacity-60"
                            >
                              <img
                                src={mascots.gameCardBtnBankPlus7}
                                alt="CHỐT ĐIỂM"
                                draggable={false}
                                className="h-auto w-full max-w-[205px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                              />
                            </button>
                          </div>
                        </div>
                      ) : riskCardVisual === 'no' ? (
                        <div className="relative z-10 flex w-full flex-col items-center">
                          <span className="font-display text-[26px] font-black tracking-wide text-[#ffcf40] [text-shadow:0_3px_0_#450a0a,0_0_20px_rgba(255,94,0,0.9)] sm:text-[36px]">
                            NỔ! - MẤT LƯỢT
                          </span>
                          <p className="mt-1.5 font-display text-[14px] font-extrabold text-white [text-shadow:0_2px_5px_rgba(0,0,0,0.95)] sm:text-[17px]">
                            Bạn mất toàn bộ {recentBurstCard?.lostPoints ?? room.run_points}đ vòng này.
                          </p>
                          <p className="font-display text-[14px] font-extrabold text-[#ffe4d6] [text-shadow:0_2px_5px_rgba(0,0,0,0.95)] sm:text-[17px]">
                            Điểm vòng này về 0 — chuyển lượt kế tiếp.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              if (recentBurstCard) setDismissedCardId(recentBurstCard.id)
                              setRecentBurstCard(null)
                            }}
                            aria-label="Tiếp tục"
                            className="mt-3 inline-flex cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97]"
                          >
                            <img
                              src={mascots.gameCardBtnContinue}
                              alt="TIẾP TỤC"
                              draggable={false}
                              className="h-auto w-[180px] object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.55)] sm:w-[205px]"
                            />
                          </button>
                        </div>
                      ) : riskCardVisual === 'buff' ? (
                        <div className="relative z-10 flex w-full flex-col items-center">
                          <span className="font-display text-[32px] font-black tracking-wide text-[#ffea54] [text-shadow:0_3px_0_#4c1d95,0_0_24px_rgba(255,234,84,0.85)] sm:text-[44px]">
                            BUFF x2!
                          </span>
                          <p className="mt-1 font-display text-[14px] font-extrabold text-white [text-shadow:0_2px_5px_rgba(0,0,0,0.85)] sm:text-[17px]">
                            Điểm vòng này nhân đôi: {activeDrawnCard?.prevPoints ?? Math.floor(room.run_points / 2)}đ → {room.run_points}đ!
                          </p>
                          <p className="font-display text-[13.5px] font-extrabold text-[#f3e8ff] [text-shadow:0_2px_4px_rgba(0,0,0,0.85)] sm:text-[16px]">
                            Quá đã!
                          </p>
                          <div className="mt-3.5 flex w-full max-w-[360px] items-center justify-center gap-2.5 sm:gap-3">
                            {!reachedMaxDraws ? (
                              <button
                                type="button"
                                disabled={busy || !canDrawMore}
                                onClick={() => void onRiskyOrDraw()}
                                aria-label="Rút nữa"
                                className="flex flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97] disabled:opacity-60"
                              >
                                <img
                                  src={mascots.gameCardBtnDrawPlain}
                                  alt="RÚT NỮA"
                                  draggable={false}
                                  className="h-auto w-full max-w-[205px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                                />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={busy || !canDraw}
                              onClick={() => {
                                if (room.last_card) setDismissedCardId(room.last_card.id)
                                void onSafe()
                              }}
                              aria-label="Chốt điểm"
                              className="flex flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97] disabled:opacity-60"
                            >
                              <img
                                src={mascots.gameCardBtnBank}
                                alt="CHỐT ĐIỂM"
                                draggable={false}
                                className="h-auto w-full max-w-[210px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                              />
                            </button>
                          </div>
                        </div>
                      ) : riskCardVisual === 'khien' ? (
                        <div className="relative z-10 flex h-full w-full flex-col items-center justify-between pt-[3%]">
                          <div className="flex flex-col items-center">
                            <span className="inline-flex items-center gap-2.5 font-display text-[30px] font-black leading-none tracking-wide text-[#9be7ff] [-webkit-text-stroke:2px_#07284a] [paint-order:stroke_fill] [text-shadow:0_4px_0_#07284a,0_0_22px_rgba(56,189,248,0.9)] sm:text-[44px]">
                              <img src={mascots.gameShieldMini} alt="" draggable={false} className="h-[1.08em] w-auto object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]" />
                              <span>{activeDrawnCard?.blocked ? 'ĐÃ CHẶN!' : 'KHIÊN!'}</span>
                              <img src={mascots.gameShieldMini} alt="" draggable={false} className="h-[1.08em] w-auto object-contain drop-shadow-[0_3px_6px_rgba(0,0,0,0.65)]" />
                            </span>
                            <p className="mt-2 max-w-[92%] font-display text-[14px] font-extrabold leading-snug text-white [-webkit-text-stroke:1.4px_rgba(7,24,48,0.95)] [paint-order:stroke_fill] [text-shadow:0_2px_5px_rgba(0,0,0,0.9)] sm:text-[17.5px]">
                              {activeDrawnCard?.note ?? 'Bạn đã nhận Khiên! Lần Bom / Bẫy tiếp theo sẽ bị chặn.'}
                            </p>
                          </div>
                          <CardActionButtons
                            className="mt-2"
                            disabled={busy || !canDraw}
                            hideDraw={reachedMaxDraws}
                            onDraw={() => void onRiskyOrDraw()}
                            onBank={() => {
                              if (room.last_card) setDismissedCardId(room.last_card.id)
                              void onSafe()
                            }}
                          />
                        </div>
                      ) : riskCardVisual === 'chiadoi' ? (
                        <div className="relative z-10 flex h-full w-full flex-col items-center justify-between pt-[3%]">
                          <div className="flex flex-col items-center">
                            <span className="font-display text-[30px] font-black leading-none tracking-wide text-[#ffd859] [-webkit-text-stroke:2px_#4a1026] [paint-order:stroke_fill] [text-shadow:0_4px_0_#4a1026,0_0_22px_rgba(255,216,89,0.75)] sm:text-[44px]">
                              CHIA ĐÔI! /2
                            </span>
                            <p className="mt-2 max-w-[92%] font-display text-[14px] font-extrabold leading-snug text-white [-webkit-text-stroke:1.4px_rgba(59,7,68,0.95)] [paint-order:stroke_fill] [text-shadow:0_2px_5px_rgba(0,0,0,0.9)] sm:text-[17.5px]">
                              {activeDrawnCard?.note ?? `Bạn bị chia đôi điểm. Còn ${room.run_points}đ vòng này. Cẩn thận!`}
                            </p>
                          </div>
                          <CardActionButtons
                            className="mt-2"
                            disabled={busy || !canDraw}
                            hideDraw={reachedMaxDraws}
                            onDraw={() => void onRiskyOrDraw()}
                            onBank={() => {
                              if (room.last_card) setDismissedCardId(room.last_card.id)
                              void onSafe()
                            }}
                          />
                        </div>
                      ) : (
                        <div className="relative z-10 flex w-full flex-col items-center">
                          <span className="font-display text-[32px] font-black tracking-wide text-[#ffdf75] [text-shadow:0_3px_0_#451a03,0_0_20px_rgba(251,191,36,0.7)] sm:text-[44px]">
                            BẪY! -{activeDrawnCard?.value ?? 1}
                          </span>
                          <p className="mt-1 font-display text-[14px] font-extrabold text-white [text-shadow:0_2px_5px_rgba(0,0,0,0.85)] sm:text-[16px]">
                            {activeDrawnCard?.note ?? `Bạn bị trừ ${activeDrawnCard?.value ?? 1} điểm. Còn ${room.run_points}đ vòng này.`}
                          </p>
                          <p className="font-display text-[13.5px] font-extrabold text-[#fef3c7] [text-shadow:0_2px_4px_rgba(0,0,0,0.85)] sm:text-[16px]">
                            Cẩn thận!
                          </p>
                          <div className="mt-3.5 flex w-full max-w-[360px] items-center justify-center gap-2.5 sm:gap-3">
                            {!reachedMaxDraws ? (
                              <button
                                type="button"
                                disabled={busy || !canDrawMore}
                                onClick={() => void onRiskyOrDraw()}
                                aria-label="Rút nữa"
                                className="flex flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97] disabled:opacity-60"
                              >
                                <img
                                  src={mascots.gameCardBtnDrawPlus}
                                  alt="+ RÚT NỮA"
                                  draggable={false}
                                  className="h-auto w-full max-w-[205px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                                />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={busy || !canDraw}
                              onClick={() => {
                                if (room.last_card) setDismissedCardId(room.last_card.id)
                                void onSafe()
                              }}
                              aria-label="Chốt điểm"
                              className="flex flex-1 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 transition-transform hover:scale-[1.04] active:scale-[0.97] disabled:opacity-60"
                            >
                              <img
                                src={mascots.gameCardBtnBank}
                                alt="CHỐT ĐIỂM"
                                draggable={false}
                                className="h-auto w-full max-w-[210px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
                              />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
                {/* Steal Queue Banner & Secondary Buzz Button when answering a Câu hỏi cướp */}
                {isStealAnswering && activeSteal ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#ffd966]/70 bg-[#3a1a78]/85 px-3.5 py-2">
                    <div className="text-left text-[12.5px] font-extrabold text-[#fff2c2] sm:text-[13.5px]">
                      <span>
                        CÂU HỎI CƯỚP • Đang trả lời:{' '}
                        <strong className="text-[#ffea54]">{currentName ?? 'Người chơi'}</strong> ({secondsLeft}s)
                      </span>
                      {activeSteal.queue.length > 1 ? (
                        <span className="ml-2 text-[#d8c8ff]">
                          • Hàng chờ:{' '}
                          {activeSteal.queue
                            .slice(1)
                            .map((id, i) => `#${i + 2} ${players.find((pl) => pl.id === id)?.name ?? ''}`)
                            .join(', ')}
                        </span>
                      ) : null}
                    </div>
                    {mode === 'player' &&
                    playerId &&
                    playerId !== activeSteal.activeResponderId &&
                    !roundMeta?.excludedPlayerIds.includes(playerId) &&
                    !activeSteal.failedIds.includes(playerId) ? (
                      activeSteal.queue.includes(playerId) ? (
                        <span className="rounded-full border border-[#a7f3d0] bg-emerald-700/80 px-3 py-1 font-display text-[12px] font-extrabold text-white">
                          Đã xếp hàng cướp (#{activeSteal.queue.indexOf(playerId) + 1})
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void onBuzzSteal()}
                          className="cursor-pointer rounded-full border-2 border-[#ffe680] bg-gradient-to-b from-[#ff7a2f] to-[#d92626] px-3.5 py-1 font-display text-[12.5px] font-black text-white shadow transition hover:scale-105 disabled:opacity-50"
                        >
                          BẤM CƯỚP (XẾP HÀNG)
                        </button>
                      )
                    ) : null}
                  </div>
                ) : null}

                {/* Question Prompt (auto-expands cleanly for any length) */}
                <h2 className="px-1 text-center font-display text-[19px] font-extrabold leading-snug text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)] sm:text-[25px]">
                  {activeQuestion.question}
                </h2>

                {/* Dynamic Answer Options (exact count from JSON, 2..4+) */}
                <div
                  className={`grid gap-3 sm:gap-3.5 ${
                    activeQuestion.options.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {activeQuestion.options.map((optionText, idx) => {
                    const letter = OPTION_LETTERS[idx] ?? String(idx + 1)
                    const isSelected = selectedAns === idx
                    const isCorrectOpt = isAnswerRevealed && idx === correctIdx
                    const isWrongOpt = isWrongReveal && isSelected && idx !== correctIdx
                    const isDimmedOpt = isAnswerRevealed && !isCorrectOpt && !isWrongOpt

                    const cardBg = isCorrectOpt
                      ? 'linear-gradient(180deg, #5ce872 0%, #2eb84a 100%)'
                      : isWrongOpt
                        ? 'linear-gradient(180deg, #ff5e4d 0%, #d93526 100%)'
                        : isDimmedOpt
                          ? 'linear-gradient(180deg, #c6c6c6 0%, #a9a9a9 100%)'
                          : 'linear-gradient(180deg, #fffdf4 0%, #f5ebd1 100%)'

                    const badgeBg = isCorrectOpt
                      ? 'border-[#b9ff7c] bg-gradient-to-b from-[#7ef75c] to-[#24a83b] text-white'
                      : isWrongOpt
                        ? 'border-[#ff9d91] bg-gradient-to-b from-[#ff6a5b] to-[#c81e1e] text-white'
                        : isDimmedOpt
                          ? 'border-[#646464] bg-gradient-to-b from-[#8b8b8b] to-[#636363] text-[#dcdcdc]'
                          : 'border-[#e08a14] bg-gradient-to-b from-[#ffe26a] to-[#f49f1c] text-white'

                    return (
                      <button
                        key={`${letter}-${idx}`}
                        type="button"
                        disabled={!canAnswer || busy}
                        onClick={() => void onAnswer(idx)}
                        aria-label={`Đáp án ${letter} ${optionText}`}
                        className={`relative flex min-h-[58px] items-center gap-3 rounded-[16px] px-3.5 py-2.5 text-left transition-all sm:min-h-[66px] ${
                          canAnswer ? 'cursor-pointer hover:brightness-105 active:scale-[0.99]' : 'cursor-default'
                        } ${
                          isCorrectOpt
                            ? 'z-10 border-0 drop-shadow-[0_0_16px_rgba(255,224,102,0.55)]'
                            : isWrongOpt
                              ? 'border-2 border-[#ffaba0] shadow-[0_0_22px_rgba(239,68,68,0.82),inset_0_1px_1px_rgba(255,255,255,0.45)]'
                              : isDimmedOpt
                                ? 'border-2 border-[#8a8a8a] opacity-90 shadow-[0_3px_10px_rgba(0,0,0,0.22)]'
                                : isSelected
                                  ? 'border-2 border-[#ffd93d] shadow-[0_0_0_3px_#ffd93d_inset,0_0_18px_#ffd93d]'
                                  : 'border-2 border-[#e8cf97] shadow-[0_4px_14px_rgba(0,0,0,0.28)]'
                        }`}
                        style={
                          isCorrectOpt
                            ? {
                                background: 'transparent',
                                borderStyle: 'solid',
                                borderImageSource: `url(${mascots.gameAnsCorrectFrame})`,
                                borderImageSlice: '36 44 36 44 fill',
                                borderImageWidth: '22px',
                                borderImageOutset: '11px',
                                borderImageRepeat: 'stretch',
                              }
                            : { background: cardBg }
                        }
                      >
                        {/* Floating Corner Status Pill (matches mockup_dung & mockup_sai) */}
                        {isCorrectOpt ? (
                          <span className="pointer-events-none absolute -top-3 right-2.5 z-20 rounded-full border-2 border-[#eaffba] bg-gradient-to-b from-[#6ce858] to-[#27a33a] px-3 py-0.5 font-display text-[11px] font-black leading-tight text-white shadow-[0_3px_10px_rgba(0,0,0,0.45)] sm:text-[13px]">
                            {isWrongReveal ? 'Đáp án đúng' : 'Đúng rồi!'}
                          </span>
                        ) : isWrongOpt ? (
                          <span className="pointer-events-none absolute -top-3 right-2.5 z-20 rounded-full border-2 border-[#ffd4cc] bg-gradient-to-b from-[#ff614f] to-[#c81e1e] px-3 py-0.5 font-display text-[11px] font-black leading-tight text-white shadow-[0_3px_10px_rgba(0,0,0,0.45)] sm:text-[13px]">
                            Sai rồi!
                          </span>
                        ) : null}

                        {/* Letter Circle (or bold white ✕ when selected wrong) */}
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 font-display text-[17px] font-extrabold shadow sm:h-10 sm:w-10 sm:text-[19px] ${badgeBg}`}
                        >
                          {isWrongOpt ? '✕' : letter}
                        </span>

                        <span
                          className={`flex-1 text-center font-display text-[16px] font-extrabold leading-snug sm:text-[19px] ${
                            isCorrectOpt
                              ? 'text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.45)]'
                              : isWrongOpt
                                ? 'text-[#2c0909]'
                                : isDimmedOpt
                                  ? 'text-[#3c3c3c]'
                                  : 'text-[#251345]'
                          }`}
                        >
                          {optionText}
                        </span>
                      </button>
                    )
                  })}
                </div>

                {/* Dynamic Reward / Phase Hint Pill (hidden when empty) */}
                {rewardBannerText ? (
                  <div className="mx-auto w-full max-w-[92%] rounded-full border border-[#f5cd70]/35 bg-[#311852]/80 px-4 py-1.5 text-center shadow-inner">
                    <span className="font-display text-[13px] font-extrabold text-[#fff2c2] sm:text-[15px]">
                      ✓ {rewardBannerText}
                    </span>
                  </div>
                ) : null}

                {/* Exact 2K 3D Mockup Action Buttons: MẠO HIỂM & AN TOÀN (Normal / Unlocked / Locked) */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3.5">
                  <button
                    type="button"
                    onClick={() => void onRiskyOrDraw()}
                    disabled={busy || reachedMaxDraws}
                    aria-label={isWrongReveal || reachedMaxDraws ? 'Mạo hiểm - đã khóa' : 'Mạo hiểm rút tiếp'}
                    className={`group relative flex items-center justify-center rounded-[18px] border-0 bg-transparent p-0 transition-all ${
                      isWrongReveal || reachedMaxDraws
                        ? 'cursor-not-allowed opacity-60 grayscale-[30%]'
                        : canUseRiskOrSafe
                          ? 'cursor-pointer scale-[1.01] drop-shadow-[0_0_20px_rgba(255,217,61,0.75)] hover:scale-[1.03]'
                          : 'cursor-pointer opacity-75 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={
                        isWrongReveal || reachedMaxDraws
                          ? mascots.gameBtnRiskLocked
                          : isNoVisual
                            ? mascots.gameBtnRiskExploded
                            : showRiskCardOverlay
                              ? mascots.gameBtnRiskSelected
                              : mascots.gameBtnRisk
                      }
                      alt={
                        isWrongReveal
                          ? 'MẠO HIỂM - Đã khóa'
                          : isNoVisual
                            ? 'ĐÃ NỔ'
                            : showRiskCardOverlay
                              ? 'ĐÃ CHỌN'
                              : 'MẠO HIỂM - Rút tiếp'
                      }
                      draggable={false}
                      className="h-auto w-full max-w-[340px] object-contain"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => void onSafe()}
                    disabled={busy}
                    aria-label={isWrongReveal ? 'An toàn - đã khóa' : 'An toàn chốt điểm'}
                    className={`group relative flex items-center justify-center rounded-[18px] border-0 bg-transparent p-0 transition-all ${
                      isWrongReveal
                        ? 'cursor-not-allowed opacity-95'
                        : canUseRiskOrSafe
                          ? 'cursor-pointer scale-[1.01] drop-shadow-[0_0_20px_rgba(74,222,128,0.8)] hover:scale-[1.03]'
                          : 'cursor-pointer opacity-75 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={
                        isWrongReveal
                          ? mascots.gameBtnSafeLocked
                          : showRiskCardOverlay
                            ? mascots.gameBtnSafeDimmed
                            : isCorrectReveal
                              ? mascots.gameBtnSafeUnlocked
                              : mascots.gameBtnSafe
                      }
                      alt={isWrongReveal ? 'AN TOÀN - Đã khóa' : 'AN TOÀN - Chốt điểm'}
                      draggable={false}
                      className="h-auto w-full max-w-[340px] object-contain"
                    />
                  </button>
                </div>
              </div>
            ) : (
              /* -------- FALLBACK WHEN NO QUESTION IS OPEN YET -------- */
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <p className="font-display text-[18px] font-extrabold text-[#ffea85]">
                  Chưa có câu hỏi nào đang mở
                </p>
                <p className="text-[13.5px] font-bold text-[#e5dcff]/80">
                  {isOwner
                    ? 'Hãy bấm Giám sát → Chuyển lượt hoặc chờ đội đang chơi chọn ô số.'
                    : 'Đang chờ lượt tiếp theo bắt đầu…'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Exact 2K Mockup Deck Panel ("BÀI RÚT - Bộ thẻ") */}
        <div className="flex items-center justify-center">
          <div
            className={`relative w-[245px] shrink-0 transition sm:w-[270px] lg:w-[285px] ${
              isWrongReveal ? 'opacity-75 saturate-75' : ''
            }`}
          >
            <img
              src={mascots.gameDeckPanel}
              alt="BÀI RÚT - Bộ thẻ"
              draggable={false}
              className="pointer-events-none h-auto w-full object-contain"
            />
            {/* Interactive clickable area over the 3D card stack */}
            <button
              type="button"
              onClick={() => void onRiskyOrDraw()}
              disabled={busy || reachedMaxDraws}
              aria-label={isWrongReveal || reachedMaxDraws ? 'Bộ thẻ - đã khóa' : 'Rút thẻ từ bộ bài'}
              className={`absolute left-[18%] top-[14%] h-[20%] w-[64%] rounded-[16px] border-0 bg-transparent transition ${
                isWrongReveal
                  ? 'cursor-not-allowed'
                  : canDraw
                    ? 'cursor-pointer ring-4 ring-[#ffd93d] shadow-[0_0_24px_rgba(255,217,61,0.85)]'
                    : 'cursor-pointer hover:bg-white/10'
              }`}
            />
            {/* Dynamic Remaining Card Count inside the cleaned pill slot */}
            <div className="pointer-events-none absolute left-[13%] right-[13%] top-[34.2%] flex h-[5.4%] items-center justify-center">
              <span className="truncate font-display text-[12px] font-extrabold text-[#ffe7a6] sm:text-[13px]">
                Bộ bài: {remainingDeck} thẻ còn lại
              </span>
            </div>

            {/* Dynamic 2K Drawn-Card Preview Overlay on the Deck Panel */}
            {showRiskCardOverlay && riskCardVisual ? (
              <div
                className={`pointer-events-none absolute left-[11%] right-[11%] bottom-[4.5%] z-20 flex items-center justify-center transition-all duration-200 ${
                  riskCardVisual === 'buff' || riskCardVisual === 'bay' || riskCardVisual === 'khien' || riskCardVisual === 'chiadoi' ? 'top-[47%]' : 'top-[54%]'
                }`}
              >
                <img
                  src={
                    riskCardVisual === 'no'
                      ? mascots.gameDeckCardNo
                      : riskCardVisual === 'buff'
                        ? mascots.gameDeckCardBuff
                        : riskCardVisual === 'khien'
                          ? mascots.gameDeckCardKhien
                          : riskCardVisual === 'chiadoi'
                            ? mascots.gameDeckCardChiadoi
                            : riskCardVisual === 'bay'
                              ? mascots.gameDeckCardBay
                              : mascots.gameDeckCardPlus7
                  }
                  alt="Thẻ vừa rút"
                  draggable={false}
                  className="h-full w-full object-contain drop-shadow-[0_0_22px_rgba(255,214,102,0.75)]"
                />
                {riskCardVisual === 'plus7' ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center pb-2">
                    <span className="font-display text-[40px] font-black leading-none text-[#ffea54] [text-shadow:0_3px_0_#6b3500,0_0_16px_rgba(255,224,102,0.85)] sm:text-[48px]">
                      {activeDrawnCard?.kind === 'points' ? `+${activeDrawnCard.value ?? 0}` : '✨'}
                    </span>
                    <span className="mt-1 rounded-full bg-[#6b3a00]/80 px-2.5 py-0.5 font-display text-[11px] font-black text-[#fff4d4] shadow sm:text-[12px]">
                      {activeDrawnCard?.kind === 'points' ? `Rút: +${activeDrawnCard.value ?? 0}` : 'Thẻ đặc biệt'}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
          </>
        )}
      </main>

      {/* ================= BOTTOM BAR: CURRENT TURN & DYNAMIC SCORE HISTORY ================= */}
      <footer className="relative z-20 mx-auto mb-2 w-[calc(100%-1rem)] max-w-[1680px] rounded-[20px] border-2 border-[#f8d777] bg-gradient-to-b from-[#2b175c]/95 via-[#21114a]/95 to-[#1a0d3c]/95 px-3 py-2 shadow-[0_0_22px_rgba(255,214,102,0.45),inset_0_1px_1px_rgba(255,244,196,0.4)] sm:px-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          {/* Left: 2K Paw Icon + Dynamic Active Turn Info */}
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={mascots.gamePawIcon}
              alt=""
              draggable={false}
              className="h-9 w-9 shrink-0 object-contain sm:h-11 sm:w-11"
            />
            <div className="min-w-0">
              <p className="truncate font-display text-[16px] font-extrabold leading-tight text-[#ffea66] sm:text-[21px]">
                {room.status === 'waiting'
                  ? 'ĐANG CHỜ ĐỘI VÀO PHÒNG'
                  : showLeaderboardView
                    ? `${ranking[0]?.name ? `${ranking[0].name} vô địch!` : 'TRẬN ĐẤU ĐÃ KẾT THÚC'}`
                    : showRiskCardOverlay && riskCardVisual === 'no'
                      ? `${recentBurstCard?.playerName ?? currentName ?? 'Đội hiện tại'} gặp Nổ - Mất ${recentBurstCard?.lostPoints ?? 0}đ - Mất lượt`
                      : showRiskCardOverlay && riskCardVisual === 'buff'
                        ? `${currentName ?? 'Đội hiện tại'} được Buff x2 - Đang có ${room.run_points}đ vòng này`
                        : showRiskCardOverlay && riskCardVisual === 'khien'
                          ? activeDrawnCard?.blocked
                            ? `${currentName ?? 'Đội hiện tại'} được Khiên bảo vệ - Điểm giữ nguyên ${room.run_points}đ`
                            : `${currentName ?? 'Đội hiện tại'} nhận Khiên - Lần Bom / Bẫy tới sẽ bị chặn`
                          : showRiskCardOverlay && riskCardVisual === 'chiadoi'
                            ? `${currentName ?? 'Đội hiện tại'} gặp Chia đôi - Còn ${room.run_points}đ vòng này`
                            : showRiskCardOverlay && riskCardVisual === 'bay'
                              ? `${currentName ?? 'Đội hiện tại'} gặp Bẫy -${activeDrawnCard?.value ?? 1}đ - Còn ${room.run_points}đ vòng này`
                          : showRiskCardOverlay && riskCardVisual === 'plus7'
                            ? `${currentName ?? 'Đội hiện tại'} đang có ${room.run_points}đ vòng này`
                            : isCorrectReveal
                              ? `${currentName ?? 'Đội hiện tại'} đã nhận +${awardedPoints}đ`
                      : isWrongReveal
                        ? `${currentName ?? 'Đội hiện tại'} trả lời sai - Mất lượt - Chờ lượt tiếp theo`
                        : currentName
                          ? `${currentName} đang chơi`
                          : 'Chưa có đội nào đang chơi'}
              </p>
              <p className="truncate text-[12px] font-bold text-[#e6dcff]/90 sm:text-[13.5px]">
                {room.status === 'waiting'
                  ? `• ${players.length}/${room.max_players} đội đã vào • Mã phòng ${room.code}`
                  : isFinished
                    ? `• Đã hoàn thành ${room.opened_tiles.length}/${tileCount} câu hỏi`
                    : isCorrectReveal
                      ? room.turn_phase === 'drawing_card'
                        ? '• Hãy rút tiếp thẻ hoặc chọn An toàn để chốt điểm'
                        : '• Hãy chọn Mạo hiểm hoặc An toàn'
                      : isWrongReveal
                        ? '• Chờ lượt tiếp theo'
                        : myTurn
                          ? `• Lượt hiện tại • Đến lượt bạn (${phaseHint(room.turn_phase)})`
                          : `• Lượt hiện tại • ${phaseHint(room.turn_phase)}`}
              </p>
            </div>
          </div>

          {/* Right: Dynamic Score History */}
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <span className="text-[12px] font-extrabold text-[#ffe7a6] sm:text-[13px]">
              🕒 Lịch sử điểm:
            </span>
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              {scoreHistory.length === 0 ? (
                <span className="rounded-full border border-[#d69cf5]/35 bg-[#3e2262]/85 px-3 py-0.5 text-[12px] font-bold text-[#e8d9ff]/85">
                  Chưa có lịch sử điểm
                </span>
              ) : (
                scoreHistory.map((item) => (
                  <span
                    key={item.id}
                    className={`max-w-[220px] truncate rounded-full px-3 py-0.5 text-[12px] font-extrabold text-white shadow ${
                      item.tone === 'good' || item.tone === 'gold'
                        ? 'bg-[#2fb35a]'
                        : item.tone === 'bad'
                          ? 'bg-[#e11d48]'
                          : 'bg-[#6b4880]'
                    }`}
                  >
                    {item.message}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* ================= STEAL TARGET MODAL ================= */}
      <Modal
        open={showStealModal}
        onClose={() => {
          if (room.last_card) setDismissedCardId(room.last_card.id)
        }}
        className="max-w-md"
      >
        {room.last_card ? (
          <div className="rounded-[22px] border-[5px] border-[#ffd93d] bg-white p-6 text-center text-[#222] shadow-2xl">
            <div className="text-[48px]">{room.last_card.emoji}</div>
            <h3 className="mt-1 font-display text-[22px] font-extrabold text-[#2a1050]">{room.last_card.label}</h3>
            <div className="my-2 font-display text-[56px] font-black leading-none text-[#e11d48]">
              {room.last_card.kind === 'points'
                ? `+${room.last_card.value ?? 0}`
                : room.last_card.kind === 'double'
                  ? '×2'
                  : room.last_card.emoji}
            </div>
            <p className="text-[14px] font-bold text-[#555]">
              {room.last_card.note ??
                `Bạn đang có ${room.run_points} điểm trong vòng này. Có tiếp tục mạo hiểm không?`}
            </p>

            {canSteal ? (
              <div className="mt-4 space-y-2">
                <p className="text-[13px] font-extrabold uppercase text-[#7c3aed]">Chọn đối thủ để trộm điểm:</p>
                <div className="grid grid-cols-2 gap-2">
                  {players
                    .filter((p) => p.id !== playerId)
                    .map((target) => (
                      <button
                        key={target.id}
                        type="button"
                        disabled={busy}
                        onClick={() => void onSteal(target.id)}
                        className="rounded-xl border-2 border-[#e5d5ff] bg-[#f7f2ff] px-3 py-2 font-display text-[14px] font-extrabold text-[#3b1d63] transition hover:border-[#7c3aed] cursor-pointer"
                      >
                        {target.name} ({target.score}đ)
                      </button>
                    ))}
                </div>
              </div>
            ) : canDraw ? (
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (room.last_card) setDismissedCardId(room.last_card.id)
                    void onSafe()
                  }}
                  className="rounded-xl bg-[#22c55e] py-3 font-display text-[16px] font-black text-white shadow hover:brightness-105 cursor-pointer"
                >
                  Chốt điểm
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRiskyOrDraw()}
                  className="rounded-xl bg-[#e11d48] py-3 font-display text-[16px] font-black text-white shadow hover:brightness-105 cursor-pointer"
                >
                  Rút nữa
                </button>
              </div>
            ) : null}

            <button
              type="button"
              onClick={() => {
                if (room.last_card) setDismissedCardId(room.last_card.id)
              }}
              className="mt-3 border-0 bg-transparent text-[13px] font-bold text-[#888] hover:text-[#333] cursor-pointer"
            >
              Đóng
            </button>
          </div>
        ) : null}
      </Modal>

      {/* ================= HOST CONTROLS MODAL ================= */}
      <Modal open={hostMenuOpen} onClose={() => setHostMenuOpen(false)} className="max-w-xs">
        <GoldPanel title="ĐIỀU KHIỂN CHỦ PHÒNG" bodyClassName="space-y-2">
          {roundMeta &&
          players.some(
            (pl) =>
              (roundMeta.pickTimeouts[pl.id] ?? 0) >= MAX_CONSECUTIVE_PICK_TIMEOUTS &&
              !roundMeta.excludedPlayerIds.includes(pl.id),
          ) ? (
            <div className="space-y-1.5 rounded-xl border border-rose-300 bg-rose-50 p-2">
              <p className="text-[11.5px] font-extrabold text-rose-800">
                Quá giờ chọn câu 2 lần liên tiếp:
              </p>
              {players
                .filter(
                  (pl) =>
                    (roundMeta.pickTimeouts[pl.id] ?? 0) >= MAX_CONSECUTIVE_PICK_TIMEOUTS &&
                    !roundMeta.excludedPlayerIds.includes(pl.id),
                )
                .map((pl) => (
                  <Button
                    key={pl.id}
                    variant="red"
                    size="sm"
                    className="w-full"
                    loading={busy}
                    onClick={() => {
                      setHostMenuOpen(false)
                      void run((r, p) => api.excludePlayerFromRound(r, p, pl.id))
                    }}
                  >
                    Loại {pl.name} khỏi Round
                  </Button>
                ))}
            </div>
          ) : null}
          {room.status === 'waiting' ? (
            <Button
              variant="green"
              size="md"
              className="w-full"
              loading={busy}
              onClick={() => {
                setHostMenuOpen(false)
                void run((r, p) => api.startGame(r, p))
              }}
              icon={<Play size={15} />}
            >
              Bắt đầu trò chơi
            </Button>
          ) : (
            <>
              <Button
                variant="blue"
                size="md"
                className="w-full"
                loading={busy}
                onClick={() => {
                  setHostMenuOpen(false)
                  void run((r, p) => api.forceNextTurn(r, p))
                }}
                icon={<Refresh size={15} />}
              >
                Chuyển lượt tiếp theo
              </Button>

              <Button
                variant="red"
                size="md"
                className="w-full"
                loading={busy}
                onClick={() => {
                  setHostMenuOpen(false)
                  void run((r, p) => api.endGame(r, p))
                }}
                icon={<Trophy size={15} />}
              >
                Kết thúc trận đấu
              </Button>
            </>
          )}
          <Button
            variant="gold"
            size="md"
            className="w-full"
            onClick={() => {
              setHostMenuOpen(false)
              setFinalOpen(true)
            }}
          >
            Xem bảng xếp hạng
          </Button>
        </GoldPanel>
      </Modal>

      {/* ================= FINAL RANKING MODAL ================= */}
      <Modal open={false} onClose={() => setFinalOpen(false)} className="max-w-md">
        <GoldPanel
          title="BẢNG XẾP HẠNG"
          icon={<Trophy size={18} />}
          right={
            <button
              type="button"
              onClick={() => setFinalOpen(false)}
              className="grid h-8 w-8 place-items-center rounded-full border-[3px] border-gold-400 bg-gradient-to-b from-gold-300 to-gold-500 text-[#6b3b00] cursor-pointer"
              aria-label="Đóng"
            >
              <Check size={16} />
            </button>
          }
          bodyClassName="space-y-1.5"
        >
          {ranking.length === 0 ? (
            <p className="py-3 text-center text-[13.5px] font-bold text-[#6b3b00]">
              Chưa có đội nào ghi điểm trong phòng này.
            </p>
          ) : (
            ranking.map((player, index) => (
              <div
                key={player.id}
                className={`flex items-center gap-2 rounded-xl border-2 px-2.5 py-1.5 ${
                  index === 0 ? 'border-gold-400 bg-gold-300/40' : 'border-[#e8d3a8] bg-white/70'
                }`}
              >
                <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-b from-[#ffd964] to-[#e8a713] font-display text-[13px] font-extrabold text-[#6b3b00]">
                  {index + 1}
                </span>
                <span className="flex-1 truncate font-display text-[15px] font-extrabold text-[#3b1d63]">{player.name}</span>
                <span className="font-display text-[16px] font-extrabold text-[#8a5a00]">{player.score}đ</span>
              </div>
            ))
          )}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button variant="cream" size="md" onClick={() => setFinalOpen(false)}>
              XEM BÀN CHƠI
            </Button>
            <Button variant="orange" size="md" onClick={() => navigate('/')} icon={<Home size={16} />}>
              TRANG CHỦ
            </Button>
          </div>
        </GoldPanel>
      </Modal>

      {/* ================= QUICK RULES MODAL ================= */}
      <Modal open={rulesOpen} onClose={() => setRulesOpen(false)} className="max-w-sm">
        <GoldPanel title="THỂ LỆ NHANH" bodyClassName="space-y-1.5">
          {[
            '1. Trả lời đúng nhận ngẫu nhiên 1-3 điểm vòng này.',
            '2. Chọn AN TOÀN để cộng điểm vòng này vào tổng đội và kết thúc lượt.',
            '3. Chọn MẠO HIỂM để rút lá: +1..9đ, Buff x2, Bẫy -1..5đ (được rút tiếp).',
            '4. Gặp BOM NỔ sẽ mất toàn bộ điểm vòng này và chuyển lượt ngay.',
          ].map((line) => (
            <p key={line} className="rounded-lg border-2 border-[#e8d3a8] bg-white/70 px-2.5 py-1.5 text-[12.5px] font-bold text-[#4a2c07]">
              {line}
            </p>
          ))}
          <Button variant="green" size="md" className="w-full" onClick={() => setRulesOpen(false)} icon={<Check size={16} />}>
            ĐÃ HIỂU
          </Button>
        </GoldPanel>
      </Modal>

      {mode === 'host' && isOwner ? (
        <Toast
          text={toast?.text ?? null}
          tone={toast?.tone ?? 'gold'}
          onClose={() => {
            setToast(null)
            clearActionError()
          }}
        />
      ) : null}
    </div>
  )
}

function phaseHint(phase: string) {
  switch (phase) {
    case 'answering':
      return 'Đang trả lời câu hỏi'
    case 'choosing_risk':
      return 'Đang chọn An toàn / Mạo hiểm'
    case 'drawing_card':
      return 'Đang rút thẻ mạo hiểm'
    case 'stealing':
      return 'Đang chọn đối thủ để trộm điểm'
    case 'game_over':
      return 'Trận đấu đã kết thúc'
    default:
      return 'Đang chọn ô số'
  }
}
